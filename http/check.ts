// Do the servers answer the same? node http/check.ts --framework local --repo ../expressots
//
// Starts each server and compares its answers: status, body and the
// headers that matter. http/run.ts makes the same checks before it
// measures a server; this shows them without measuring.

import { parseArgs } from "node:util";
import { conformance, prepare, withServer } from "./servers.ts";

const { values } = parseArgs({ options: { framework: { type: "string" }, repo: { type: "string" } } });
if (!values.framework) {
    console.error("Usage: node http/check.ts --framework <ExpressoTS version, or 'local'> [--repo <expressots checkout>]");
    process.exit(2);
}

const { targets, leftOut } = prepare(values.framework, values.repo);
if (leftOut) console.log(leftOut);
let failed = 0;
for (const target of targets) {
    console.log(target.name);
    for (const { what, problem } of await withServer(target, (base) => conformance(target, base))) {
        console.log(`  ${problem ? "FAIL" : "ok  "}  ${what}${problem ? `: ${problem}` : ""}`);
        if (problem) failed++;
    }
}
console.log(failed ? `\n${failed} answers differ.` : "\nEvery server answers the same.");
process.exitCode = failed ? 1 : 0;
