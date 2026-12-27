// A known fix that uses a change of the framework proves that the build under
// test has the change only if it does not work without it: on the baseline it
// must fail. Needs the installed baseline, which any dry run of it leaves in
// agent/.cache.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { type Framework, readFrameworks, resolveEntry } from "../frameworks.ts";
import { CACHE, ROOT, overlay, sh } from "../lib.ts";
import { score } from "../score.ts";
import { loadTasks } from "../tasks.ts";
import { createWorkspace } from "../workspace.ts";

const BASELINE = "v5-main";
const install = path.join(CACHE, "frameworks", BASELINE);
const skip = fs.existsSync(path.join(install, "installed.json")) ? false : `${BASELINE} is not installed`;

/** What tsc says of a fix that uses the change, without the change. */
const REFUSED: Record<string, RegExp> = {
    "solution.v5-main-t3": /src\/app\.ts.*error TS/,
    "solution.v5-main-t4": /src\/app\.ts.*error TS/,
};

for (const [solution, refused] of Object.entries(REFUSED)) {
    for (const task of loadTasks("build").filter(({ dir }) => fs.existsSync(path.join(dir, solution)))) {
        test(`${solution} of ${task.id} fails on ${BASELINE}`, { skip }, async (t) => {
            const root = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-solution-"));
            t.after(() => fs.rmSync(root, { recursive: true, force: true }));
            const { entry, solutions } = resolveEntry(BASELINE, readFrameworks());
            const framework: Framework = {
                label: BASELINE,
                dir: install,
                base: path.join(ROOT, entry.base!),
                solutions,
                scripts: {},
                guidanceFile: path.join(ROOT, "frameworks", entry.guidance),
                dev: ["node_modules/.bin/tsx", "src/main.ts"],
                prod: ["dist/src/main.js"],
                readable: [],
                resolved: { source: "local" },
            };
            const dir = createWorkspace(framework, task, "run", root);
            overlay(path.join(task.dir, solution), dir);

            const compiled = sh(path.join(dir, "node_modules/.bin/tsc"), ["--noEmit", "-p", "tsconfig.json"], { cwd: dir });
            t.diagnostic(compiled.stdout.trim());
            assert.match(compiled.stdout, refused);
            const { pass, checks } = await score(dir, task, framework);
            t.diagnostic(JSON.stringify(checks));
            assert.equal(pass, false);
            assert.deepEqual(checks.map((check) => check.pass), checks.map(() => false));
        });
    }
}
