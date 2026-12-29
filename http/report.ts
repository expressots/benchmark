// Tables from the recorded measurements: node http/report.ts
//
// Reads results/*.json and writes a table beside each one, so a table can
// be rebuilt from the figures at any time.

import * as fs from "node:fs";
import * as path from "node:path";
import { readJson } from "../agent/harness/lib.ts";

interface Row {
    name: string;
    kind: string;
    version: string;
    /** For the baseline: the commit it was built from. */
    commit?: string;
    spread: number;
    /** The bursts. Absent when they were not measured. */
    fixedLoad?: { latencyP50Ms: number; latencyP99Ms: number; errors: number };
    saturation: { requestsPerSecond: number; latencyP99Ms: number; errors: number };
}

export interface Report {
    date: string;
    expressots: { label: string; version: string; commit?: string };
    reliable: boolean;
    loadAverage: { before: number; after: number };
    method: { rounds: number; durationSeconds: number; connections: number; fixedRatePerSecond?: number; tool: string };
    /** False when only saturation was measured. Not in results from before that was possible. */
    burstsMeasured?: boolean;
    /** Which servers this version of ExpressoTS cannot run, and why. */
    leftOut?: string;
    machine: { cpu: string; cores: number; memoryGb: number; os: string; node: string };
    /** `GET /hello`, on every server. */
    results: Row[];
    /** `GET /me`, behind a bearer token, on the servers that have it. Not in results from before it was added. */
    guarded?: Row[];
}

/** The tables for one measurement, fastest server first. */
export function table(report: Report): string {
    const fastestFirst = (rows: Row[]): Row[] =>
        [...rows].sort((a, b) => b.saturation.requestsPerSecond - a.saturation.requestsPerSecond);
    const isNoisy = (row: Row): boolean => row.spread > 1.25;
    const noisy = [
        ...fastestFirst(report.results).filter(isNoisy).map((row) => row.name),
        ...fastestFirst(report.guarded ?? []).filter(isNoisy).map((row) => `${row.name} (guarded)`),
    ];
    const warning = report.reliable
        ? ""
        : "> **Not reliable.** The machine was doing other work during this measurement" +
          (noisy.length ? `, and the rounds of ${noisy.join(", ")} differ by more than a quarter` : "") +
          ". Measure again on an idle machine before using these figures.\n\n";
    const bursts = report.burstsMeasured !== false;
    const burst = report.method.fixedRatePerSecond?.toLocaleString("en-US");
    // A build of a checkout carries the version of the last release in its
    // manifest. Name the commit beside it, or the row reads as that release.
    const version = (row: Row): string => {
        const commit = row.commit ?? report.expressots.commit;
        return commit && row.name.startsWith("ExpressoTS") ? `${row.version}, built from ${commit}` : row.version;
    };
    const line = (cells: string[]): string => `| ${cells.join(" | ")} |`;
    const columns = [
        ...["Server", "Version", "Kind", "Requests per second", "p99 at saturation"],
        ...(bursts ? [`p50 in a burst of ${burst}`, `p99 in a burst of ${burst}`] : []),
        "Errors",
    ];
    const tableOf = (rows: Row[]): string =>
        [
            line(columns),
            line(columns.map(() => "---")),
            ...fastestFirst(rows).map((row) =>
                line([
                    row.name,
                    version(row),
                    row.kind,
                    row.saturation.requestsPerSecond.toLocaleString("en-US"),
                    `${row.saturation.latencyP99Ms} ms`,
                    ...(row.fixedLoad ? [`${row.fixedLoad.latencyP50Ms} ms`, `${row.fixedLoad.latencyP99Ms} ms`] : []),
                    String((row.fixedLoad?.errors ?? 0) + row.saturation.errors),
                ]),
            ),
        ].join("\n") + "\n";
    return (
        warning +
        `Measured on Node.js ${report.machine.node}.${bursts ? "" : " Bursts were not measured."}${report.leftOut ? ` ${report.leftOut}` : ""}\n\n` +
        tableOf(report.results) +
        (report.guarded?.length ? `\nThe guarded route, \`GET /me\` with a bearer token:\n\n${tableOf(report.guarded)}` : "")
    );
}

/** Write the table of a result file beside it and return it. */
export function writeTable(file: string): string {
    const text = table(readJson<Report>(file));
    fs.writeFileSync(file.replace(/\.json$/, ".md"), text);
    return text;
}

if (import.meta.filename === process.argv[1]) {
    const dir = path.join(import.meta.dirname, "results");
    for (const name of fs.readdirSync(dir).filter((item) => item.endsWith(".json")).sort()) {
        console.log(`${name}\n\n${writeTable(path.join(dir, name))}`);
    }
}
