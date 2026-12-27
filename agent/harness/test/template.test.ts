// The starting project that is made from a template of the checkout.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { type Template, copyTemplate, readFrameworks } from "../frameworks.ts";
import { ROOT } from "../lib.ts";
import { loadTasks } from "../tasks.ts";

function setUp(t: { after(fn: () => void): void }) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-template-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (file: string, content = file): void => {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    };
    write("repo/tpl/AGENTS.md", "The guidance,\nword for word.\n");
    write("repo/tpl/src/app.ts");
    write("repo/tpl/src/demo/a.ts");
    write("repo/tpl/README.md");
    write("repo/tpl/package.json");
    write("repo/tpl/node_modules/x/index.js");
    write("base/src/app.ts");
    const template: Template = { dir: "tpl", files: ["AGENTS.md"], omit: ["README.md", "package.json", "src/demo/"] };
    const copy = () => copyTemplate(path.join(root, "repo"), template, path.join(root, "base"), path.join(root, "into"));
    return { root, write, copy, template };
}

test("what is taken from a template is copied word for word, and nothing else", (t) => {
    const { root, copy } = setUp(t);
    copy();
    assert.deepEqual(fs.readdirSync(path.join(root, "into")), ["AGENTS.md"]);
    assert.equal(fs.readFileSync(path.join(root, "into/AGENTS.md"), "utf-8"), "The guidance,\nword for word.\n");
});

test("a file that is new in the template, or gone from it, is not passed over", (t) => {
    const { root, write, copy } = setUp(t);
    write("repo/tpl/src/demo/b.ts");
    copy();
    write("repo/tpl/src/new.ts");
    assert.throws(copy, /New in it: src\/new\.ts/);
    fs.rmSync(path.join(root, "repo/tpl/src/new.ts"));
    fs.rmSync(path.join(root, "repo/tpl/AGENTS.md"));
    assert.throws(copy, /no longer has AGENTS\.md/);
});

test("a template is found under its new name and under its old one", (t) => {
    const { root, write, copy, template } = setUp(t);
    const into = () => fs.readFileSync(path.join(root, "into/AGENTS.md"), "utf-8");
    template.dir = ["starter", "tpl"];
    copy();
    assert.equal(into(), "The guidance,\nword for word.\n");
    // What a checkout keeps of a folder after a rename, when it was installed in.
    write("repo/starter/node_modules/x/index.js");
    copy();
    assert.equal(into(), "The guidance,\nword for word.\n");

    fs.rmSync(path.join(root, "repo/starter"), { recursive: true });
    fs.renameSync(path.join(root, "repo/tpl"), path.join(root, "repo/starter"));
    write("repo/starter/AGENTS.md", "Of the new folder.\n");
    write("repo/tpl/node_modules/x/index.js");
    copy();
    assert.equal(into(), "Of the new folder.\n");
    write("repo/starter/src/new.ts");
    assert.throws(copy, /^Error: starter is not what/);

    fs.rmSync(path.join(root, "repo/starter"), { recursive: true });
    assert.throws(copy, /has no template in starter or tpl/);
});

test("expressots-5.0 takes the starter by either name", () => {
    assert.deepEqual(readFrameworks()["expressots-5.0"].template!.dir, ["templates/starter", "templates/v5-preview"]);
});

test("expressots-5.0 has the template's own guidance, and a known fix for each build task", () => {
    const entry = readFrameworks()["expressots-5.0"];
    assert.equal(entry.guidance, "template:AGENTS.md");
    assert.ok(entry.template!.files.includes("AGENTS.md"));
    // Its base must not replace a file it is meant to take from the template.
    for (const file of entry.template!.files) assert.ok(!fs.existsSync(path.join(ROOT, entry.base!, file)), file);
    const tasks = loadTasks("build");
    assert.equal(tasks.length, 5);
    for (const task of tasks) assert.ok(fs.existsSync(path.join(task.dir, entry.solution!)), task.id);
});
