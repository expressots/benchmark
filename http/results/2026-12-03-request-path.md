# HTTP comparison, 3 December 2026: 4.3.1 and two builds of 4.4.0

ExpressoTS's controllers served 5,835 requests a second on 4.3.1 and 7,060 on the build of 4.4.0, 21% more. NestJS served about 7,500 in both sessions, so the controllers went from 22.0% behind NestJS to 6.5% behind. Two later measurements of the published 4.4.0 put that at about 8%.

| Requests per second | 4.3.1 | 4.4.0 build, before | 4.4.0 build, after |
| --- | --- | --- | --- |
| Fastify 5.12.8 | 40,493 | 35,558 | 41,317 |
| Express 5.2.1 | 8,780 | 7,551 | 8,817 |
| ExpressoTS `micro()` | 7,482 | 6,689 | 7,646 |
| NestJS 12.6.3 | 7,477 | 6,597 | 7,548 |
| ExpressoTS, controllers | 5,835 | 5,286 | 7,060 |
| Controllers, as a share of NestJS | 78.0% | 80.1% | 93.5% |
| Controllers, as a share of Express | 66.5% | 70.0% | 80.1% |

The three columns are three sessions on one machine, each marked reliable by the runner:

| Column | ExpressoTS | Result |
| --- | --- | --- |
| 4.3.1 | 4.3.1 from npm | [`2026-12-03-expressots-4.3.1`](2026-12-03-expressots-4.3.1.md) |
| 4.4.0 build, before | `main` at `6f73411d` | [`2026-12-03T0923Z-expressots-local`](2026-12-03T0923Z-expressots-local.md) |
| 4.4.0 build, after | `main` at `aedfcb4f` | [`2026-12-03T1223Z-expressots-local`](2026-12-03T1223Z-expressots-local.md) |

## Reading it

- **Compare the shares, not the columns.** In the middle session Fastify, Express and NestJS, which are the same in all three, were 12 to 14% slower than in the other two: the machine was, not the servers. The shares of NestJS and of Express are taken inside one session each, and they are what moved.
- **What changed between "before" and "after"** is the request path of a controller, in two pull requests: [#1033](https://github.com/expressots/expressots/pull/1033), which stops the framework writing five fields onto every request and doing per request what it can do once, and [#1032](https://github.com/expressots/expressots/pull/1032), a fix to how path parameters are converted. Measured as CPU time of the server process, a request went from 194 to 166 microseconds; NestJS takes 147 and Express 125.
- **`micro()` is level with NestJS** in all three sessions, within 1.5%. It did not change.
- **The controllers are still behind NestJS, by 6.5%, and behind Express by 20%.** What is left is mostly the design: ExpressoTS makes a container and a controller instance for every request.
- **Fastify leads by a wide margin**, as expected of an HTTP server measured next to frameworks built on Express.

## The published 4.4.0

4.4.0 was published later the same day, from the code of the "after" column, and measured twice from npm:

| Requests per second | Build, `aedfcb4f` | 4.4.0, first run | 4.4.0, second run |
| --- | --- | --- | --- |
| Fastify 5.12.8 | 41,317 | 34,611 | 38,769 |
| Express 5.2.1 | 8,817 | 8,064 | 8,332 |
| NestJS 12.6.3 | 7,548 | 6,615 | 7,293 |
| ExpressoTS `micro()` | 7,646 | 6,967 | 7,117 |
| ExpressoTS, controllers | 7,060 | 6,100 | 6,705 |
| Controllers, as a share of NestJS | 93.5% | 92.2% | 91.9% |
| Controllers, as a share of Express | 80.1% | 75.6% | 80.5% |
| Largest difference between a server's rounds | 3% | 21% | 11% |

Results: [`2026-12-03T2253Z-expressots-4.4.0`](2026-12-03T2253Z-expressots-4.4.0.md) and [`2026-12-03T2349Z-expressots-4.4.0`](2026-12-03T2349Z-expressots-4.4.0.md).

- **The packages on npm behave as the build did.** Three measurements of the same code put the controllers between 91.9% and 93.5% of NestJS, against 78.0% on 4.3.1.
- **The build's session is the quietest of the three**, so the first table keeps its figures. In the first run of the published packages other programs started on the machine, and the rounds of one server differ by up to 21%. The second was calmer and still not as quiet as the build's.
- **Read the gap to NestJS as 6 to 8%**, not as 6.5% exactly.

## What this does not show

- **Not an application.** One route returning a small JSON object measures the framework's own request path. An application spends most of its time in its database, its validation and its own code.
- **Not a deployment.** The load generator runs on the same machine, over loopback.
- **Not one number.** The "after" column is a build of `main` at the commit 4.4.0 was published from. The published packages were measured twice and came out one to two points lower against NestJS; see above.

Machine: Intel Core i7-9750H, 12 logical cores, 31 GB, Linux, Node 22.22.1. Method: autocannon 9.0.0, 100 connections, three rounds of 20 seconds per server, medians. The conditions are in [the README](../README.md).
