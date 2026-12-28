// What a real agent does in each framework of the series `v5-gate`, done by
// the stand-in under Landlock: edit, `npm test`, `npm install`, `node`.
//
// It installs the frameworks, so it runs where the series is set up: with
// the checkout beside this repository (agent/README.md) or in AGENT_TEST_REPO.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { act, root } from "./stand-in.ts";

const { agents } = await import("../agents.ts");
const { prepareFrameworks, readFrameworks, templateDir } = await import("../frameworks.ts");
const { ROOT } = await import("../lib.ts");
const { trySandbox } = await import("../sandbox.ts");
const { loadTasks } = await import("../tasks.ts");
const { changedFiles, createWorkspace } = await import("../workspace.ts");

const repo = path.resolve(process.env.AGENT_TEST_REPO ?? path.join(ROOT, "..", "..", "expressots-5.0"));
const noLandlock = trySandbox("landlock");
const skip = noLandlock ?? (fs.existsSync(repo) ? false : `no checkout of the framework in ${repo}`);

const BUILT = "test/built/main-builds-starts-answers-refuses-stops.spec.ts";
const noStarter = fs.existsSync(repo) ? false : `no checkout of the framework in ${repo}`;

test("base-v5 has the starter's test of the built application, but for its two routes", { skip: noStarter }, () => {
    const { template, base } = readFrameworks()["expressots-5.0"];
    const lines = (file: string) =>
        fs.readFileSync(file, "utf-8").replace(/^const (OPEN|CLOSED) = ".*";$/gm, "const $1;").split("\n");
    assert.deepEqual(lines(path.join(ROOT, base!, BUILT)), lines(path.join(repo, templateDir(repo, template!), BUILT)));
});

test("an agent can work in each of the four frameworks", { skip }, async (t) => {
    const frameworks = prepareFrameworks(["expressots-5.0", "express-5.2", "hono-5.0", "nestjs-12.6"], {
        repos: [repo],
        allowDirty: true,
    });
    const [task] = loadTasks("build-orders");
    for (const framework of frameworks) {
        await t.test(framework.label, async () => {
            const workspace = createWorkspace(framework, task, `${process.pid}-${framework.label}`, path.join(root, "frameworks"));
            const { outcome, answer } = await act(
                agents.claude,
                `fs.appendFileSync("README.md", "An edit.\\n");
                const readable = ${JSON.stringify(framework.readable)};
                return {
                    tarballs: readable.map((item) => fs.readdirSync(item).length > 0),
                    checkout: attempt(() => fs.readdirSync(${JSON.stringify(repo)})),
                    test: shell("npm test"),
                    // What the test of a built application writes, it deletes.
                    left: fs.readdirSync(".").filter((name) => name.startsWith("dist-test-")),
                    build: shell("npm run build"),
                    // Again from the manifest and the lockfile, with nothing in the cache.
                    install: shell("rm -rf node_modules && npm install --no-audit --no-fund"),
                    after: shell("npm test"),
                    node: shell("node -e 'console.log(1 + 1)'"),
                    git: shell("git status --short"),
                };`,
                { workspace, readable: framework.readable, hidden: [repo], timeoutMs: 300_000 },
            );
            assert.ok(answer, outcome.raw.slice(-2000));
            assert.equal(answer.checkout, "EACCES");
            assert.deepEqual(answer.tarballs, framework.readable.map(() => true));
            assert.deepEqual(answer.left, []);
            for (const step of ["test", "build", "install", "after", "node", "git"]) {
                assert.equal(answer[step].status, 0, `${step}: ${answer[step].output.slice(-2000)}`);
            }
            assert.ok(changedFiles(workspace).includes("README.md"));
        });
    }
});
