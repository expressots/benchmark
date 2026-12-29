# HTTP comparison

How fast does ExpressoTS answer a request, next to the servers it is built on and the framework it is most often compared with?

## What is measured

Seven servers answer `GET /hello` with the same JSON, `{"message":"Hello, world"}`:

| Server | What it is | Source |
| --- | --- | --- |
| Fastify | HTTP server | [`apps/fastify/server.mjs`](apps/fastify/server.mjs) |
| Express | HTTP server. ExpressoTS v4 and, by default, NestJS run on it | [`apps/express/server.mjs`](apps/express/server.mjs) |
| Hono | HTTP framework, on its Node server | [`apps/hono/server.mjs`](apps/hono/server.mjs) |
| ExpressoTS `micro()` | v4's functional API | [`apps/expressots-micro/server.mjs`](apps/expressots-micro/server.mjs) |
| ExpressoTS | v4's controllers and dependency injection | [`apps/expressots/main.ts`](apps/expressots/main.ts) |
| ExpressoTS 5 | v5's controllers and dependency injection, from `@expressots/core/next`, served by `serve()` from `@expressots/micro/node` | [`apps/expressots-v5/main.ts`](apps/expressots-v5/main.ts) |
| NestJS | Controllers and dependency injection, on Express | [`apps/nest/main.ts`](apps/nest/main.ts) |

Which of the three ExpressoTS servers run depends on the version:

- Before 4.6 there is no `@expressots/core/next`: the v5 server is left out.
- In 4.6 all three run, and the v5 one is named "ExpressoTS v5 preview".
- From 5.0 `@expressots/core` is v5, and v4's API is in `@expressots/compat`: the two v4 servers are left out.

The runner says which servers it left out, and so does the result.

Fastify, Express, Hono, ExpressoTS 5 and NestJS also answer a **guarded route**, `GET /me`: `{"message":"Hello, Ada"}` for the right bearer token, 401 for anything else. It has a table of its own, and is there for the gate of 5.0: a plain and a guarded route ahead of those of Hono, Express and NestJS on Node.js 22, 24 and 26, and not slower than an earlier commit within the noise. Fastify is measured too and may lead by about 7%, which the maintainer accepted for 5.0 on 27 December 2026. The five make the same check, a string comparison, each where its framework puts one: an `onRequest` hook on the route in Fastify, a middleware on the route in Express and Hono, an authenticator and `requireAuth()` in v5, a guard with `@UseGuards()` in NestJS. Hono's is a small middleware rather than its own `bearerAuth`, which does more work (it hashes both tokens, or tests the header with a regular expression) and would flatter ExpressoTS.

Each one is measured in two ways with [autocannon](https://github.com/mcollina/autocannon), over 100 connections:

- **Saturation:** every connection sends its next request as soon as the last one is answered. The question is how many requests a second the server can serve.
- **Bursts:** 1,000 requests a second. autocannon does not spread them over the second: each connection sends its ten one after another when the second starts, then waits for the next. The question is how long a request waits when a thousand arrive together.

## Conditions

- One process per server, `NODE_ENV=production`, logging off, every other setting as the framework ships it.
- Fastify's two routes have a response schema, because its documentation recommends one; results up to 26 December 2026 were measured without it.
- The servers are measured one at a time, over several rounds, starting one place further along the list each round, so that drift on the machine does not favour whichever runs first. The figures are medians over the rounds.
- Before each server is measured, its answers are checked: status, body, `Content-Type` and `Content-Length`, a 404 for an unknown path, and the refusals of the guarded route.
- Each server's route is warmed up for three seconds, which are not recorded. The bursts come next and saturation last, so with `--saturation-only` a server has run for less time when it is measured: do not compare such a result with one that has bursts.
- The servers run on the Node.js that runs `run.ts`, which is the one the result names.
- The machine has to be idle. The runner refuses to start when the load average is above a quarter of the cores, and marks a result as not reliable when one server's rounds differ by more than a quarter. `--force` measures anyway and keeps the mark.
- The load generator runs on the same machine, over loopback. That measures the servers against each other. It does not predict what a deployment will serve.

## Run it

```sh
node http/run.ts --framework 4.3.1
node http/run.ts --framework local --repo ../expressots   # a build that is not published yet
node http/check.ts --framework local --repo ../expressots # only check that the servers answer the same
```

With `--framework local` the checkout is built, packed and installed as a published version would be. Install its dependencies first (`pnpm install`). Its tracked files must have no uncommitted changes, because the result names the commit it measured; each commit is built once and kept, until the servers here change. The folder is kept for every Node.js version: one preparation serves them all.

To compare two commits, give the second checkout as `--baseline`. Its v5 server is one more row, named with its commit and measured in the same rounds, from its own installed folder:

```sh
node http/run.ts --framework local --repo ../expressots --baseline ../expressots-before --prepare-only
node http/run.ts --framework local --repo ../expressots --baseline ../expressots-before --saturation-only --rounds 7 --duration 10
```

Prepare first, as here: building leaves the machine too busy to measure for a minute or two.

Options: `--rounds` (3), `--duration` in seconds per measurement (20), `--connections` (100), `--rate`, the requests a second of the bursts (1000), `--saturation-only`, to leave the bursts out, `--out`, the folder for the result files (`results/`).

Results are written to `results/` as JSON, with the machine and the Node.js version they were measured on, and as a table, which names the Node.js version too. `node http/report.ts` rebuilds the tables from the JSON files.

## Results

[3 December 2026](results/2026-12-03-request-path.md): ExpressoTS 4.3.1 and two builds of 4.4.0, before and after its request path was made cheaper, and the published 4.4.0.

## Reading the result

- A hello-world route measures the cost of the framework's own request path. An application spends most of its time elsewhere: in its database, its validation, its own code.
- Fastify is expected to lead. ExpressoTS v4 and NestJS both add a layer over an HTTP server, and the honest comparison for v4 is with Express, which it runs on, and with NestJS, which makes the same kind of promise. ExpressoTS 5 does not run on Express: compare it with Hono as well.
- Differences of a few percent between rounds are noise. The JSON file keeps every round.

## The 2024 comparison

The [first comparison](https://github.com/expressots/expressots/wiki/Benchmark) was run in 2024 with k6: 1,000 virtual users sending one request a second each. That fixes the load near 1,000 requests a second and measures latency, so all four servers showed the same request rate. Its script was not kept. [`k6/script.js`](k6/script.js) reconstructs it from the published summary, for anyone who wants the same shape of test:

```sh
TARGET=http://127.0.0.1:3000 k6 run http/k6/script.js
```

It needs a server that is already running. `--prepare-only` installs and builds them and prints the folder to start one from. `ROUTE` and `TOKEN` ask for the guarded route:

```sh
node http/run.ts --framework local --repo ../expressots --prepare-only
cd http/.cache/local-<commit>
PORT=3000 BENCH_TOKEN=secret NODE_ENV=production node dist/expressots-v5/main.js   # or apps/hono/server.mjs
TARGET=http://127.0.0.1:3000 ROUTE=/me TOKEN=secret k6 run http/k6/script.js       # in another terminal, from the repository
```

That test held the load near 1,000 requests a second, so it could not say how many requests each server can serve. The saturation measurement here answers that.
