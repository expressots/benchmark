// When a local framework is installed again: node --test agent/harness/test/*.test.ts
//
// The checkout here is a stand-in with one version number for its code, and
// a build and a pack script that carry that number into the install.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { prepareFramework } from "../frameworks.ts";
import { must, readJson } from "../lib.ts";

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
