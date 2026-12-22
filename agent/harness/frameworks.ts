// Installing a version of the framework, once, to copy into every run.

import * as fs from "node:fs";
import * as path from "node:path";
import { CACHE, ROOT, must, readJson, sh, writeJson } from "./lib.ts";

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
    version?: string;
    /** For a prototype: its folder under `prototypes/`. */
    prototype?: string;
    /** The starting project, a folder of `agent/`. Defaults to `base`. */
    base?: string;
    /** The folder of each task's known fix for this framework. Defaults to `solution`. */
    solution?: string;
    /** The AGENTS.md the project ships with. */
    guidance: string;
}

export interface Framework {
    label: string;
    /** Folder holding `package.json`, the lockfile and `node_modules`. */
    dir: string;
    /** The starting project copied into every workspace. */
    base: string;
    /** The folder of each task's known fix for this framework. */
    solution: string;
    guidanceFile: string;
    /** How `dev` mode starts the project, from the workspace. */
    dev: string[];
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

/**
 * Make sure a framework is installed and return where.
 *
 * A published version is installed once. A `local` one is installed again
 * whenever its checkout is at another commit than the install was made from.
 *
 * @param label - A key of frameworks/frameworks.json.
 * @param options.repo - For a `local` framework: the checkout of the
 *   monorepo. It is built and packed, and installed from the tarballs.
 * @param options.allowDirty - Accept a checkout with uncommitted changes. It
 *   is then installed every time, as no commit says what is in it.
 * @param options.cache - Where installs are kept.
 */
export function prepareFramework(
    label: string,
    options: { repo?: string; allowDirty?: boolean; cache?: string } = {},
): Framework {
    const cache = options.cache ?? CACHE;
    const entries = readJson<Record<string, FrameworkEntry>>(path.join(ROOT, "frameworks", "frameworks.json"));
    const entry = entries[label];
    if (!entry) {
        throw new Error(`Unknown framework "${label}". Known: ${Object.keys(entries).join(", ")}`);
    }
    const dir = path.join(cache, "frameworks", label);
    const stamp = path.join(dir, "installed.json");
    const guidanceFile = path.join(ROOT, "frameworks", entry.guidance);
    const base = path.join(ROOT, entry.base ?? "base");
    const packs = path.join(cache, "packs", label);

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
        const manifest = fs.readFileSync(path.join(base, "package.json"), "utf-8");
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

    const readable =
        checkout ? [path.join(checkout.repo, ".local-packs")] : entry.source === "prototype" ? [packs] : [];
    return {
        label,
        dir,
        base,
        solution: entry.solution ?? "solution",
        dev: entry.dev ?? ["node_modules/.bin/tsx", "src/main.ts"],
        guidanceFile,
        readable,
        resolved: readJson(stamp),
    };
}
