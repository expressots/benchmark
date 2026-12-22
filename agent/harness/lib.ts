// Shared helpers: paths, running programs, copying trees.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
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
    options: { cwd?: string; env?: Record<string, string | undefined>; timeoutMs?: number } = {},
): Finished {
    const started = Date.now();
    const done = spawnSync(command, args, {
        cwd: options.cwd,
        env: { ...process.env, ...options.env },
        encoding: "utf-8",
        timeout: options.timeoutMs ?? 10 * 60_000,
        maxBuffer: 256 * 1024 * 1024,
    });
    return {
        status: done.status,
        stdout: done.stdout ?? "",
        stderr: done.stderr ?? "",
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

/**
 * Run a program in its own process group, with a time limit. When the
 * limit passes, the whole group is stopped: an agent that started a dev
 * server must not leave it holding a port for the next run.
 */
export function runGroup(
    command: string,
    args: string[],
    options: { cwd: string; env?: Record<string, string | undefined>; timeoutMs: number; input?: string },
): Promise<Finished> {
    return new Promise((resolve) => {
        const started = Date.now();
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: { ...process.env, ...options.env },
            detached: true,
            stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
        child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
        child.stdin.end(options.input ?? "");

        const stopGroup = (signal: NodeJS.Signals): void => {
            try {
                if (child.pid) process.kill(-child.pid, signal);
            } catch {
                // already gone
            }
        };
        const timer = setTimeout(() => {
            timedOut = true;
            stopGroup("SIGTERM");
            setTimeout(() => stopGroup("SIGKILL"), 3000).unref();
        }, options.timeoutMs);

        child.on("error", (error) => {
            clearTimeout(timer);
            resolve({ status: null, stdout, stderr: stderr + String(error), ms: Date.now() - started, timedOut });
        });
        child.on("close", (status) => {
            clearTimeout(timer);
            // Anything the program left running goes with it.
            stopGroup("SIGKILL");
            resolve({ status, stdout, stderr, ms: Date.now() - started, timedOut });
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
