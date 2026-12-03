// The folder an agent works in: the starting project with one task's
// mistake in it and one framework version installed.

import * as fs from "node:fs";
import * as path from "node:path";
import { CACHE, ROOT, cloneTree, must, overlay } from "./lib.ts";
import type { Framework } from "./frameworks.ts";
import type { Task } from "./tasks.ts";

const GIT = ["-c", "user.name=benchmark", "-c", "user.email=benchmark@example.invalid", "-c", "commit.gpgsign=false"];

export function createWorkspace(framework: Framework, task: Task, runId: string): string {
    const dir = path.join(CACHE, "runs", runId);
    fs.mkdirSync(dir, { recursive: true });

    overlay(path.join(ROOT, "base"), dir);
    overlay(path.join(task.dir, "start"), dir);
    // The manifest and lockfile the install produced, so what the project
    // declares is what is in node_modules.
    fs.copyFileSync(path.join(framework.dir, "package.json"), path.join(dir, "package.json"));
    const lock = path.join(framework.dir, "package-lock.json");
    if (fs.existsSync(lock)) fs.copyFileSync(lock, path.join(dir, "package-lock.json"));
    fs.copyFileSync(framework.guidanceFile, path.join(dir, "AGENTS.md"));
    cloneTree(path.join(framework.dir, "node_modules"), path.join(dir, "node_modules"));

    // A repository with one commit: agents expect one, and the difference
    // from it is what the agent changed.
    must("git", ["init", "-q", "-b", "main"], { cwd: dir });
    must("git", ["add", "-A"], { cwd: dir });
    must("git", [...GIT, "commit", "-q", "-m", "Starting point"], { cwd: dir });
    return dir;
}

/** Paths the agent changed, added or removed, relative to the workspace. */
export function changedFiles(dir: string): string[] {
    must("git", ["add", "-A"], { cwd: dir });
    return must("git", ["diff", "--cached", "--name-only", "HEAD"], { cwd: dir })
        .stdout.split("\n")
        .filter(Boolean);
}
