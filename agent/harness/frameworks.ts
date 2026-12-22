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

/**
 * Make sure a framework is installed and return where.
 *
 * @param label - A key of frameworks/frameworks.json.
 * @param repo - For a `local` framework: the checkout of the monorepo,
 *   already built. Its packages are packed and installed from the tarballs.
 */
export function prepareFramework(label: string, repo?: string): Framework {
    const entries = readJson<Record<string, FrameworkEntry>>(path.join(ROOT, "frameworks", "frameworks.json"));
    const entry = entries[label];
    if (!entry) {
        throw new Error(`Unknown framework "${label}". Known: ${Object.keys(entries).join(", ")}`);
    }
    const dir = path.join(CACHE, "frameworks", label);
    const stamp = path.join(dir, "installed.json");
    const guidanceFile = path.join(ROOT, "frameworks", entry.guidance);
    const base = path.join(ROOT, entry.base ?? "base");
    const packs = path.join(CACHE, "packs", label);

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
            if (!repo) {
                throw new Error(`Framework "${label}" is packed from a checkout: pass --repo <path to expressots>.`);
            }
            // Any version satisfies the manifest: the monorepo's own script
            // then points every @expressots package at a tarball it packs,
            // pins the transitive ones, and installs.
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", "*"));
            console.log(`Packing ExpressoTS from ${repo} and installing it...`);
            must("node", [path.join(repo, "scripts", "pack-local.mjs"), "--link", dir, "--pm", "npm"], { cwd: repo });
            commit = sh("git", ["rev-parse", "--short", "HEAD"], { cwd: repo }).stdout.trim();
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
            writeJson(stamp, { ...versions, source: entry.source, commit });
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
            });
        }
    }

    const readable =
        entry.source === "local" && repo
            ? [path.join(repo, ".local-packs")]
            : entry.source === "prototype"
              ? [packs]
              : [];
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
