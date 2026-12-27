// Deciding whether a finished project passes: it compiles, and the task's
// hidden check passes against the running application.
//
// The check is a file in the task's folder. It is never copied into the
// workspace, so an agent cannot read it or edit it.

import { spawn } from "node:child_process";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { freePort, sh } from "./lib.ts";
import type { Framework } from "./frameworks.ts";
import type { Task } from "./tasks.ts";

export interface CheckResult {
    mode: "dev" | "build";
    pass: boolean;
    /** Why it failed, in a sentence. */
    detail?: string;
}

export interface Score {
    compiles: boolean;
    checks: CheckResult[];
    pass: boolean;
}

export interface Answer {
    status: number;
    /** The parsed JSON body, or the text when it is not JSON. */
    body: any;
    contentType: string;
}

/** What a hidden check is given to work with. */
export interface CheckContext {
    request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Answer>;
    /** The environment from the task's task.json that the application was started with. */
    env: Record<string, string>;
}

/** How the project is started, in each mode. */
type Starts = Pick<Framework, "dev" | "prod">;

const bin = (workspace: string, name: string): string => path.join(workspace, "node_modules", ".bin", name);

async function waitUntilServing(baseUrl: string, exited: () => boolean, withinMs: number): Promise<boolean> {
    const deadline = Date.now() + withinMs;
    while (Date.now() < deadline) {
        if (exited()) return false;
        try {
            await fetch(baseUrl + "/", { signal: AbortSignal.timeout(1000) });
            return true;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 200));
        }
    }
    return false;
}

async function checkInMode(workspace: string, task: Task, mode: "dev" | "build", { dev, prod }: Starts): Promise<CheckResult> {
    let command: string[];
    if (mode === "dev") {
        command = [path.join(workspace, dev[0]), ...dev.slice(1)];
    } else {
        const built = sh(bin(workspace, "tsc"), ["-p", "tsconfig.build.json"], { cwd: workspace, timeoutMs: 180_000 });
        if (built.status !== 0) {
            return { mode, pass: false, detail: "The project does not build with tsc." };
        }
        command = ["node", ...prod];
    }

    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const child = spawn(command[0], command.slice(1), {
        cwd: workspace,
        env: { ...process.env, ...task.env, PORT: String(port), NODE_ENV: "development", NO_COLOR: "1" },
        detached: true,
        stdio: "ignore",
    });
    let exited = false;
    child.on("exit", () => (exited = true));
    const stop = (): void => {
        try {
            if (child.pid) process.kill(-child.pid, "SIGKILL");
        } catch {
            // already gone
        }
    };

    try {
        if (!(await waitUntilServing(baseUrl, () => exited, 45_000))) {
            return { mode, pass: false, detail: "The application did not start serving requests." };
        }
        const context: CheckContext = {
            env: task.env ?? {},
            async request(method, route, body, headers = {}) {
                const response = await fetch(baseUrl + route, {
                    method,
                    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
                    body: body === undefined ? undefined : JSON.stringify(body),
                    signal: AbortSignal.timeout(10_000),
                });
                const text = await response.text();
                let parsed: unknown = text;
                try {
                    parsed = JSON.parse(text);
                } catch {
                    // not JSON
                }
                return {
                    status: response.status,
                    body: parsed,
                    contentType: (response.headers.get("content-type") ?? "").split(";")[0],
                };
            },
        };
        const check = (await import(pathToFileURL(path.join(task.dir, "hidden", "check.mjs")).href)) as {
            default: (context: CheckContext) => Promise<void>;
        };
        await check.default(context);
        return { mode, pass: true };
    } catch (error) {
        return { mode, pass: false, detail: error instanceof Error ? error.message : String(error) };
    } finally {
        stop();
    }
}

/**
 * Run the project's own `npm test` on a finished project, and return why it
 * fails, or undefined when it passes. First as an agent runs it, which knows
 * the names in the task's `env` and not their values, then with the values.
 */
export function npmTest(workspace: string, task: Task): string | undefined {
    const unset = Object.fromEntries(Object.keys(task.env ?? {}).map((name) => [name, undefined]));
    const ways: Array<{ name: string; env: Record<string, string | undefined> }> = [{ name: "npm test", env: unset }];
    if (task.env) ways.push({ name: "npm test with the task's env", env: task.env });
    for (const { name, env } of ways) {
        const done = sh("npm", ["test"], { cwd: workspace, env, timeoutMs: 180_000 });
        if (done.status !== 0) return `${name} exited ${done.status}: ${(done.stdout + done.stderr).trim().slice(-600)}`;
    }
    return undefined;
}

export async function score(workspace: string, task: Task, framework: Starts): Promise<Score> {
    const compiled = sh(bin(workspace, "tsc"), ["--noEmit", "-p", "tsconfig.json"], { cwd: workspace, timeoutMs: 180_000 });
    const checks: CheckResult[] = [];
    for (const mode of task.modes) {
        checks.push(await checkInMode(workspace, task, mode, framework));
    }
    const compiles = compiled.status === 0;
    return { compiles, checks, pass: compiles && checks.every((check) => check.pass) };
}
