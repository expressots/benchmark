// The folder an agent works in: the starting project with one task's
// mistake in it and one framework version installed.

import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { CACHE, cloneTree, must, overlay, readJson } from "./lib.ts";
import type { Framework } from "./frameworks.ts";
import type { Task } from "./tasks.ts";

const GIT = ["-c", "user.name=benchmark", "-c", "user.email=benchmark@example.invalid", "-c", "commit.gpgsign=false"];

/** Set npm scripts in a manifest, in place: a script keeps its position, and the file its indentation. */
export function writeScripts(manifest: string, scripts: Record<string, string>): void {
    const content = readJson<{ scripts?: Record<string, string> }>(manifest);
    content.scripts = { ...content.scripts, ...scripts };
    const indent = /^([ \t]+)"/m.exec(fs.readFileSync(manifest, "utf-8"))?.[1] ?? "    ";
    fs.writeFileSync(manifest, JSON.stringify(content, null, indent) + "\n");
}

/** The `.env` a workspace began with, by workspace, for telling whether the agent changed it. */
const startingEnv = new Map<string, string>();

/** Write `.env` from `.env.example`, a random value for each `replace-me`, as `expressots new` does. */
export function writeEnv(dir: string): string | undefined {
    const example = path.join(dir, ".env.example");
    if (!fs.existsSync(example)) return undefined;
    const content = fs
        .readFileSync(example, "utf-8")
        .replace(/=replace-me[ \t]*$/gm, () => `=${randomBytes(32).toString("hex")}`);
    fs.writeFileSync(path.join(dir, ".env"), content, { mode: 0o600 });
    return content;
}

export function createWorkspace(
    framework: Framework,
    task: Task,
    runId: string,
    root = path.join(CACHE, "runs"),
): string {
    const dir = path.join(root, runId);
    fs.mkdirSync(dir, { recursive: true });

    overlay(framework.base, dir);
    overlay(path.join(task.dir, "start"), dir);
    // The manifest and lockfile the install produced, so what the project
    // declares is what is in node_modules.
    const manifest = path.join(dir, "package.json");
    fs.copyFileSync(path.join(framework.dir, "package.json"), manifest);
    if (Object.keys(framework.scripts).length > 0) writeScripts(manifest, framework.scripts);
    const lock = path.join(framework.dir, "package-lock.json");
    if (fs.existsSync(lock)) fs.copyFileSync(lock, path.join(dir, "package-lock.json"));
    const env = writeEnv(dir);
    if (env !== undefined) startingEnv.set(dir, env);
    fs.copyFileSync(framework.guidanceFile, path.join(dir, "AGENTS.md"));
    cloneTree(path.join(framework.dir, "node_modules"), path.join(dir, "node_modules"));

    // A repository with one commit: agents expect one, and the difference
    // from it is what the agent changed.
    must("git", ["init", "-q", "-b", "main"], { cwd: dir });
    must("git", ["add", "-A"], { cwd: dir });
    must("git", [...GIT, "commit", "-q", "-m", "Starting point"], { cwd: dir });
    return dir;
}

/** Settings an agent may write, which a project's .gitignore hides from git. */
const IGNORED_SETTINGS = [".env", ".env.*", ".dev.vars"];

/** Paths the agent changed, added or removed, relative to the workspace. */
export function changedFiles(dir: string): string[] {
    must("git", ["add", "-A"], { cwd: dir });
    const changed = must("git", ["diff", "--cached", "--name-only", "HEAD"], { cwd: dir });
    const ignored = must(
        "git",
        ["ls-files", "--others", "--ignored", "--exclude-standard", "--", ...IGNORED_SETTINGS],
        { cwd: dir },
    );
    const env = path.join(dir, ".env");
    const envAsBegun = fs.existsSync(env) && fs.readFileSync(env, "utf-8") === startingEnv.get(dir);
    return (changed.stdout + ignored.stdout)
        .split("\n")
        .filter((file) => file !== "" && !(file === ".env" && envAsBegun))
        .sort();
}
