// How fast the two v5 prototypes answer, next to @expressots/micro with the
// same validation written by hand. Three routes: a plain one, one whose path
// parameter a schema converts, and one whose JSON body a schema validates.
//
//   node agent/prototypes/speed/run.ts [--rounds 3] [--duration 10] [--connections 100] [--force]

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { prepareFramework } from "../../harness/frameworks.ts";
import { CACHE, freePort, median, must, readJson, writeJson } from "../../harness/lib.ts";

const HERE = import.meta.dirname;
const WORK = path.join(CACHE, "speed");

const { values } = parseArgs({
    options: {
        rounds: { type: "string", default: "3" },
        duration: { type: "string", default: "10" },
        connections: { type: "string", default: "100" },
        force: { type: "boolean", default: false },
    },
});

interface Server {
    name: string;
    /** The installed framework whose node_modules the server runs with. */
    framework: string;
    file: string;
    /** Compiled with TypeScript's legacy decorators rather than the standard ones. */
    legacyDecorators?: boolean;
}

const SERVERS: Server[] = [
    { name: "micro, by hand", framework: "v5-functional", file: "micro.mjs" },
    { name: "v5 functional", framework: "v5-functional", file: "functional.mjs" },
    { name: "v5 decorators", framework: "v5-decorators", file: "decorators.ts", legacyDecorators: true },
    { name: "v5 standard decorators", framework: "v5-decorators-standard", file: "decorators-standard.ts" },
];

const ORDER = JSON.stringify({ userId: 1, items: [{ sku: "A1", quantity: 2 }, { sku: "B2", quantity: 1 }] });
const JSON_BODY = { "content-type": "application/json" };

interface RouteCase {
    name: string;
    path: string;
    method?: string;
    body?: string;
    headers?: Record<string, string>;
}

const ROUTES: RouteCase[] = [
    { name: "GET /hello", path: "/hello" },
    { name: "GET /users/:id", path: "/users/7" },
    { name: "POST /orders", path: "/orders", method: "POST", body: ORDER, headers: JSON_BODY },
];

/** What every server must answer before it is measured, so that none is fast by skipping work. */
const EXPECTED: Array<{ route: RouteCase; status: number; includes: string }> = [
    { route: ROUTES[0], status: 200, includes: `"message":"Hello, world"` },
    { route: ROUTES[1], status: 200, includes: `"id":7` },
    { route: ROUTES[2], status: 201, includes: `"itemCount":2` },
    { route: { name: "invalid id", path: "/users/seven" }, status: 400, includes: "" },
    {
        route: { name: "invalid order", path: "/orders", method: "POST", body: `{"userId":1,"items":[]}`, headers: JSON_BODY },
        status: 400,
        includes: "",
    },
];

/** Install autocannon and put each server next to the node_modules it runs with. */
function prepare(): Map<string, string> {
    if (!fs.existsSync(path.join(WORK, "node_modules", "autocannon"))) {
        writeJson(path.join(WORK, "package.json"), { private: true, dependencies: { autocannon: "9.0.0" } });
        must("npm", ["install", "--no-audit", "--no-fund"], { cwd: WORK });
    }
    const entries = new Map<string, string>();
    for (const server of SERVERS) {
        const framework = prepareFramework(server.framework);
        const dir = path.join(WORK, path.parse(server.file).name);
        fs.mkdirSync(dir, { recursive: true });
        const modules = path.join(dir, "node_modules");
        if (!fs.existsSync(modules)) fs.symlinkSync(path.join(framework.dir, "node_modules"), modules, "dir");
        fs.copyFileSync(path.join(HERE, "servers", server.file), path.join(dir, server.file));
        if (server.file.endsWith(".ts")) {
            must(
                path.join(modules, ".bin", "tsc"),
                [
                    server.file,
                    ...(server.legacyDecorators ? ["--experimentalDecorators"] : []),
                    ...["--target", "es2022", "--module", "commonjs", "--strict", "--skipLibCheck", "--types", "node"],
                ],
                { cwd: dir },
            );
        }
        entries.set(server.name, path.join(dir, server.file.replace(/\.ts$/, ".js")));
    }
    return entries;
}

async function withServer<T>(name: string, entry: string, use: (base: string) => Promise<T>): Promise<T> {
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const child = spawn("node", [entry], {
        cwd: path.dirname(entry),
        env: { ...process.env, PORT: String(port), NODE_ENV: "production", NO_COLOR: "1" },
        detached: true,
        stdio: "ignore",
    });
    try {
        const deadline = Date.now() + 30_000;
        for (;;) {
            try {
                await fetch(`${base}/hello`, { signal: AbortSignal.timeout(1000) });
                break;
            } catch {
                if (Date.now() > deadline) throw new Error(`${name} did not start.`);
                await new Promise((resolve) => setTimeout(resolve, 200));
            }
        }
        for (const { route, status, includes } of EXPECTED) {
            const response = await fetch(base + route.path, { method: route.method, body: route.body, headers: route.headers });
            const text = await response.text();
            if (response.status !== status || !text.includes(includes)) {
                throw new Error(`${name}: ${route.name} was answered ${response.status} ${text.slice(0, 120)}, not ${status}.`);
            }
        }
        return await use(base);
    } finally {
        try {
            if (child.pid) process.kill(-child.pid, "SIGKILL");
        } catch {
            // already gone
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
}

interface Measurement {
    requestsPerSecond: number;
    latencyP50Ms: number;
    latencyP99Ms: number;
    errors: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Autocannon = (options: Record<string, unknown>) => Promise<any>;

async function measure(autocannon: Autocannon, base: string, route: RouteCase, duration: number, connections: number): Promise<Measurement> {
    const result = await autocannon({
        url: base + route.path,
        method: route.method ?? "GET",
        body: route.body,
        headers: route.headers,
        connections,
        duration,
    });
    return {
        requestsPerSecond: Math.round(result.requests.average),
        latencyP50Ms: result.latency.p50,
        latencyP99Ms: result.latency.p99,
        errors: result.errors + result.timeouts + result.non2xx,
    };
}

const entries = prepare();

// A machine busy with something else gives numbers about that something.
const cores = os.cpus().length;
const load = os.loadavg()[0];
if (load > cores / 4 && !values.force) {
    console.error(`This machine is busy: load average ${load.toFixed(1)} on ${cores} cores. Measure when it is idle, or pass --force.`);
    process.exit(3);
}

const autocannon = createRequire(path.join(WORK, "package.json"))("autocannon") as Autocannon;
const rounds = Number(values.rounds);
const duration = Number(values.duration);
const connections = Number(values.connections);
const samples = new Map<string, Measurement[]>();
const key = (server: string, route: string): string => `${server}|${route}`;

for (let round = 1; round <= rounds; round++) {
    // Each round starts one place further along, so no server is always first.
    const order = SERVERS.map((_, index) => SERVERS[(index + round - 1) % SERVERS.length]);
    for (const server of order) {
        await withServer(server.name, entries.get(server.name)!, async (base) => {
            for (const route of ROUTES) {
                await measure(autocannon, base, route, 3, connections); // warm-up, not recorded
                const measured = await measure(autocannon, base, route, duration, connections);
                samples.set(key(server.name, route.name), [...(samples.get(key(server.name, route.name)) ?? []), measured]);
                console.log(
                    `round ${round}  ${server.name.padEnd(23)} ${route.name.padEnd(16)} ` +
                        `${String(measured.requestsPerSecond).padStart(7)} req/s  p99 ${measured.latencyP99Ms} ms` +
                        (measured.errors ? `  ${measured.errors} errors` : ""),
                );
            }
        });
    }
}

const mid = (numbers: number[]): number => median(numbers.map((n) => Math.round(n * 100)))! / 100;
const results = ROUTES.map((route) => ({
    route: route.name,
    servers: SERVERS.map((server) => {
        const kept = samples.get(key(server.name, route.name))!;
        const perSecond = kept.map((m) => m.requestsPerSecond);
        return {
            name: server.name,
            requestsPerSecond: median(perSecond)!,
            latencyP50Ms: mid(kept.map((m) => m.latencyP50Ms)),
            latencyP99Ms: mid(kept.map((m) => m.latencyP99Ms)),
            errors: kept.reduce((sum, m) => sum + m.errors, 0),
            spread: Math.round((Math.max(...perSecond) / Math.max(1, Math.min(...perSecond))) * 100) / 100,
            rounds: kept,
        };
    }),
}));

const loadAfter = os.loadavg()[0];
const noisy = results.flatMap((r) => r.servers.filter((s) => s.spread > 1.25).map((s) => `${s.name} ${r.route}`));
const reliable = noisy.length === 0 && load <= cores / 4 && loadAfter <= cores / 2;
const versionOf = (framework: string, name: string): string =>
    readJson<{ version: string }>(path.join(CACHE, "frameworks", framework, "node_modules", name, "package.json")).version;

const report = {
    date: new Date().toISOString().slice(0, 10),
    micro: versionOf("v5-functional", "@expressots/micro"),
    zod: versionOf("v5-functional", "zod"),
    method: { rounds, durationSeconds: duration, connections, tool: `autocannon ${readJson<{ version: string }>(path.join(WORK, "node_modules", "autocannon", "package.json")).version}` },
    reliable,
    noisy,
    loadAverage: { before: Math.round(load * 10) / 10, after: Math.round(loadAfter * 10) / 10 },
    machine: { cpu: os.cpus()[0]?.model ?? "unknown", cores, memoryGb: Math.round(os.totalmem() / 2 ** 30), os: `${os.type()} ${os.release()}`, node: process.version },
    results,
};
const stamp = new Date().toISOString().slice(0, 16).replace(":", "");
const file = path.join(HERE, "results", `${stamp}Z.json`);
writeJson(file, report);

console.log(`\n${reliable ? "" : "NOT RELIABLE: " + (noisy.join(", ") || "the machine was busy") + "\n"}`);
console.log("| Route | Server | Requests a second | Next to micro by hand | p99 latency |");
console.log("| --- | --- | ---: | ---: | ---: |");
for (const { route, servers } of results) {
    const floor = servers[0].requestsPerSecond;
    for (const s of servers) {
        console.log(`| ${route} | ${s.name} | ${s.requestsPerSecond} | ${Math.round((s.requestsPerSecond / floor) * 100)}% | ${s.latencyP99Ms} ms |`);
    }
}
console.log(`\nWritten to ${path.relative(process.cwd(), file)}`);
