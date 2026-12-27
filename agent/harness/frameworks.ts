// Installing a version of the framework, once, to copy into every run.

import * as fs from "node:fs";
import * as path from "node:path";
import { CACHE, ROOT, must, overlay, readJson, sh, writeJson } from "./lib.ts";
import { repoFor } from "./rounds.ts";

/** A template of the framework's checkout that the starting project is made from. */
export interface Template {
    /**
     * Its folder in the checkout, or the names the folder has had, the newest
     * first: the first one the checkout has is used.
     */
    dir: string | string[];
    /** What the starting project takes from it, word for word. */
    files: string[];
    /** What it leaves out: files, and folders with a `/` at the end. */
    omit: string[];
}

/** Marks a `guidance` that is a file of the entry's template. */
const FROM_TEMPLATE = "template:";

export interface FrameworkEntry {
    /**
     * `npm`: a published version. `local`: packed from a checkout of the
     * monorepo. `prototype`: a design prototype in `prototypes/`, built and
     * packed from there. `baseline`: another framework, installed from npm
     * at the versions its starting project pins, for comparison.
     */
    source: "npm" | "local" | "prototype" | "baseline";
    /**
     * The packages that make up the framework, recorded with their versions:
     * for a baseline, and for a local build that is not v4's set (the v5
     * preview has no adapter-express).
     */
    packages?: string[];
    /**
     * How `dev` mode starts the project, from the workspace. Defaults to
     * `tsx src/main.ts`, as `expressots dev` does. A framework whose
     * dependency injection needs emitted type metadata gives its own.
     */
    dev?: string[];
    /** The arguments `node` gets to start the built project. Defaults to `dist/src/main.js`. */
    prod?: string[];
    /**
     * For a local build: the template of its checkout that the starting
     * project takes files from. `base` then holds only the other files. The
     * copy is made at the install, so it belongs to the commit a run records.
     */
    template?: Template;
    version?: string;
    /** For a prototype: its folder under `prototypes/`. */
    prototype?: string;
    /** The starting project, a folder of `agent/`. Defaults to `base`. */
    base?: string;
    /** The folder of each task's known fix for this framework. Defaults to `solution`. */
    solution?: string;
    /**
     * The AGENTS.md the project ships with: a file in `frameworks/`, or
     * `template:<file>` for one of the template, as the checkout has it.
     */
    guidance: string;
    /**
     * npm scripts that differ from the starting project's, by name. They are
     * written into each workspace's package.json, not into the install.
     */
    scripts?: Record<string, string>;
}

/**
 * An entry as frameworks.json holds it. With `variantOf` it names another
 * entry, its baseline, and gives only what differs from it.
 */
export type FrameworkRecord = FrameworkEntry | (Partial<FrameworkEntry> & { variantOf: string });
export type FrameworkRecords = Record<string, FrameworkRecord>;

/** What decides the install. A variant that gives none of these uses its baseline's. */
const INSTALL_FIELDS = ["source", "version", "base", "packages", "prototype", "template"] as const;

export interface Framework {
    label: string;
    /** Folder holding `package.json`, the lockfile and `node_modules`. */
    dir: string;
    /** The starting project copied into every workspace. */
    base: string;
    /**
     * The folders a task's known fix for this framework is looked for in, in
     * order: a variant's own, then its baseline's.
     */
    solutions: string[];
    guidanceFile: string;
    /** npm scripts written over the starting project's. */
    scripts: Record<string, string>;
    /** How `dev` mode starts the project, from the workspace. */
    dev: string[];
    /** The arguments `node` gets to start the built project. */
    prod: string[];
    /** Paths outside the install that its manifest refers to: packed tarballs. */
    readable: string[];
    /** What is installed, as the run records it. */
    resolved: Record<string, string | undefined> & { source: string };
}

const FRAMEWORK_PACKAGES = [
    "@expressots/adapter-express",
    "@expressots/core",
    "@expressots/shared",
    "@expressots/cli",
];

function installedVersion(dir: string, name: string): string {
    return readJson<{ version: string }>(path.join(dir, "node_modules", name, "package.json")).version;
}

export function readFrameworks(): FrameworkRecords {
    return readJson<FrameworkRecords>(path.join(ROOT, "frameworks", "frameworks.json"));
}

interface Resolved {
    entry: FrameworkEntry;
    /** Whose install it runs on: its own label, or its baseline's. */
    installLabel: string;
    solutions: string[];
    /** For a variant with an install of its own: the baseline whose versions of other packages it takes. */
    lockLabel?: string;
}

/** An entry with what it takes from its baseline filled in. */
export function resolveEntry(label: string, records: FrameworkRecords): Resolved {
    const record = records[label];
    if (!record) {
        throw new Error(`Unknown framework "${label}". Known: ${Object.keys(records).join(", ")}`);
    }
    if (!("variantOf" in record)) {
        return { entry: record, installLabel: label, solutions: [record.solution ?? "solution"] };
    }
    const { variantOf, ...own } = record;
    const baseline = records[variantOf];
    if (!baseline || "variantOf" in baseline) {
        throw new Error(`"${label}" is a variant of "${variantOf}", which is not an entry with a source of its own.`);
    }
    const entry: FrameworkEntry = { ...baseline, ...own };
    const ownInstall = INSTALL_FIELDS.some((field) => field in own);
    return {
        entry,
        installLabel: ownInstall ? label : variantOf,
        lockLabel: ownInstall ? variantOf : undefined,
        solutions: [...new Set([entry.solution ?? "solution", baseline.solution ?? "solution"])],
    };
}

/** The folder of a task's known fix for a framework, or undefined without one. */
export function solutionFor(framework: Pick<Framework, "solutions">, task: { dir: string }): string | undefined {
    return framework.solutions.map((name) => path.join(task.dir, name)).find((dir) => fs.existsSync(dir));
}

/** The files under a folder, by their path in it, without what a checkout's own installs leave. */
function filesIn(dir: string): string[] {
    return fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((item) => item.isFile())
        .map((item) => path.relative(dir, path.join(item.parentPath, item.name)).split(path.sep).join("/"))
        .filter((file) => !/^(node_modules|dist|\.env$)/.test(file))
        .sort();
}

/**
 * Where a checkout has the template. A folder counts only with a manifest: git
 * leaves the old one behind after a rename when an install is in it.
 */
export function templateDir(repo: string, { dir }: Pick<Template, "dir">): string {
    const names = [dir].flat();
    const found = names.find((name) => fs.existsSync(path.join(repo, name, "package.json")));
    if (!found) throw new Error(`${repo} has no template in ${names.join(" or ")}.`);
    return found;
}

/**
 * Copy the files a starting project takes from its template. Every file of
 * the template has to be taken, replaced by one of the base, or left out by
 * name, so that a template that changed does not go unnoticed.
 */
export function copyTemplate(repo: string, template: Template, base: string, into: string): void {
    const dir = templateDir(repo, template);
    const from = path.join(repo, dir);
    const present = filesIn(from);
    const missing = template.files.filter((file) => !present.includes(file));
    const unknown = present.filter(
        (file) =>
            !template.files.includes(file) &&
            !fs.existsSync(path.join(base, file)) &&
            !template.omit.some((name) => (name.endsWith("/") ? file.startsWith(name) : file === name)),
    );
    if (missing.length > 0 || unknown.length > 0) {
        throw new Error(
            `${dir} is not what ${path.basename(base)} was made from.` +
                (missing.length > 0 ? ` It no longer has ${missing.join(", ")}.` : "") +
                (unknown.length > 0 ? ` New in it: ${unknown.join(", ")}.` : "") +
                ' Decide on each file in "template" of frameworks.json (files or omit), or in the base.',
        );
    }
    for (const file of template.files) {
        fs.mkdirSync(path.dirname(path.join(into, file)), { recursive: true });
        fs.copyFileSync(path.join(from, file), path.join(into, file));
    }
}

/** The template's manifest as `expressots new` leaves it, with any version of the framework's packages. */
function templateManifest(file: string): string {
    const manifest = readJson<Record<string, unknown>>(file);
    manifest.name = "users-api";
    for (const kind of ["dependencies", "devDependencies"]) {
        const dependencies = manifest[kind] as Record<string, string>;
        for (const name of Object.keys(dependencies)) {
            if (name.startsWith("@expressots/")) dependencies[name] = "*";
        }
    }
    return JSON.stringify(manifest, null, 4) + "\n";
}

/** Build a prototype and pack it. Returns the tarball. */
function packPrototype(name: string, into: string): string {
    const dir = path.join(ROOT, "prototypes", name);
    must("npm", ["install", "--no-audit", "--no-fund"], { cwd: dir });
    must("npm", ["run", "build"], { cwd: dir });
    fs.mkdirSync(into, { recursive: true });
    const packed = must("npm", ["pack", "--pack-destination", into], { cwd: dir }).stdout.trim().split("\n").pop()!;
    return path.join(into, packed);
}

interface Checkout {
    /** The checkout's real path, as its pack script sees it. */
    repo: string;
    commit: string;
    /** It has changes that are not committed, so the commit does not name its code. */
    dirty: boolean;
}

function readCheckout(repo: string): Checkout {
    return {
        repo,
        commit: must("git", ["rev-parse", "HEAD"], { cwd: repo }).stdout.trim(),
        dirty: must("git", ["status", "--porcelain"], { cwd: repo }).stdout.trim() !== "",
    };
}

/** Whether a local install was made from what the checkout is at now. */
function installedFrom(dir: string, checkout: Checkout): boolean {
    const stamp = readJson<{ commit?: string; dirty?: boolean }>(path.join(dir, "installed.json"));
    if (checkout.dirty || stamp.dirty || stamp.commit !== checkout.commit) return false;
    // The manifest refers to tarballs in the checkout. Packing it again, for
    // another label or by hand, removes the earlier ones.
    const { dependencies, devDependencies } = readJson<Record<string, Record<string, string> | undefined>>(
        path.join(dir, "package.json"),
    );
    const packs = path.join(checkout.repo, ".local-packs") + path.sep;
    return Object.values({ ...dependencies, ...devDependencies })
        .filter((spec) => spec.startsWith("file:"))
        .map((spec) => spec.slice("file:".length))
        .every((tarball) => tarball.startsWith(packs) && fs.existsSync(tarball));
}

/** The versions a lockfile holds of all packages but the framework's own, by their place in node_modules. */
function otherPackages(lockfile: string): Map<string, string> {
    const { packages } = readJson<{ packages: Record<string, { version?: string }> }>(lockfile);
    return new Map(
        Object.entries(packages)
            .filter(([place]) => place !== "" && !/(^|\/)node_modules\/@expressots\/[^/]+$/.test(place))
            .map(([place, { version }]) => [place, version ?? ""]),
    );
}

/** Where two lockfiles hold different versions of packages that are not the framework's, a line for each. */
export function lockDifferences(before: string, after: string): string[] {
    const [a, b] = [otherPackages(before), otherPackages(after)];
    return [...new Set([...a.keys(), ...b.keys()])]
        .filter((place) => a.get(place) !== b.get(place))
        .sort()
        .map((place) => `${place}: ${a.get(place) ?? "none"} -> ${b.get(place) ?? "none"}`);
}

/**
 * Make sure a framework is installed and return where.
 *
 * A published version is installed once. A `local` one is installed again
 * whenever its checkout is at another commit than the install was made from.
 * A variant that changes only guidance or scripts uses its baseline's install,
 * so that both have the same dependency tree. A variant with an install of its
 * own starts from its baseline's lockfile, so that a package released between
 * the two installs is not a second difference.
 *
 * @param label - A key of frameworks/frameworks.json.
 * @param options.repo - For a `local` framework: the checkout of the
 *   monorepo. It is built and packed, and installed from the tarballs.
 * @param options.allowDirty - Accept a checkout with uncommitted changes. It
 *   is then installed every time, as no commit says what is in it.
 * @param options.cache - Where installs are kept.
 * @param options.records - The entries, when not those of frameworks.json.
 */
export function prepareFramework(
    label: string,
    options: { repo?: string; allowDirty?: boolean; cache?: string; records?: FrameworkRecords } = {},
): Framework {
    const cache = options.cache ?? CACHE;
    const { entry, installLabel, solutions, lockLabel } = resolveEntry(label, options.records ?? readFrameworks());
    const dir = path.join(cache, "frameworks", installLabel);
    const stamp = path.join(dir, "installed.json");
    // For an entry with a template: its files, as they were at the install.
    const templateCopy = path.join(dir, "template");
    const guidanceFile = entry.guidance.startsWith(FROM_TEMPLATE)
        ? path.join(templateCopy, entry.guidance.slice(FROM_TEMPLATE.length))
        : path.join(ROOT, "frameworks", entry.guidance);
    const ownBase = path.join(ROOT, entry.base ?? "base");
    const packs = path.join(cache, "packs", installLabel);

    const baselineLock = lockLabel && path.join(cache, "frameworks", lockLabel, "package-lock.json");
    // The baseline's lockfile as it was when this was installed.
    const startLock = path.join(dir, "baseline-lock.json");
    if (baselineLock) {
        if (!fs.existsSync(baselineLock)) {
            throw new Error(`"${label}" starts from the lockfile of "${lockLabel}", which is not installed: name both in --framework.`);
        }
        const same = fs.existsSync(startLock) && fs.readFileSync(startLock).equals(fs.readFileSync(baselineLock));
        if (!same) fs.rmSync(dir, { recursive: true, force: true });
    }

    let checkout: Checkout | undefined;
    if (entry.source === "local") {
        if (!options.repo) {
            throw new Error(`Framework "${label}" is packed from a checkout: pass --repo <path to expressots>.`);
        }
        checkout = readCheckout(fs.realpathSync(options.repo));
        if (checkout.dirty && !options.allowDirty) {
            throw new Error(
                `${checkout.repo} has changes that are not committed. A run records the commit it measured: ` +
                    "commit or stash them first, or use --dry-run, which records nothing.",
            );
        }
        if (!fs.existsSync(stamp) || !installedFrom(dir, checkout)) {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    }

    if (!fs.existsSync(stamp)) {
        fs.mkdirSync(dir, { recursive: true });
        if (entry.template) copyTemplate(checkout!.repo, entry.template, ownBase, templateCopy);
        const manifest = entry.template
            ? templateManifest(path.join(templateCopy, "package.json"))
            : fs.readFileSync(path.join(ownBase, "package.json"), "utf-8");
        const lock = path.join(dir, "package-lock.json");
        if (baselineLock) {
            fs.copyFileSync(baselineLock, startLock);
            fs.copyFileSync(baselineLock, lock);
        }
        let commit: string | undefined;

        if (entry.source === "baseline") {
            fs.writeFileSync(path.join(dir, "package.json"), manifest);
            console.log(`Installing the ${label} baseline from npm...`);
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
        } else if (entry.source === "npm") {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", entry.version!));
            console.log(`Installing ExpressoTS ${entry.version} from npm...`);
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
        } else if (entry.source === "prototype") {
            console.log(`Building and installing the ${entry.prototype} prototype...`);
            const tarball = packPrototype(entry.prototype!, packs);
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__PROTOTYPE__", `file:${tarball}`));
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
            commit = sh("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT }).stdout.trim();
        } else {
            const { repo, commit: head, dirty } = checkout!;
            // Any version satisfies the manifest: the monorepo's own script
            // then points every @expressots package at a tarball it packs,
            // pins the transitive ones, and installs.
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", "*"));
            // Its packages are packed as they were last built, which may have
            // been at another commit.
            console.log(`Building ExpressoTS at ${head.slice(0, 7)}${dirty ? " with uncommitted changes" : ""} in ${repo}...`);
            must("pnpm", ["build"], { cwd: repo });
            console.log("Packing and installing it...");
            must("node", [path.join(repo, "scripts", "pack-local.mjs"), "--link", dir, "--pm", "npm"], { cwd: repo });
            const after = readCheckout(repo);
            if (after.commit !== head || after.dirty !== dirty) {
                throw new Error(`${repo} changed while it was being built and packed. Run again.`);
            }
            commit = head;
        }
        if (baselineLock) {
            const differences = lockDifferences(startLock, lock);
            console.log(
                differences.length === 0
                    ? `${label} has the same versions of all other packages as ${lockLabel}.`
                    : `WARNING: ${label} and ${lockLabel} differ in other packages too:\n${differences.join("\n")}`,
            );
        }

        if (entry.source === "baseline") {
            const versions: Record<string, string> = {};
            for (const name of entry.packages ?? []) {
                if (!fs.existsSync(path.join(dir, "node_modules", name))) {
                    throw new Error(`${name} is missing after the install of "${label}".`);
                }
                versions[name] = installedVersion(dir, name);
            }
            writeJson(stamp, { ...versions, source: entry.source });
        } else if (entry.source === "prototype") {
            const name = `expressots-${entry.prototype}`;
            for (const required of [name, "@expressots/micro"]) {
                if (!fs.existsSync(path.join(dir, "node_modules", required))) {
                    throw new Error(`${required} is missing after the install of "${label}".`);
                }
            }
            writeJson(stamp, {
                prototype: entry.prototype,
                micro: installedVersion(dir, "@expressots/micro"),
                source: entry.source,
                commit,
            });
        } else if (entry.packages) {
            const versions: Record<string, string> = {};
            for (const name of entry.packages) {
                if (!fs.existsSync(path.join(dir, "node_modules", name))) {
                    throw new Error(`${name} is missing after the install of "${label}".`);
                }
                versions[name] = installedVersion(dir, name);
            }
            writeJson(stamp, { ...versions, source: entry.source, commit, dirty: checkout?.dirty || undefined });
        } else {
            for (const name of FRAMEWORK_PACKAGES) {
                if (!fs.existsSync(path.join(dir, "node_modules", name))) {
                    throw new Error(`${name} is missing after the install of "${label}".`);
                }
            }
            writeJson(stamp, {
                core: installedVersion(dir, "@expressots/core"),
                adapter: installedVersion(dir, "@expressots/adapter-express"),
                cli: installedVersion(dir, "@expressots/cli"),
                source: entry.source,
                commit,
                dirty: checkout?.dirty || undefined,
            });
        }
    }

    let base = ownBase;
    if (entry.template) {
        // Put together each time, so that a change to the base's own files counts.
        base = path.join(dir, "base");
        fs.rmSync(base, { recursive: true, force: true });
        overlay(templateCopy, base);
        overlay(ownBase, base);
    }

    const readable =
        checkout ? [path.join(checkout.repo, ".local-packs")] : entry.source === "prototype" ? [packs] : [];
    return {
        label,
        dir,
        base,
        solutions,
        dev: entry.dev ?? ["node_modules/.bin/tsx", "src/main.ts"],
        prod: entry.prod ?? ["dist/src/main.js"],
        guidanceFile,
        scripts: entry.scripts ?? {},
        readable,
        resolved: readJson(stamp),
    };
}

/**
 * Prepare several frameworks, in the order given.
 *
 * Variants with an install of their own come last, because they start from
 * their baseline's lockfile. A variant on its baseline's install is packed
 * from its baseline's checkout.
 *
 * @param options.repos - The values of `--repo`, see `repoFor`.
 */
export function prepareFrameworks(
    labels: string[],
    options: { repos?: string[]; allowDirty?: boolean; cache?: string; records?: FrameworkRecords } = {},
): Framework[] {
    const { repos = [], ...rest } = options;
    const records = options.records ?? readFrameworks();
    const resolved = labels.map((label) => ({ label, ...resolveEntry(label, records) }));
    const prepared = new Map<string, Framework>();
    for (const { label, installLabel } of [
        ...resolved.filter(({ lockLabel }) => !lockLabel),
        ...resolved.filter(({ lockLabel }) => lockLabel),
    ]) {
        prepared.set(label, prepareFramework(label, { ...rest, records, repo: repoFor(installLabel, repos) }));
    }
    return labels.map((label) => prepared.get(label)!);
}
