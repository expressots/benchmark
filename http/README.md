# HTTP comparison

How fast does ExpressoTS answer a request, next to the servers it is built on and the framework it is most often compared with?

## What is measured

Five servers answer `GET /hello` with the same JSON, `{"message":"Hello, world"}`:

| Server | What it is | Source |
| --- | --- | --- |
| Fastify | HTTP server | [`apps/fastify/server.mjs`](apps/fastify/server.mjs) |
| Express | HTTP server. ExpressoTS and, by default, NestJS run on it | [`apps/express/server.mjs`](apps/express/server.mjs) |
| ExpressoTS `micro()` | The framework's functional API | [`apps/expressots-micro/server.mjs`](apps/expressots-micro/server.mjs) |
| ExpressoTS | The framework's controllers and dependency injection | [`apps/expressots/main.ts`](apps/expressots/main.ts) |
| NestJS | Controllers and dependency injection, on Express | [`apps/nest/main.ts`](apps/nest/main.ts) |

Each one is measured in two ways with [autocannon](https://github.com/mcollina/autocannon), over 100 connections:

- **Saturation:** every connection sends its next request as soon as the last one is answered. The question is how many requests a second the server can serve.
- **Bursts:** 1,000 requests a second. autocannon does not spread them over the second: each connection sends its ten one after another when the second starts, then waits for the next. The question is how long a request waits when a thousand arrive together.

## Conditions

- One process per server, `NODE_ENV=production`, logging off, every other setting as the framework ships it.
- The servers are measured one at a time, over several rounds, starting one place further along the list each round, so that drift on the machine does not favour whichever runs first. The figures are medians over the rounds.
- Each measurement follows three seconds of warm-up that are not recorded.
- The machine has to be idle. The runner refuses to start when the load average is above a quarter of the cores, and marks a result as not reliable when one server's rounds differ by more than a quarter. `--force` measures anyway and keeps the mark.
- The load generator runs on the same machine, over loopback. That measures the servers against each other. It does not predict what a deployment will serve.

## Run it

```sh
node http/run.ts --framework 4.3.1
node http/run.ts --framework local --repo ../expressots   # a build that is not published yet
```

With `--framework local` the checkout is built, packed and installed as a published version would be. Its tracked files must have no uncommitted changes, because the result names the commit it measured; each commit is built once and kept.

Options: `--rounds` (3), `--duration` in seconds per measurement (20), `--connections` (100), `--rate`, the requests a second of the bursts (1000).

Results are written to `results/` as JSON, with the machine they were measured on, and as a table. `node http/report.ts` rebuilds the tables from the JSON files.

## Results

[3 December 2026](results/2026-12-03-request-path.md): ExpressoTS 4.3.1 and two builds of 4.4.0, before and after its request path was made cheaper, and the published 4.4.0.

## Reading the result

- A hello-world route measures the cost of the framework's own request path. An application spends most of its time elsewhere: in its database, its validation, its own code.
- Fastify is expected to lead. ExpressoTS and NestJS both add a layer over an HTTP server, and the honest comparison for ExpressoTS is with Express, which it runs on, and with NestJS, which makes the same kind of promise.
- Differences of a few percent between rounds are noise. The JSON file keeps every round.

## The 2024 comparison

The [first comparison](https://github.com/expressots/expressots/wiki/Benchmark) was run in 2024 with k6: 1,000 virtual users sending one request a second each. That fixes the load near 1,000 requests a second and measures latency, so all four servers showed the same request rate. Its script was not kept. [`k6/script.js`](k6/script.js) reconstructs it from the published summary, for anyone who wants the same shape of test:

```sh
TARGET=http://127.0.0.1:3000 k6 run http/k6/script.js
```

That test held the load near 1,000 requests a second, so it could not say how many requests each server can serve. The saturation measurement here answers that.
