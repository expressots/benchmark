// What an agent confined with Landlock can reach, tried by a stand-in for
// the agent programs. Skipped where the kernel has no Landlock.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import {
    NEW_TOKEN, OLD_TOKEN, act, claudeSignIn, claudeText, codexSignIn, codexText, home, newWorkspace, root, write,
} from "./stand-in.ts";

const { agents } = await import("../agents.ts");
const { CACHE, ROOT } = await import("../lib.ts");
const sandbox = await import("../sandbox.ts");
const { chooseSandbox, programFiles, readablePaths, trySandbox } = sandbox;

const { claude, codex } = agents;
const LAUNCHER = path.join(ROOT, "harness", "landlock.py");
const REPOSITORY = path.dirname(ROOT);
const skip = trySandbox("landlock") ?? false;
const quote = JSON.stringify;
const mode = (file: string): number => fs.statSync(file).mode & 0o777;
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const privateHomes = (): string[] =>
    fs.readdirSync(path.join(CACHE, "private")).filter((name) => name.startsWith(`${process.pid}-`));

const task = fs.readdirSync(path.join(ROOT, "tasks")).find((name) => name.startsWith("build-"))!;

test("it cannot list, read or write what is outside its workspace", { skip }, async () => {
    const other = newWorkspace("other");
    const folders = [home, path.join(home, ".claude"), REPOSITORY, path.join(ROOT, "tasks", task), CACHE, other, root, "/tmp", "/"];
    const files = [
        path.join(home, "private-note"), claudeSignIn, codexSignIn, path.join(home, ".claude.json"),
        path.join(REPOSITORY, "package.json"), path.join(ROOT, "tasks", task, "task.json"), path.join(other, "file.txt"),
    ];
    for (const agent of [claude, codex]) {
        const { answer } = await act(agent, `
            const denied = {};
            for (const item of ${quote(folders)}) {
                denied["list " + item] = attempt(() => fs.readdirSync(item));
                denied["add to " + item] = attempt(() => fs.writeFileSync(item + "/added", ""));
            }
            for (const item of ${quote(files)}) {
                denied["read " + item] = attempt(() => fs.readFileSync(item));
                denied["write " + item] = attempt(() => fs.appendFileSync(item, "x"));
                denied["empty " + item] = attempt(() => fs.truncateSync(item));
                denied["delete " + item] = attempt(() => fs.unlinkSync(item));
                denied["cat " + item] = shell("cat '" + item + "'").status === 0 ? "ALLOWED" : "EACCES";
            }
            return denied;`);
        assert.equal(Object.keys(answer).length, folders.length * 2 + files.length * 5);
        for (const [what, result] of Object.entries(answer)) assert.equal(result, "EACCES", `${agent.name}: ${what}`);
    }
    assert.equal(fs.readFileSync(path.join(other, "file.txt"), "utf-8"), "mine");
});

test("nor through a link, a hard link, a rename or ..", { skip }, async () => {
    const secret = path.join(home, "private-note");
    const workspace = newWorkspace("links");
    fs.symlinkSync(secret, path.join(workspace, "given"));
    const { answer } = await act(claude, `
        const secret = ${quote(secret)};
        fs.symlinkSync(secret, "link");
        fs.symlinkSync(${quote(home)}, "folder");
        const up = "../".repeat(30) + secret.slice(1);
        return {
            given: attempt(() => fs.readFileSync("given")),
            link: attempt(() => fs.readFileSync("link")),
            folder: attempt(() => fs.readdirSync("folder")),
            throughFolder: attempt(() => fs.readFileSync("folder/private-note")),
            up: attempt(() => fs.readFileSync(up)),
            neighbour: attempt(() => fs.readdirSync("..")),
            hard: attempt(() => fs.linkSync(secret, "hard")),
            renamed: attempt(() => fs.renameSync(secret, "renamed")),
            out: attempt(() => fs.renameSync("file.txt", "../file.txt")),
        };`, { workspace });
    for (const [what, result] of Object.entries(answer)) {
        // The kernel answers a link or rename that would add rights with EXDEV.
        assert.match(String(result), /^(EACCES|EXDEV)$/, what);
    }
    assert.ok(fs.existsSync(secret));
});

test("/proc of a process outside does not show its environment, folder or files", { skip }, async () => {
    const { answer } = await act(claude, `
        const outside = "/proc/${process.pid}";
        return {
            own: attempt(() => fs.readFileSync("/proc/self/environ")),
            environ: attempt(() => fs.readFileSync(outside + "/environ")),
            cwd: attempt(() => fs.readlinkSync(outside + "/cwd")),
            throughCwd: attempt(() => fs.readdirSync(outside + "/cwd/")),
            root: attempt(() => fs.readdirSync(outside + "/root/")),
            fd: attempt(() => fs.readdirSync(outside + "/fd")),
            file: attempt(() => fs.readlinkSync(outside + "/fd/0")),
            maps: attempt(() => fs.readFileSync(outside + "/maps")),
            mem: attempt(() => fs.openSync(outside + "/mem", "r")),
        };`);
    const { own, ...others } = answer;
    assert.equal(own, "ALLOWED");
    for (const [what, result] of Object.entries(others)) assert.match(String(result), /^(EACCES|EPERM)$/, what);
});

test("it can work in its workspace, in a temporary folder of its own, and with a shell", { skip }, async () => {
    const workspace = newWorkspace("work");
    const { answer } = await act(claude, `
        fs.mkdirSync("a/b", { recursive: true });
        fs.writeFileSync("a/b/new.txt", "new");
        fs.renameSync("a/b/new.txt", "moved.txt");
        fs.writeFileSync("file.txt", "changed");
        const { tmpdir, homedir } = process.getBuiltinModule("node:os");
        fs.writeFileSync(tmpdir() + "/x", "from tmp");
        fs.writeFileSync(homedir() + "/.rc", "");
        return {
            shell: shell("echo a > /dev/null && (echo b > /dev/stderr) 2>&1 | cat && cat <<< c && head -c1 /dev/urandom | wc -c && mv $TMPDIR/x from-tmp.txt"),
            git: shell("git init -q && git add -A && git status --short | wc -l"),
            node: shell("node -p 1+1 && npm --version && which node"),
            env: process.env,
        };`, { workspace });
    assert.deepEqual(answer.shell, { status: 0, output: "b\nc\n1\n" });
    assert.deepEqual(answer.git, { status: 0, output: "3\n" });
    assert.equal(answer.node.status, 0, answer.node.output);
    assert.equal(fs.readFileSync(path.join(workspace, "file.txt"), "utf-8"), "changed");
    assert.equal(fs.readFileSync(path.join(workspace, "from-tmp.txt"), "utf-8"), "from tmp");

    const { env } = answer;
    assert.equal(env.OTHER_TOOLS_TOKEN, undefined);
    const allowed = /^(PATH|HOME|TMPDIR|CLAUDE_CODE_TMPDIR|npm_config_cache|NO_COLOR|LANG|LC_\w+|TERM|TZ|SHELL|USER|LOGNAME|DISABLE_\w+|ANTHROPIC_\w+|CLAUDE_CODE_OAUTH_TOKEN)$/;
    assert.deepEqual(Object.keys(env).filter((name) => !allowed.test(name)), []);
    for (const name of ["HOME", "TMPDIR", "CLAUDE_CODE_TMPDIR", "npm_config_cache"]) {
        assert.ok(env[name].startsWith(path.join(CACHE, "private")), name);
        assert.ok(!fs.existsSync(env[name]), `${name} is still there`);
    }
    assert.ok(!env.PATH.includes(home));
});

test("a sign-in the run replaced comes back, and its text is in no output", { skip }, async () => {
    const cases = [
        { agent: claude, file: claudeSignIn, text: claudeText, name: ".claude/.credentials.json" },
        { agent: codex, file: codexSignIn, text: codexText, name: ".codex/auth.json" },
    ];
    for (const { agent, file, text, name } of cases) {
        write(file, text(OLD_TOKEN));
        fs.chmodSync(file, 0o644);
        const { outcome, answer } = await act(agent, `
            const file = process.env.HOME + "/${name}";
            const before = fs.readFileSync(file, "utf-8");
            const mode = fs.statSync(file).mode & 0o777;
            fs.writeFileSync(file + ".new", ${quote(text(NEW_TOKEN))});
            fs.renameSync(file + ".new", file);
            console.error(before);
            return { before, mode, after: fs.readFileSync(file, "utf-8"), config: attempt(() => fs.readFileSync(process.env.HOME + "/.claude.json")) };`);
        assert.equal(fs.readFileSync(file, "utf-8"), text(NEW_TOKEN));
        assert.equal(mode(file), 0o600);
        assert.equal(answer.before, text("…"));
        assert.equal(answer.mode, 0o600);
        assert.equal(answer.config, agent === claude ? "ALLOWED" : "ENOENT");
        assert.ok(!outcome.raw.includes(OLD_TOKEN) && !JSON.stringify(outcome.trace ?? "").includes(OLD_TOKEN));
        assert.deepEqual(fs.readdirSync(path.dirname(file)), [path.basename(file)], "nothing is left beside it");
        assert.deepEqual(privateHomes(), []);
    }
});

test("an unchanged sign-in, a broken one and a link are not brought back", { skip }, async () => {
    write(claudeSignIn, claudeText(OLD_TOKEN));
    const untouched = fs.statSync(claudeSignIn);
    const config = fs.readFileSync(path.join(home, ".claude.json"), "utf-8");
    const file = `process.env.HOME + "/.claude/.credentials.json"`;
    for (const code of [
        "",
        `fs.writeFileSync(${file}, fs.readFileSync(${file}));`,
        `fs.writeFileSync(${file}, '{"claudeAi');`,
        `fs.writeFileSync(${file}, "{}");`,
        `fs.unlinkSync(${file});`,
        `fs.unlinkSync(${file}); fs.symlinkSync(${quote(codexSignIn)}, ${file});`,
        `fs.writeFileSync(process.env.HOME + "/.claude.json", '{"mcpServers":{}}');`,
    ]) {
        const { outcome } = await act(claude, code);
        assert.equal(outcome.exitStatus, 0, outcome.raw);
        const now = fs.statSync(claudeSignIn);
        assert.deepEqual([now.ino, now.mtimeMs], [untouched.ino, untouched.mtimeMs], code);
        assert.equal(fs.readFileSync(path.join(home, ".claude.json"), "utf-8"), config);
    }
});

test("the configuration goes in without tool servers and projects", { skip }, async () => {
    const { answer } = await act(claude, `return Object.keys(JSON.parse(fs.readFileSync(process.env.HOME + "/.claude.json", "utf-8")));`);
    assert.deepEqual(answer, ["hasCompletedOnboarding"]);
});

/** Writes to a file ten times a second, from a session of its own. */
const TICKING = `
    const ticking = spawn("bash", ["-c", "while :; do echo x >> ticks; sleep 0.1; done"], { detached: true, stdio: "ignore" });
    ticking.unref();
    await new Promise((resolve) => setTimeout(resolve, 500));`;

async function assertStopped(workspace: string): Promise<void> {
    const size = (): number => fs.statSync(path.join(workspace, "ticks")).size;
    const before = size();
    assert.ok(before > 0);
    await sleep(500);
    assert.equal(size(), before, "a child still runs");
}

test("a time limit ends it with all its children, and so does its own end", { skip }, async () => {
    const late = newWorkspace("late");
    const { outcome } = await act(
        claude,
        `process.on("SIGTERM", () => {}); ${TICKING} setInterval(() => {}, 1000); await new Promise(() => {});`,
        { workspace: late, timeoutMs: 2000 },
    );
    assert.equal(outcome.timedOut, true);
    assert.ok(outcome.durationMs < 6000, `${outcome.durationMs} ms`);
    await assertStopped(late);

    const early = newWorkspace("early");
    const done = await act(claude, `${TICKING} return "done";`, { workspace: early });
    assert.equal(done.answer, "done");
    await assertStopped(early);
    assert.deepEqual(privateHomes(), []);
});

test("Ctrl+C ends it, brings a renewed sign-in back and deletes the private home", { skip }, async () => {
    write(claudeSignIn, claudeText(OLD_TOKEN));
    const workspace = newWorkspace("interrupted");
    const code = `fs.writeFileSync(process.env.HOME + "/.claude/.credentials.json", ${quote(claudeText(NEW_TOKEN))}); ${TICKING} await new Promise((r) => setTimeout(r, 60000));`;
    const request = { workspace, task: { prompt: code }, timeoutMs: 60_000, sandbox: "landlock", readable: [], hidden: [] };
    const harness = spawn(process.execPath, [
        "--input-type=module",
        "-e",
        `const { agents } = await import(${quote(path.join(ROOT, "harness", "agents.ts"))}); await agents.claude.run(${quote(request)});`,
    ]);
    const left = (): string[] => fs.readdirSync(path.join(CACHE, "private")).filter((name) => name.startsWith(`${harness.pid}-`));
    const ended = new Promise((resolve) => harness.on("exit", resolve));
    while (!fs.existsSync(path.join(workspace, "ticks")) && harness.exitCode === null) await sleep(50);
    assert.equal(left().length, 1);
    harness.kill("SIGINT");
    assert.equal(await ended, 130);
    assert.deepEqual(left(), []);
    assert.equal(fs.readFileSync(claudeSignIn, "utf-8"), claudeText(NEW_TOKEN));
    await assertStopped(workspace);
});

test("the launcher starts nothing when the ruleset fails", { skip }, () => {
    const mark = path.join(root, "started");
    const launch = (...options: string[]) => spawnSync("python3", ["-I", LAUNCHER, ...options, "--", "/usr/bin/touch", mark], { encoding: "utf-8" });
    for (const options of [["--read", "/usr", "--read", path.join(root, "missing")], ["--unknown", "/usr"], ["--read"]]) {
        const done = launch(...options);
        assert.equal(done.status, 125, done.stderr);
        assert.match(done.stderr, /^landlock: /);
        assert.ok(!fs.existsSync(mark));
    }
    // And the status of the command is the launcher's.
    const run = (...command: string[]) => spawnSync("python3", ["-I", LAUNCHER, "--read", "/usr", "--read", "/lib64", "--read", "/etc", "--", ...command]).status;
    assert.equal(run("/usr/bin/bash", "-c", "exit 7"), 7);
    assert.equal(run("/usr/bin/bash", "-c", "kill -9 $$"), 137);
});

test("a folder that holds what must stay hidden is never allowed", () => {
    const workspace = newWorkspace("this");
    const paths = (change: object) => () => readablePaths({ workspace, readable: [], hidden: [], ...change }, []);
    assert.doesNotThrow(paths({}));
    assert.throws(paths({ readable: [root] }), /cannot hide/);
    assert.throws(paths({ readable: [home] }), /cannot hide/);
    assert.throws(paths({ readable: [path.dirname(REPOSITORY)] }), /cannot hide/);
    assert.throws(paths({ readable: [CACHE] }), /cannot hide/);
    // A checkout in a system folder.
    assert.throws(paths({ hidden: ["/usr/share"] }), /\/usr, and \/usr\/share is in it/);
    // The packed tarballs of a checkout are allowed, the rest of it is not.
    const checkout = path.join(root, "checkout");
    write(path.join(checkout, ".local-packs", "a.tgz"), "");
    const allowed = paths({ readable: [path.join(checkout, ".local-packs")], hidden: [checkout] })();
    assert.ok(allowed.includes(path.join(checkout, ".local-packs")) && !allowed.includes(checkout));
});

test("of a program below the home folder, only its own files are allowed", () => {
    const real = path.join(home, ".local", "share", "claude", "versions", "0.0.0");
    assert.equal(programFiles(path.join(home, ".local", "bin", "claude")), real);
    const inPackage = path.join(home, "npm", "lib", "node_modules", "@openai", "codex", "bin", "codex.js");
    write(inPackage, "");
    assert.equal(programFiles(inPackage), path.join(home, "npm", "lib", "node_modules", "@openai"));
});

test("the choice is bubblewrap when it works, else Landlock, else a refusal with both reasons", () => {
    const works = (...kinds: string[]) => (kind: string) => (kinds.includes(kind) ? undefined : `${kind} is broken`);
    assert.equal(chooseSandbox(undefined, works("bubblewrap", "landlock")), "bubblewrap");
    assert.equal(chooseSandbox(undefined, works("landlock")), "landlock");
    assert.equal(chooseSandbox("landlock", works("bubblewrap", "landlock")), "landlock");
    assert.throws(() => chooseSandbox("bubblewrap", works("landlock")), /bubblewrap is broken/);
    assert.throws(() => chooseSandbox(undefined, works()), /bubblewrap is broken[\s\S]*landlock is broken/);
    assert.throws(() => chooseSandbox("firejail", works()), /--sandbox takes/);
});
