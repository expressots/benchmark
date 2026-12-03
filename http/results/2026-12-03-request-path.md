# HTTP comparison, 3 December 2026: 4.3.1 and two builds of 4.4.0

ExpressoTS's controllers served 5,835 requests a second on 4.3.1 and 7,060 on the build of 4.4.0, 21% more. NestJS served about 7,500 in both sessions, so the controllers went from 22.0% behind NestJS to 6.5% behind.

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

4.4.0 was published later the same day, from the code of the "after" column. Measured from npm ([`2026-12-03T2253Z-expressots-4.4.0`](2026-12-03T2253Z-expressots-4.4.0.md)): controllers 6,100 requests a second, NestJS 6,615, Express 8,064. The controllers are at 92.2% of NestJS, against 93.5% for the build.

That session was not a quiet one. Other programs started on the machine while it ran, every server was 8 to 16% slower than in the "after" session, and the three rounds of Fastify, Express and NestJS differ from each other by 13 to 21%, where they differ by 1 to 3% in the "after" session. The runner's limit is 25%, so the result is not marked unreliable, but it is the weaker of the two measurements of the same code. The table above keeps the build's figures. The published packages are to be measured again on an idle machine.

## What this does not show

- **Not an application.** One route returning a small JSON object measures the framework's own request path. An application spends most of its time in its database, its validation and its own code.
- **Not a deployment.** The load generator runs on the same machine, over loopback.
- **Not yet a clean release result.** The "after" column is a build of `main` at the commit 4.4.0 was published from. The measurement of the published packages was disturbed; see above.

Machine: Intel Core i7-9750H, 12 logical cores, 31 GB, Linux, Node 22.22.1. Method: autocannon 9.0.0, 100 connections, three rounds of 20 seconds per server, medians. The conditions are in [the README](../README.md).
