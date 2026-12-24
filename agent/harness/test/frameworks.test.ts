// When a local framework is installed again: node --test agent/harness/test/*.test.ts
//
// The checkout here is a stand-in with one version number for its code, and
// a build and a pack script that carry that number into the install.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import {
    type FrameworkRecords,
    lockDifferences,
    prepareFramework,
    prepareFrameworks,
    readFrameworks,
    solutionFor,
} from "../frameworks.ts";
import { ROOT, must, readJson } from "../lib.ts";
import { writeScripts } from "../workspace.ts";

const LABEL = "v5-preview-local";

const PACK = `
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[process.argv.indexOf("--link") + 1];
const packs = path.resolve(import.meta.dirname, "..", ".local-packs");
const version = fs.readFileSync("lib/version", "utf-8");
fs.rmSync(packs, { recursive: true, force: true });
fs.mkdirSync(packs);
const manifest = { dependencies: {} };
for (const name of ["core", "micro", "cli"]) {
    const tarball = path.join(packs, name + "-" + version + ".tgz");
    fs.writeFileSync(tarball, "");
    manifest.dependencies["@expressots/" + name] = "file:" + tarball;
    const installed = path.join(dir, "node_modules", "@expressots", name);
    fs.mkdirSync(installed, { recursive: true });
    fs.writeFileSync(path.join(installed, "package.json"), JSON.stringify({ version }));
}
fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
// As npm does: what a lockfile names is kept, and without one the newest is taken.
const lockfile = path.join(dir, "package-lock.json");
const lock = fs.existsSync(lockfile)
    ? JSON.parse(fs.readFileSync(lockfile, "utf-8"))
    : { packages: { "": {}, "node_modules/other": { version: "newest with " + version } } };
lock.packages["node_modules/@expressots/core"] = { version };
fs.writeFileSync(lockfile, JSON.stringify(lock));
`;

function setUp(t: { after(fn: () => void): void }) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-test-")));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const repo = path.join(root, "expressots");
    const cache = path.join(root, "cache");
    fs.mkdirSync(path.join(repo, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(repo, "scripts", "pack-local.mjs"), PACK);
    fs.writeFileSync(path.join(repo, ".gitignore"), ".local-packs/\nlib/\n");
    fs.writeFileSync(
        path.join(repo, "package.json"),
        JSON.stringify({ name: "x", private: true, scripts: { build: "mkdir -p lib && cp version lib/version" } }),
    );
    const git = (...args: string[]) =>
        must("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], {
            cwd: repo,
        }).stdout.trim();
    const write = (version: string) => fs.writeFileSync(path.join(repo, "version"), version);
    const commit = (version: string) => {
        write(version);
        git("add", "-A");
        git("commit", "-q", "-m", version);
        return git("rev-parse", "HEAD");
    };
    git("init", "-q");
    // A file left in the install shows whether it was reused.
    const marker = path.join(cache, "frameworks", LABEL, "marker");
    const prepare = (allowDirty = false) => {
        const { resolved, dir } = prepareFramework(LABEL, { repo, cache, allowDirty });
        const reused = fs.existsSync(marker);
        fs.writeFileSync(marker, "");
        const installed = readJson<{ version: string }>(
            path.join(dir, "node_modules/@expressots/core/package.json"),
        ).version;
        return { commit: resolved.commit, dirty: resolved.dirty, recorded: resolved["@expressots/core"], installed, reused };
    };
    return { repo, cache, git, write, commit, prepare };
}

test("a local framework is reused at one commit and installed again at another", (t) => {
    const { git, commit, prepare } = setUp(t);
    const first = commit("1.0.0");
    const at = (sha: string, version: string, reused: boolean) => ({
        commit: sha, dirty: undefined, recorded: version, installed: version, reused,
    });
    assert.deepEqual(prepare(), at(first, "1.0.0", false));
    assert.deepEqual(prepare(), at(first, "1.0.0", true));
    // The build output still holds 1.0.0 here: it has to be built again.
    const second = commit("2.0.0");
    assert.deepEqual(prepare(), at(second, "2.0.0", false));
    assert.deepEqual(prepare(), at(second, "2.0.0", true));
    git("checkout", "-q", first);
    assert.deepEqual(prepare(), at(first, "1.0.0", false));
});

test("a local framework is installed again when its tarballs are gone", (t) => {
    const { repo, commit, prepare } = setUp(t);
    commit("1.0.0");
    prepare();
    fs.rmSync(path.join(repo, ".local-packs"), { recursive: true });
    assert.equal(prepare().reused, false);
});

test("uncommitted changes are refused, or installed every time when allowed", (t) => {
    const { git, write, commit, prepare } = setUp(t);
    commit("1.0.0");
    prepare();
    write("1.0.1");
    assert.throws(() => prepare(), /not committed/);
    for (const version of ["1.0.1", "1.0.2"]) {
        write(version);
        const dirty = prepare(true);
        assert.deepEqual([dirty.installed, dirty.dirty, dirty.reused], [version, true, false]);
    }
    // Back at the commit the dirty install names: it is not that commit's code.
    git("checkout", "-q", "version");
    const clean = prepare();
    assert.deepEqual([clean.installed, clean.dirty, clean.reused], ["1.0.0", undefined, false]);
});

test("a local framework needs its checkout, even when it is installed", (t) => {
    const { cache, commit, prepare } = setUp(t);
    commit("1.0.0");
    prepare();
    assert.throws(() => prepareFramework(LABEL, { cache }), /--repo/);
});

test("a published version is installed once", (t) => {
    const { cache } = setUp(t);
    const dir = path.join(cache, "frameworks", "4.5.1");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "installed.json"), JSON.stringify({ core: "4.5.1", source: "npm" }));
    assert.deepEqual(prepareFramework("4.5.1", { cache }).resolved, { core: "4.5.1", source: "npm" });
});

/** A cache in which the baseline of the v5 variants looks installed. */
function withBaseline(t: { after(fn: () => void): void }) {
    const { cache, ...rest } = setUp(t);
    const dir = path.join(cache, "frameworks", "v5-preview-4.6.0");
    const resolved = { "@expressots/core": "4.6.0", "@expressots/micro": "4.6.0", "@expressots/cli": "4.6.0", source: "npm" };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "installed.json"), JSON.stringify(resolved));
    fs.writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify({ packages: { "node_modules/other": { version: "1.0.0" } } }));
    return { ...rest, cache, dir, resolved };
}

test("the variants of 4.6.0 use its install and differ by their one change", (t) => {
    const { cache, dir, resolved } = withBaseline(t);
    const baseline = prepareFramework("v5-preview-4.6.0", { cache });
    assert.deepEqual([baseline.dir, baseline.resolved, baseline.scripts], [dir, resolved, {}]);
    const guidance = (name: string) => path.join(path.dirname(baseline.guidanceFile), name);
    assert.deepEqual(prepareFramework("v5-preview-4.6.0-t1", { cache }), {
        ...baseline,
        label: "v5-preview-4.6.0-t1",
        guidanceFile: guidance("AGENTS.v5-preview.t1-example.md"),
    });
    assert.deepEqual(prepareFramework("v5-preview-4.6.0-t2", { cache }), {
        ...baseline,
        label: "v5-preview-4.6.0-t2",
        guidanceFile: guidance("AGENTS.v5-preview.t2-check.md"),
        scripts: { test: "expressots check && jest --runInBand" },
    });
});

test("a variant from a branch has its own install, and its baseline's fixes where it has none", (t) => {
    const { cache, repo, commit } = withBaseline(t);
    const head = commit("4.7.0");
    const records: FrameworkRecords = {
        ...readFrameworks(),
        branch: { variantOf: "v5-preview-4.6.0", source: "local", solution: "solution.branch" },
        nested: { variantOf: "branch" },
    };
    const branch = prepareFramework("branch", { cache, repo, records });
    assert.equal(branch.dir, path.join(cache, "frameworks", "branch"));
    assert.deepEqual([branch.resolved.commit, branch.resolved["@expressots/core"]], [head, "4.7.0"]);

    const task = { dir: path.join(cache, "task") };
    const folder = (name: string) => path.join(task.dir, name);
    assert.equal(solutionFor(branch, task), undefined);
    fs.mkdirSync(folder("solution.v5-preview"), { recursive: true });
    assert.equal(solutionFor(branch, task), folder("solution.v5-preview"));
    fs.mkdirSync(folder("solution.branch"));
    assert.equal(solutionFor(branch, task), folder("solution.branch"));

    assert.throws(() => prepareFramework("branch", { cache, records }), /--repo/);
    assert.throws(() => prepareFramework("nested", { cache, records }), /not an entry with a source of its own/);
});

test("the variants of v5-main are each their checkout, with the baseline's versions of other packages", (t) => {
    const main = setUp(t);
    const t3 = setUp(t);
    const { cache } = main;
    const commits = { main: main.commit("1.0.0"), t3: t3.commit("2.0.0") };
    // The baseline last: it is installed first all the same.
    const labels = ["v5-main-t3", "v5-main-t2", "v5-main-t1", "v5-main"];
    const repos = [`v5-main=${main.repo}`, `v5-main-t3=${t3.repo}`];
    const prepare = () => prepareFrameworks(labels, { cache, repos });
    const other = (dir: string): string =>
        readJson<{ packages: Record<string, { version: string }> }>(path.join(dir, "package-lock.json")).packages[
            "node_modules/other"
        ].version;

    const [three, two, one, baseline] = prepare();
    assert.deepEqual([three, two, one, baseline].map(({ label }) => label), labels);
    assert.deepEqual([one.dir, two.dir], [baseline.dir, baseline.dir]);
    assert.deepEqual([one.resolved, two.resolved], [baseline.resolved, baseline.resolved]);
    assert.deepEqual([baseline.resolved.commit, three.resolved.commit], [commits.main, commits.t3]);
    assert.deepEqual([baseline.scripts, one.scripts, three.scripts], [{}, {}, {}]);
    assert.deepEqual(two.scripts, { test: "expressots check && jest --runInBand" });
    assert.equal(new Set([one, two, three, baseline].map(({ guidanceFile }) => guidanceFile)).size, 4);
    assert.deepEqual([other(baseline.dir), other(three.dir)], ["newest with 1.0.0", "newest with 1.0.0"]);

    // Reused while the baseline is, and installed again after it.
    const marker = path.join(three.dir, "marker");
    fs.writeFileSync(marker, "");
    prepare();
    assert.ok(fs.existsSync(marker));
    main.commit("1.1.0");
    prepare();
    assert.ok(!fs.existsSync(marker));
    assert.equal(other(three.dir), "newest with 1.1.0");

    // Neither has a checkout to fall back on, and T3 no lockfile without its baseline.
    assert.throws(() => prepareFrameworks(labels, { cache, repos: repos.slice(0, 1) }), /"v5-main-t3" is packed from a checkout/);
    fs.rmSync(baseline.dir, { recursive: true });
    assert.throws(() => prepareFrameworks(["v5-main-t3"], { cache, repos }), /starts from the lockfile of "v5-main"/);
});

test("differences between lockfiles are named, but not those of the framework's own packages", (t) => {
    const { cache } = setUp(t);
    fs.mkdirSync(cache, { recursive: true });
    const lockfile = (name: string, packages: Record<string, string>): string => {
        const file = path.join(cache, name);
        const entries = Object.entries(packages).map(([place, version]) => [place, { version }]);
        fs.writeFileSync(file, JSON.stringify({ packages: { "": { version: name }, ...Object.fromEntries(entries) } }));
        return file;
    };
    const same = { "node_modules/zod": "4.0.0" };
    const before = lockfile("before", { ...same, "node_modules/@expressots/core": "1", "node_modules/a": "1.0.0", "node_modules/b": "1.0.0" });
    const after = lockfile("after", {
        ...same,
        "node_modules/@expressots/core": "2",
        "node_modules/a": "1.0.1",
        "node_modules/@expressots/core/node_modules/b": "2.0.0",
    });
    assert.deepEqual(lockDifferences(before, before), []);
    assert.deepEqual(lockDifferences(before, after), [
        "node_modules/@expressots/core/node_modules/b: none -> 2.0.0",
        "node_modules/a: 1.0.0 -> 1.0.1",
        "node_modules/b: 1.0.0 -> none",
    ]);
});

test("a script is changed in place, and nothing else in the manifest", (t) => {
    const { cache } = setUp(t);
    fs.mkdirSync(cache, { recursive: true });
    const manifest = path.join(cache, "package.json");
    const before = fs.readFileSync(path.join(ROOT, "base-v5-preview", "package.json"), "utf-8");
    fs.writeFileSync(manifest, before);
    writeScripts(manifest, { test: "expressots check && jest --runInBand" });
    assert.equal(fs.readFileSync(manifest, "utf-8"), before.replace('"jest --runInBand"', '"expressots check && jest --runInBand"'));
});
