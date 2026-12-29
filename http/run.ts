// HTTP comparison: node http/run.ts --framework 4.3.1 [--rounds 3] [--duration 20]
//
// Starts the small servers of apps/, one at a time, each answering GET /hello
// with the same JSON, and measures them with autocannon in two ways:
//
//   saturation   100 connections sending as fast as they are answered:
//                how many requests a second does it serve?
//   bursts       1,000 requests a second, which autocannon sends as one
//                burst at the start of each second: how long does a
//                request wait when a thousand arrive together?
//
// Fastify, Express, Hono, ExpressoTS 5 and NestJS also have a guarded route,
// GET /me, which needs a bearer token. It is measured the same way, into a
// table of its own.
//
// --saturation-only leaves the bursts out. --baseline <checkout> measures the
// v5 server of a second checkout of expressots in the same rounds.
//
// Every server runs in the same process conditions (NODE_ENV=production,
// one process, logging off) and is measured in turn, several rounds over,
// so that drift on the machine does not favour whichever ran first.

import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { median, readJson, writeJson } from "../agent/harness/lib.ts";
import { writeTable } from "./report.ts";
import { conformance, GUARDED, HELLO, prepare, prepareBaseline, withServer, type Route } from "./servers.ts";

const HERE = import.meta.dirname;

const { values } = parseArgs({
    options: {
        framework: { type: "string" },
        repo: { type: "string" },
        baseline: { type: "string" },
        "saturation-only": { type: "boolean", default: false },
        rounds: { type: "string", default: "3" },
        duration: { type: "string", default: "20" },
        connections: { type: "string", default: "100" },
        rate: { type: "string", default: "1000" },
        out: { type: "string", default: path.join(HERE, "results") },
        "prepare-only": { type: "boolean", default: false },
        force: { type: "boolean", default: false },
    },
});

if (!values.framework) {
    console.error(
        "Usage: node http/run.ts --framework <ExpressoTS version, or 'local'> [--repo <expressots checkout>] [--baseline <expressots checkout>] " +
            "[--rounds <n>] [--duration <seconds>] [--connections <n>] [--rate <requests per second>] [--saturation-only] [--out <folder>] [--prepare-only] [--force]",
    );
    process.exit(2);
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

const { dir, commit, targets, leftOut } = prepare(values.framework, values.repo);
if (leftOut) console.log(leftOut);
const baseline = values.baseline ? prepareBaseline(values.baseline) : undefined;
// Next to the v5 server it is compared with, so that the two are measured close together.
if (baseline) targets.splice(targets.findIndex((target) => target.api === "v5") + 1, 0, baseline);
if (values["prepare-only"]) {
    for (const folder of [dir, ...(baseline ? [baseline.dir] : [])]) {
        console.log(`Installed and built in ${path.relative(process.cwd(), folder)}.`);
    }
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
const versionOf = (name: string, folder = dir): string =>
    readJson<{ version: string }>(path.join(folder, "node_modules", name, "package.json")).version;

const rounds = Number(values.rounds);
const duration = Number(values.duration);
const connections = Number(values.connections);
const rate = Number(values.rate);
const bursts = !values["saturation-only"];
const widest = Math.max(...targets.map((target) => target.name.length));
interface Kept {
    /** The bursts. Absent when they are not measured. */
    fixed?: Measurement[];
    saturated: Measurement[];
}
const samples = new Map<Route, Map<string, Kept>>([
    [HELLO, new Map()],
    [GUARDED, new Map()],
]);

for (let round = 1; round <= rounds; round++) {
    // Each round starts one place further along, so no server is always first.
    const order = targets.map((_, index) => targets[(index + round - 1) % targets.length]);
    for (const target of order) {
        await withServer(target, async (base) => {
            const wrong = (await conformance(target, base)).filter((check) => check.problem);
            if (wrong.length) {
                throw new Error(`${target.name}: ${wrong.map((check) => `${check.what}: ${check.problem}`).join("; ")}`);
            }
            for (const route of target.guarded ? [HELLO, GUARDED] : [HELLO]) {
                const url = base + route.path;
                const headers = route.headers;
                await measure(autocannon, url, { headers, connections, duration: 3 }); // warm-up, not recorded
                const fixed = bursts && (await measure(autocannon, url, { headers, connections, duration, overallRate: rate }));
                const saturated = await measure(autocannon, url, { headers, connections, duration });
                const kept = samples.get(route)!.get(target.name) ?? { ...(bursts && { fixed: [] }), saturated: [] };
                if (fixed) kept.fixed!.push(fixed);
                kept.saturated.push(saturated);
                samples.get(route)!.set(target.name, kept);
                console.log(
                    `round ${round}  ${target.name.padEnd(widest)} ${route.path.padEnd(6)}` +
                        (fixed ? ` burst p99 ${fixed.latency.p99} ms  ` : "") +
                        ` saturation ${saturated.requestsPerSecond} req/s`,
                );
            }
        });
    }
}

const mid = (numbers: number[]): number => median(numbers.map((n) => Math.round(n * 100)))! / 100;
/** One row for each server that has the route. */
const rowsOf = (route: Route) =>
    targets
        .filter((target) => samples.get(route)!.has(target.name))
        .map((target) => {
            const kept = samples.get(route)!.get(target.name)!;
            const perSecond = kept.saturated.map((m) => m.requestsPerSecond);
            return {
                name: target.name,
                kind: target.kind,
                version: versionOf(target.package, target.dir),
                commit: target.commit,
                fixedLoad: kept.fixed && {
                    latencyAverageMs: mid(kept.fixed.map((m) => m.latency.average)),
                    latencyP50Ms: mid(kept.fixed.map((m) => m.latency.p50)),
                    latencyP90Ms: mid(kept.fixed.map((m) => m.latency.p90)),
                    latencyP99Ms: mid(kept.fixed.map((m) => m.latency.p99)),
                    errors: kept.fixed.reduce((sum, m) => sum + m.errors, 0),
                },
                saturation: {
                    requestsPerSecond: median(perSecond)!,
                    latencyP99Ms: mid(kept.saturated.map((m) => m.latency.p99)),
                    errors: kept.saturated.reduce((sum, m) => sum + m.errors, 0),
                },
                // How far apart the rounds are: the fastest over the slowest.
                spread: Math.round((Math.max(...perSecond) / Math.max(1, Math.min(...perSecond))) * 100) / 100,
                rounds: kept,
            };
        });
const rows = rowsOf(HELLO);
const guarded = rowsOf(GUARDED);

// Rounds of one server that differ by more than a quarter were not
// measuring the server alone.
const loadAfter = os.loadavg()[0];
const noisy = [...rows, ...guarded].some((row) => row.spread > 1.25);
const reliable = !noisy && load <= cores / 4 && loadAfter <= cores / 2;

const cpu = os.cpus();
const report = {
    date: new Date().toISOString().slice(0, 10),
    expressots: { label: values.framework, version: versionOf("@expressots/core"), commit },
    method: { rounds, durationSeconds: duration, connections, fixedRatePerSecond: bursts ? rate : undefined, tool: `autocannon ${versionOf("autocannon")}` },
    burstsMeasured: bursts,
    leftOut,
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
    guarded,
};
// Named to the minute, so that a second measurement never replaces a first.
const stamp = new Date().toISOString().slice(0, 16).replace(":", "");
const file = path.join(values.out, `${stamp}Z-expressots-${values.framework}.json`);
writeJson(file, report);

console.log("\n" + writeTable(file));
