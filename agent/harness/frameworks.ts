// Installing a version of the framework, once, to copy into every run.

import * as fs from "node:fs";
import * as path from "node:path";
import { CACHE, ROOT, must, readJson, sh, writeJson } from "./lib.ts";

export interface FrameworkEntry {
    /** `npm`: a published version. `local`: packed from a checkout of the monorepo. */
    source: "npm" | "local";
    version?: string;
    /** The AGENTS.md that `expressots new` ships with this version. */
    guidance: string;
}

export interface Framework {
    label: string;
    /** Folder holding `package.json`, the lockfile and `node_modules`. */
    dir: string;
    guidanceFile: string;
    /** Paths outside the install that its manifest refers to: packed tarballs. */
    readable: string[];
    /** What is installed, as the run records it. */
    resolved: { core: string; adapter: string; cli: string; source: string; commit?: string };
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

    if (!fs.existsSync(stamp)) {
        fs.mkdirSync(dir, { recursive: true });
        const manifest = fs.readFileSync(path.join(ROOT, "base", "package.json"), "utf-8");
        let commit: string | undefined;

        if (entry.source === "npm") {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", entry.version!));
            console.log(`Installing ExpressoTS ${entry.version} from npm...`);
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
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

    const readable = entry.source === "local" && repo ? [path.join(repo, ".local-packs")] : [];
    return { label, dir, guidanceFile, readable, resolved: readJson(stamp) };
}
