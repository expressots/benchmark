// HTTP comparison: node http/run.ts --framework 4.3.1 [--rounds 3] [--duration 20]
//
// Starts five small servers, one at a time, each answering GET /hello with
// the same JSON, and measures them with autocannon in two ways:
//
//   saturation   100 connections sending as fast as they are answered:
//                how many requests a second does it serve?
//   bursts       1,000 requests a second, which autocannon sends as one
//                burst at the start of each second: how long does a
//                request wait when a thousand arrive together?
//
// Every server runs in the same process conditions (NODE_ENV=production,
// one process, logging off) and is measured in turn, several rounds over,
// so that drift on the machine does not favour whichever ran first.

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { freePort, median, must, readJson, sh, writeJson } from "../agent/harness/lib.ts";
import { writeTable } from "./report.ts";

const HERE = import.meta.dirname;
const CACHE = path.join(HERE, ".cache");
const EXPECTED = JSON.stringify({ message: "Hello, world" });

const { values } = parseArgs({
    options: {
        framework: { type: "string" },
        repo: { type: "string" },
        rounds: { type: "string", default: "3" },
        duration: { type: "string", default: "20" },
        connections: { type: "string", default: "100" },
        rate: { type: "string", default: "1000" },
        "prepare-only": { type: "boolean", default: false },
        force: { type: "boolean", default: false },
    },
});

if (!values.framework) {
    console.error(
        "Usage: node http/run.ts --framework <ExpressoTS version, or 'local'> [--repo <expressots checkout>] " +
            "[--rounds <n>] [--duration <seconds>] [--connections <n>] [--rate <requests per second>] [--prepare-only] [--force]",
    );
    process.exit(2);
}

interface Target {
    name: string;
    /** What it is, for the report. */
    kind: string;
    command: string[];
    package: string;
}

const TARGETS: Target[] = [
    { name: "Fastify", kind: "HTTP server", command: ["node", "apps/fastify/server.mjs"], package: "fastify" },
    { name: "Express", kind: "HTTP server", command: ["node", "apps/express/server.mjs"], package: "express" },
    {
        name: "ExpressoTS micro()",
        kind: "Framework, functional API",
        command: ["node", "apps/expressots-micro/server.mjs"],
        package: "@expressots/adapter-express",
    },
    {
        name: "ExpressoTS",
        kind: "Framework, controllers and DI",
        command: ["node", "dist/expressots/main.js"],
        package: "@expressots/adapter-express",
    },
    {
        name: "NestJS",
        kind: "Framework, controllers and DI",
        command: ["node", "dist/nest/main.js"],
        package: "@nestjs/core",
    },
];

/**
 * The commit of the checkout a local build is made from.
 *
 * A result names the commit it measured, so the checkout has to be at
 * one: files changed since the commit would be measured under its name.
 */
function checkoutCommit(repo: string): string {
    const changed = sh("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: repo }).stdout.trim();
    if (changed) {
        throw new Error(
            `${repo} has changes that are not committed. A result names the commit it measured: commit or stash them first.`,
        );
    }
    return sh("git", ["rev-parse", "--short", "HEAD"], { cwd: repo }).stdout.trim();
}

/** Install the servers' dependencies, with the asked version of ExpressoTS, and build them. */
function prepare(label: string): { dir: string; commit?: string } {
    // A published version is the same whenever it is installed, and is kept
    // under its number. A build of a checkout is kept under its commit: a
    // checkout that has moved on is built and packed again, and is never
    // measured as the commit that was there before.
    let commit: string | undefined;
    if (label === "local") {
        if (!values.repo) throw new Error("--framework local needs --repo <path to an expressots checkout>.");
        commit = checkoutCommit(values.repo);
    }
    const dir = path.join(CACHE, commit ? `local-${commit}` : label);
    const stamp = path.join(dir, "installed.json");
    if (!fs.existsSync(stamp)) {
        fs.mkdirSync(dir, { recursive: true });
        fs.cpSync(path.join(HERE, "apps"), path.join(dir, "apps"), { recursive: true });
        fs.copyFileSync(path.join(HERE, "tsconfig.json"), path.join(dir, "tsconfig.json"));
        // Not named package.json: with its placeholder it is not a manifest
        // yet, and nothing should mistake this folder for a package.
        const manifest = fs.readFileSync(path.join(HERE, "servers.package.json"), "utf-8");
        if (values.repo && commit) {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", "*"));
            // Packing takes what is built, and what is built may be from
            // another commit. Build this one first.
            console.log(`Building ExpressoTS at ${commit} in ${values.repo}...`);
            must("pnpm", ["build"], { cwd: values.repo });
            console.log("Packing it and installing...");
            must("node", [path.join(values.repo, "scripts", "pack-local.mjs"), "--link", dir, "--pm", "npm"], {
                cwd: values.repo,
            });
        } else {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", label));
            console.log(`Installing the servers with ExpressoTS ${label}...`);
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
        }
        must(path.join(dir, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"], { cwd: dir });
        writeJson(stamp, { commit });
    }
    return { dir, commit };
}

interface Measurement {
    requestsPerSecond: number;
    latency: { average: number; p50: number; p90: number; p99: number; max: number };
    errors: number;
}

async function measure(
    autocannon: (options: Record<string, unknown>) => Promise<any>,
    url: string,
    options: Record<string, unknown>,
): Promise<Measurement> {
    const result = await autocannon({ url, ...options });
    return {
        requestsPerSecond: Math.round(result.requests.average),
        latency: {
            average: result.latency.average,
            p50: result.latency.p50,
            p90: result.latency.p90,
            p99: result.latency.p99,
            max: result.latency.max,
        },
        errors: result.errors + result.timeouts + result.non2xx,
    };
}

async function withServer<T>(dir: string, target: Target, use: (url: string) => Promise<T>): Promise<T> {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}/hello`;
    const child = spawn(target.command[0], target.command.slice(1), {
        cwd: dir,
        env: { ...process.env, PORT: String(port), NODE_ENV: "production", NO_COLOR: "1" },
        detached: true,
        stdio: "ignore",
    });
    const stop = (): void => {
        try {
            if (child.pid) process.kill(-child.pid, "SIGKILL");
        } catch {
            // already gone
        }
    };
    try {
        const deadline = Date.now() + 30_000;
        for (;;) {
            try {
                const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
                const text = await response.text();
                if (response.status !== 200 || text !== EXPECTED) {
                    throw new Error(`${target.name} answered ${response.status} ${text.slice(0, 80)}`);
                }
                break;
            } catch (error) {
                if (error instanceof Error && error.message.startsWith(target.name)) throw error;
                if (Date.now() > deadline) throw new Error(`${target.name} did not start.`);
                await new Promise((resolve) => setTimeout(resolve, 200));
            }
        }
        return await use(url);
    } finally {
        stop();
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
}

const { dir, commit } = prepare(values.framework);
if (values["prepare-only"]) {
    console.log(`Installed and built in ${path.relative(process.cwd(), dir)}.`);
    process.exit(0);
}
// A machine that is busy with something else gives numbers that say more
// about that something than about the servers. One busy core in four is
// already too much: the servers and the load generator need theirs.
const cores = os.cpus().length;
const load = os.loadavg()[0];
if (load > cores / 4 && !values.force) {
    console.error(
        `This machine is busy: its load average is ${load.toFixed(1)} on ${cores} cores. ` +
            "Measure when it is idle, or pass --force to measure anyway and have the result marked as unreliable.",
    );
    process.exit(3);
}

const autocannon = createRequire(path.join(dir, "package.json"))("autocannon") as (
    options: Record<string, unknown>,
) => Promise<any>;
const versionOf = (name: string): string =>
    readJson<{ version: string }>(path.join(dir, "node_modules", name, "package.json")).version;

const rounds = Number(values.rounds);
const duration = Number(values.duration);
const connections = Number(values.connections);
const rate = Number(values.rate);
const samples = new Map<string, { fixed: Measurement[]; saturated: Measurement[] }>();

for (let round = 1; round <= rounds; round++) {
    // Each round starts one place further along, so no server is always first.
    const order = TARGETS.map((_, index) => TARGETS[(index + round - 1) % TARGETS.length]);
    for (const target of order) {
        const measured = await withServer(dir, target, async (url) => {
            await measure(autocannon, url, { connections, duration: 3 }); // warm-up, not recorded
            const fixed = await measure(autocannon, url, { connections, duration, overallRate: rate });
            const saturated = await measure(autocannon, url, { connections, duration });
            return { fixed, saturated };
        });
        const kept = samples.get(target.name) ?? { fixed: [], saturated: [] };
        kept.fixed.push(measured.fixed);
        kept.saturated.push(measured.saturated);
        samples.set(target.name, kept);
        console.log(
            `round ${round}  ${target.name.padEnd(20)} burst p99 ${measured.fixed.latency.p99} ms` +
                `   saturation ${measured.saturated.requestsPerSecond} req/s`,
        );
    }
}

const mid = (numbers: number[]): number => median(numbers.map((n) => Math.round(n * 100)))! / 100;
const rows = TARGETS.map((target) => {
    const kept = samples.get(target.name)!;
    return {
        name: target.name,
        kind: target.kind,
        version: versionOf(target.package),
        fixedLoad: {
            latencyAverageMs: mid(kept.fixed.map((m) => m.latency.average)),
            latencyP50Ms: mid(kept.fixed.map((m) => m.latency.p50)),
            latencyP90Ms: mid(kept.fixed.map((m) => m.latency.p90)),
            latencyP99Ms: mid(kept.fixed.map((m) => m.latency.p99)),
            errors: kept.fixed.reduce((sum, m) => sum + m.errors, 0),
        },
        saturation: {
            requestsPerSecond: median(kept.saturated.map((m) => m.requestsPerSecond))!,
            latencyP99Ms: mid(kept.saturated.map((m) => m.latency.p99)),
            errors: kept.saturated.reduce((sum, m) => sum + m.errors, 0),
        },
        // How far apart the rounds are: the fastest over the slowest.
        spread:
            Math.round(
                (Math.max(...kept.saturated.map((m) => m.requestsPerSecond)) /
                    Math.max(1, Math.min(...kept.saturated.map((m) => m.requestsPerSecond)))) *
                    100,
            ) / 100,
        rounds: kept,
    };
});

// Rounds of one server that differ by more than a quarter were not
// measuring the server alone.
const loadAfter = os.loadavg()[0];
const noisy = rows.filter((row) => row.spread > 1.25).map((row) => row.name);
const reliable = noisy.length === 0 && load <= cores / 4 && loadAfter <= cores / 2;

const cpu = os.cpus();
const report = {
    date: new Date().toISOString().slice(0, 10),
    expressots: { label: values.framework, version: versionOf("@expressots/core"), commit },
    method: { rounds, durationSeconds: duration, connections, fixedRatePerSecond: rate, tool: `autocannon ${versionOf("autocannon")}` },
    reliable,
    loadAverage: { before: Math.round(load * 10) / 10, after: Math.round(loadAfter * 10) / 10 },
    machine: {
        cpu: cpu[0]?.model ?? "unknown",
        cores: cpu.length,
        memoryGb: Math.round(os.totalmem() / 2 ** 30),
        os: `${os.type()} ${os.release()}`,
        node: process.version,
    },
    results: rows,
};
// Named to the minute, so that a second measurement never replaces a first.
const stamp = new Date().toISOString().slice(0, 16).replace(":", "");
const file = path.join(HERE, "results", `${stamp}Z-expressots-${values.framework}.json`);
writeJson(file, report);

console.log("\n" + writeTable(file));
