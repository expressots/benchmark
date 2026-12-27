// Shared helpers: paths, running programs, copying trees.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";

/** The `agent/` folder of the repository. */
export const ROOT = path.resolve(import.meta.dirname, "..");
/** Installed frameworks and run workspaces. Not committed. */
export const CACHE = path.join(ROOT, ".cache");
export const RESULTS = path.join(ROOT, "results");

export interface Finished {
    status: number | null;
    stdout: string;
    stderr: string;
    ms: number;
    timedOut: boolean;
}

/** Run a program to completion and return what it printed. */
export function sh(
    command: string,
    args: string[],
    options: {
        cwd?: string;
        env?: Record<string, string | undefined>;
        /** All of the environment, instead of additions to this process's own. */
        onlyEnv?: Record<string, string>;
        timeoutMs?: number;
    } = {},
): Finished {
    const started = Date.now();
    const done = spawnSync(command, args, {
        cwd: options.cwd,
        env: options.onlyEnv ?? { ...process.env, ...options.env },
        encoding: "utf-8",
        timeout: options.timeoutMs ?? 10 * 60_000,
        maxBuffer: 256 * 1024 * 1024,
    });
    return {
        status: done.status,
        stdout: done.stdout ?? "",
        stderr: done.stderr || (done.error ? String(done.error) : ""),
        ms: Date.now() - started,
        timedOut: (done.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT",
    };
}

/** Run a program and fail loudly when it does. */
export function must(command: string, args: string[], options: Parameters<typeof sh>[2] = {}): Finished {
    const done = sh(command, args, options);
    if (done.status !== 0) {
        throw new Error(
            `${command} ${args.join(" ")} exited ${done.status}\n${(done.stdout + done.stderr).slice(-2000)}`,
        );
    }
    return done;
}

/** The signals that tell this process to end, and that it can still do something about. */
export const STOP_SIGNALS: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];

/** End with the status a shell gives a program that a signal ended. */
export function exitBy(signal: NodeJS.Signals): never {
    process.exit(128 + os.constants.signals[signal]);
}

/**
 * Run a program in its own process group, with a time limit. When the
 * limit passes, the whole group is stopped: an agent that started a dev
 * server must not leave it holding a port for the next run.
 *
 * @param options.onInterrupt - What to do when this process is told to end
 *   meanwhile, for example with Ctrl+C: it gets the signal and what the
 *   program had printed. The group is ended first, and this process after it.
 */
export function runGroup(
    command: string,
    args: string[],
    options: {
        cwd: string;
        env?: Record<string, string | undefined>;
        /** All of the environment, instead of additions to this process's own. */
        onlyEnv?: Record<string, string>;
        timeoutMs: number;
        input?: string;
        onInterrupt?: (signal: NodeJS.Signals, done: Finished) => void;
    },
): Promise<Finished> {
    return new Promise((resolve) => {
        const started = Date.now();
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: options.onlyEnv ?? { ...process.env, ...options.env },
            detached: true,
            stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
        child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
        // A program that ends without reading its input is no error of ours.
        child.stdin.on("error", () => {});
        child.stdin.end(options.input ?? "");

        const stopGroup = (signal: NodeJS.Signals): void => {
            try {
                if (child.pid) process.kill(-child.pid, signal);
            } catch {
                // already gone
            }
        };
        const end = (): void => {
            stopGroup("SIGTERM");
            setTimeout(() => stopGroup("SIGKILL"), 3000).unref();
        };
        const timer = setTimeout(() => {
            timedOut = true;
            end();
        }, options.timeoutMs);

        const { onInterrupt } = options;
        let interruptedBy: NodeJS.Signals | undefined;
        const interrupt = (signal: NodeJS.Signals): void => {
            if (!interruptedBy) end();
            interruptedBy = signal;
        };
        const signals = onInterrupt ? STOP_SIGNALS : [];
        for (const signal of signals) process.on(signal, interrupt);
        const finish = (status: number | null): void => {
            clearTimeout(timer);
            for (const signal of signals) process.off(signal, interrupt);
            const done = { status, stdout, stderr, ms: Date.now() - started, timedOut };
            if (interruptedBy) {
                try {
                    onInterrupt!(interruptedBy, done);
                } catch (error) {
                    console.error(error);
                } finally {
                    exitBy(interruptedBy);
                }
            }
            resolve(done);
        };

        child.on("error", (error) => {
            stderr += String(error);
            finish(null);
        });
        child.on("close", (status) => {
            // Anything the program left running goes with it.
            stopGroup("SIGKILL");
            finish(status);
        });
    });
}

/** Copy a folder into another, overwriting files that exist in both. */
export function overlay(from: string, to: string): void {
    if (!fs.existsSync(from)) return;
    fs.cpSync(from, to, { recursive: true, force: true });
}

/** Copy a folder with copy-on-write where the filesystem has it. */
export function cloneTree(from: string, to: string): void {
    must("cp", ["-a", "--reflink=auto", from, to]);
}

export function readJson<T>(file: string): T {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as T;
}

export function writeJson(file: string, value: unknown): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

/** A TCP port nothing is listening on. */
export function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.unref();
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const { port } = server.address() as net.AddressInfo;
            server.close(() => resolve(port));
        });
    });
}

export function median(values: number[]): number | undefined {
    if (values.length === 0) return undefined;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
    const groups = new Map<string, T[]>();
    for (const item of items) {
        const k = key(item);
        groups.set(k, [...(groups.get(k) ?? []), item]);
    }
    return groups;
}
