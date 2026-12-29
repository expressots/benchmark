// The servers http/run.ts measures: installing them, starting one, and
// checking that it answers as the others do.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { freePort, must, readJson, sh, writeJson } from "../agent/harness/lib.ts";

const HERE = import.meta.dirname;
const CACHE = path.join(HERE, ".cache");
/** What the guarded route asks for. Each server reads it from BENCH_TOKEN. */
const TOKEN = "bench-6c1f0e2a9d";

export interface Target {
    name: string;
    /** What it is, for the report. */
    kind: string;
    script: string;
    package: string;
    /** It also has the guarded route, `GET /me`. */
    guarded?: boolean;
    /** The API of ExpressoTS it is written in: v4's, which core has before 5.0, or v5's, which it has from 4.6. */
    api?: "v4" | "v5";
}

/** A server in the folder it was installed in. */
export interface Installed extends Target {
    dir: string;
    /** For the baseline: the commit it was built from. */
    commit?: string;
}

const TARGETS: Target[] = [
    { name: "Fastify", kind: "HTTP server", script: "apps/fastify/server.mjs", package: "fastify", guarded: true },
    { name: "Express", kind: "HTTP server", script: "apps/express/server.mjs", package: "express", guarded: true },
    { name: "Hono", kind: "HTTP framework", script: "apps/hono/server.mjs", package: "hono", guarded: true },
    {
        name: "ExpressoTS micro()",
        kind: "Framework, functional API",
        script: "apps/expressots-micro/server.mjs",
        package: "@expressots/adapter-express",
        api: "v4",
    },
    {
        name: "ExpressoTS",
        kind: "Framework, controllers and DI",
        script: "dist/expressots/main.js",
        package: "@expressots/adapter-express",
        api: "v4",
    },
    {
        name: "ExpressoTS 5",
        kind: "Framework, controllers and DI",
        script: "dist/expressots-v5/main.js",
        package: "@expressots/core",
        guarded: true,
        api: "v5",
    },
    {
        name: "NestJS",
        kind: "Framework, controllers and DI",
        script: "dist/nest/main.js",
        package: "@nestjs/core",
        guarded: true,
    },
];

/** A request the load generator sends, and the answer that counts. */
export interface Route {
    path: string;
    headers?: Record<string, string>;
    body: string;
}

export const HELLO: Route = { path: "/hello", body: JSON.stringify({ message: "Hello, world" }) };
export const GUARDED: Route = {
    path: "/me",
    headers: { authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ message: "Hello, Ada" }),
};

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

/** The files an install is made from, copied into it. */
const SOURCES = ["apps", "tsconfig.json", "tsconfig.v5.json", "servers.package.json"];

/** A hash of the servers' sources, so that an install made from older ones is not reused. */
function sourcesHash(): string {
    const hash = createHash("sha256");
    const add = (file: string): void => {
        const full = path.join(HERE, file);
        if (fs.statSync(full).isDirectory()) {
            for (const name of fs.readdirSync(full).sort()) add(path.join(file, name));
        } else {
            hash.update(file).update("\0").update(fs.readFileSync(full)).update("\0");
        }
    };
    SOURCES.forEach(add);
    return hash.digest("hex").slice(0, 12);
}

export interface Prepared {
    dir: string;
    commit?: string;
    /** The servers this version of ExpressoTS can run. */
    targets: Installed[];
    /** Which servers it cannot run, and why. */
    leftOut?: string;
}

/**
 * Install the servers' dependencies, with the asked version of ExpressoTS, and build them.
 *
 * @param label - A published version, or `local`.
 * @param repo - For `local`: a checkout of the monorepo, with its dependencies installed.
 */
export function prepare(label: string, repo?: string): Prepared {
    // A published version is the same whenever it is installed, and is kept
    // under its number. A build of a checkout is kept under its commit: a
    // checkout that has moved on is built and packed again, and is never
    // measured as the commit that was there before.
    let commit: string | undefined;
    if (label === "local") {
        if (!repo) throw new Error("--framework local needs --repo <path to an expressots checkout>.");
        repo = path.resolve(repo);
        commit = checkoutCommit(repo);
    }
    const dir = path.join(CACHE, commit ? `local-${commit}` : label);
    const stamp = path.join(dir, "installed.json");
    const sources = sourcesHash();
    const installed = fs.existsSync(stamp) && readJson<{ sources?: string }>(stamp).sources === sources;
    if (!installed) {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        for (const name of ["apps", "tsconfig.json", "tsconfig.v5.json"]) {
            fs.cpSync(path.join(HERE, name), path.join(dir, name), { recursive: true });
        }
        // Not named package.json: with its placeholder it is not a manifest
        // yet, and nothing should mistake this folder for a package.
        const manifest = fs.readFileSync(path.join(HERE, "servers.package.json"), "utf-8");
        if (repo && commit) {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", "*"));
            // Packing takes what is built, and what is built may be from
            // another commit. Build this one first.
            console.log(`Building ExpressoTS at ${commit} in ${repo}...`);
            must("pnpm", ["build"], { cwd: repo });
            console.log("Packing it and installing...");
            must("node", [path.join(repo, "scripts", "pack-local.mjs"), "--link", dir, "--pm", "npm"], {
                cwd: repo,
            });
        } else {
            fs.writeFileSync(path.join(dir, "package.json"), manifest.replaceAll("__FRAMEWORK__", label));
            console.log(`Installing the servers with ExpressoTS ${label}...`);
            must("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir });
        }
        // 5.0 has v4's API only as errors that name the fix, so its servers do not compile.
        if (!coreHas(dir, "./di")) {
            for (const app of ["expressots", "expressots-micro"]) fs.rmSync(path.join(dir, "apps", app), { recursive: true });
        }
        const tsc = path.join(dir, "node_modules", ".bin", "tsc");
        must(tsc, ["-p", "tsconfig.json"], { cwd: dir });
        // Its decorators are the standard ones, not the legacy ones the
        // other two TypeScript servers use, so it is a build of its own.
        if (coreHas(dir, "./next")) must(tsc, ["-p", "tsconfig.v5.json"], { cwd: dir });
        writeJson(stamp, { commit, sources });
    }
    const v4 = coreHas(dir, "./di");
    const v5 = coreHas(dir, "./next");
    const version = `ExpressoTS ${commit ?? label}`;
    const leftOut = !v5
        ? `${version} has no @expressots/core/next: the v5 preview is left out.`
        : !v4
          ? `${version} has v4's API only in @expressots/compat: the servers "ExpressoTS" and "ExpressoTS micro()" are left out.`
          : undefined;
    const targets = TARGETS.filter(({ api }) => (api === "v4" ? v4 : api === "v5" ? v5 : true)).map((target) => ({
        ...target,
        // Beside v4's API, v5 is a preview.
        name: target.api === "v5" && v4 ? "ExpressoTS v5 preview" : target.name,
        dir,
    }));
    return { dir, commit, targets, leftOut };
}

/** The v5 server of a second checkout, to measure beside the others. */
export function prepareBaseline(repo: string): Installed {
    const { commit, targets } = prepare("local", repo);
    const v5 = targets.find((target) => target.api === "v5");
    if (!v5) throw new Error(`The baseline ${commit} has no @expressots/core/next, so there is no v5 server to measure.`);
    return { ...v5, name: `${v5.name}, baseline ${commit}`, commit };
}

/**
 * Whether the installed core has this entry. `./next` is the v5 API. `./di`
 * is v4's container: it left core in the commit that made its root v5.
 */
function coreHas(dir: string, entry: string): boolean {
    const core = path.join(dir, "node_modules", "@expressots", "core", "package.json");
    return entry in (readJson<{ exports?: Record<string, unknown> }>(core).exports ?? {});
}

export interface Check {
    what: string;
    /** What is wrong with the answer, or undefined when it is as it should be. */
    problem?: string;
}

/**
 * Ask a running server for each route and compare status, body and the
 * headers that matter, so that none is fast by answering something else.
 *
 * A refusal is compared by status, `WWW-Authenticate` and media type: its
 * body is each framework's own (v5 writes a problem document).
 */
export async function conformance(target: Target, base: string): Promise<Check[]> {
    const checks: Check[] = [];
    const ask = async (
        what: string,
        route: string,
        headers: Record<string, string> | undefined,
        wrong: (response: Response, text: string) => string | false | undefined,
    ): Promise<void> => {
        const response = await fetch(base + route, { headers, signal: AbortSignal.timeout(5000) });
        const text = await response.text();
        const problem = wrong(response, text);
        checks.push({ what, problem: problem ? `${problem} (answered ${response.status} ${text.slice(0, 80)})` : undefined });
    };
    const type = (response: Response): string => (response.headers.get("content-type") ?? "").split(";")[0].trim();

    for (const route of target.guarded ? [HELLO, GUARDED] : [HELLO]) {
        await ask(`GET ${route.path}`, route.path, route.headers, (response, text) => {
            if (response.status !== 200) return "status is not 200";
            if (text !== route.body) return `body is not ${route.body}`;
            if (type(response) !== "application/json") return `content-type is "${type(response)}"`;
            const length = response.headers.get("content-length");
            return length !== String(Buffer.byteLength(text)) && `content-length is ${length}`;
        });
    }
    await ask("an unknown path", "/nothing-here", undefined, (response) => response.status !== 404 && "status is not 404");
    if (target.guarded) {
        const refused: Array<[string, Record<string, string> | undefined]> = [
            ["no token", undefined],
            ["a wrong token", { authorization: "Bearer wrong" }],
            ["another scheme", { authorization: `Basic ${TOKEN}` }],
        ];
        for (const [name, headers] of refused) {
            await ask(`GET ${GUARDED.path} with ${name}`, GUARDED.path, headers, (response, text) => {
                if (response.status !== 401) return "status is not 401";
                if (!/^Bearer\b/.test(response.headers.get("www-authenticate") ?? "")) return "WWW-Authenticate is not Bearer";
                if (!/^application\/(problem\+)?json$/.test(type(response))) return `content-type is "${type(response)}"`;
                return text.includes("Hello") && "the refusal has the guarded body";
            });
        }
    }
    return checks;
}

/** Start a server, wait until it answers, use it and stop it. */
export async function withServer<T>(target: Installed, use: (base: string) => Promise<T>): Promise<T> {
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    // The Node.js that runs this, which is the one the result names. `node` on the PATH can be another.
    const child = spawn(process.execPath, [target.script], {
        cwd: target.dir,
        env: { ...process.env, PORT: String(port), BENCH_TOKEN: TOKEN, NODE_ENV: "production", NO_COLOR: "1" },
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
                await (await fetch(base + HELLO.path, { signal: AbortSignal.timeout(1000) })).text();
                break;
            } catch {
                if (Date.now() > deadline) throw new Error(`${target.name} did not start.`);
                await new Promise((resolve) => setTimeout(resolve, 200));
            }
        }
        return await use(base);
    } finally {
        stop();
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
}
