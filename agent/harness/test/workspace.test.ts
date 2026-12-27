// What a workspace commits before the agent starts, and what counts as
// changed after it, for the starting project of the v5 preview.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import type { Framework } from "../frameworks.ts";
import { ROOT, must } from "../lib.ts";
import { loadTasks } from "../tasks.ts";
import { changedFiles, createWorkspace } from "../workspace.ts";

test("node_modules is not committed, and what the agent changes is found, new files and .env too", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-workspace-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (file: string, content = "x\n"): void => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    };
    const base = path.join(ROOT, "base-v5-preview");
    const install = path.join(root, "install");
    write(path.join(install, "package.json"), fs.readFileSync(path.join(base, "package.json"), "utf-8"));
    write(path.join(install, "node_modules/dependency/index.js"));
    const framework: Framework = {
        label: "test",
        dir: install,
        base,
        solutions: [],
        scripts: {},
        guidanceFile: path.join(ROOT, "frameworks", "AGENTS.v5-preview.md"),
        dev: [],
        prod: [],
        readable: [],
        resolved: { source: "npm" },
    };

    const dir = createWorkspace(framework, loadTasks("build-orders")[0], "run", root);
    const committed = must("git", ["ls-files"], { cwd: dir }).stdout.trim().split("\n");
    assert.ok(fs.existsSync(path.join(dir, "node_modules/dependency/index.js")));
    assert.deepEqual(committed.filter((file) => file.startsWith("node_modules")), []);
    for (const file of [".gitignore", "AGENTS.md", "src/app.ts"]) assert.ok(committed.includes(file), file);
    assert.deepEqual(changedFiles(dir), []);

    write(path.join(dir, "src/orders/order.module.ts"));
    write(path.join(dir, "src/app.ts"));
    fs.rmSync(path.join(dir, "test/users.spec.ts"));
    write(path.join(dir, ".env"), "API_KEY=x\n");
    write(path.join(dir, ".env.local"));
    write(path.join(dir, "node_modules/dependency/other.js"));
    write(path.join(dir, "dist/src/main.js"));
    assert.deepEqual(changedFiles(dir), [".env", ".env.local", "src/app.ts", "src/orders/order.module.ts", "test/users.spec.ts"]);
});

test("a .env is made from .env.example with secrets of its own, and counts as changed only when the agent changes it", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-workspace-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const [base, install] = [path.join(root, "base"), path.join(root, "install")];
    fs.mkdirSync(base);
    fs.mkdirSync(path.join(install, "node_modules"), { recursive: true });
    fs.writeFileSync(path.join(install, "package.json"), "{}");
    fs.writeFileSync(path.join(base, ".gitignore"), ".env\nnode_modules/\n");
    fs.writeFileSync(path.join(base, ".env.example"), "# How to\nPORT=3000\nA=replace-me\nB=replace-me\n");
    const framework: Framework = {
        label: "test", dir: install, base, solutions: [], scripts: {}, dev: [], prod: [], readable: [],
        guidanceFile: path.join(ROOT, "frameworks", "AGENTS.v5-preview.md"),
        resolved: { source: "npm" },
    };
    const dir = createWorkspace(framework, loadTasks("build-orders")[0], "run", root);
    const env = fs.readFileSync(path.join(dir, ".env"), "utf-8");
    const [, a, b] = env.match(/^# How to\nPORT=3000\nA=([0-9a-f]{64})\nB=([0-9a-f]{64})\n$/) ?? [];
    assert.ok(a && b && a !== b, "each placeholder gets a value of its own");
    assert.deepEqual(changedFiles(dir), []);
    fs.appendFileSync(path.join(dir, ".env"), "C=1\n");
    assert.deepEqual(changedFiles(dir), [".env"]);
});
