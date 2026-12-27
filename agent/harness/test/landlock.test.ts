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
const {
    bubblewrapped, chooseSandbox, createPrivateHome, deletePrivateHome, landlocked, programFiles, readablePaths, trySandbox,
} = sandbox;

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

/** What the stand-in tries on a folder of /proc, with the numbers of open files to try. All results, by entry. */
const LOOK = `
    // Enough to tell: a refusal comes on opening, or on the first read. All of
    // pagemap would be too much, and a pipe could be waited for without end.
    const peek = (file) => attempt(() => {
        const opened = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
        try {
            fs.readSync(opened, Buffer.alloc(4096));
        } finally {
            fs.closeSync(opened);
        }
    });
    const look = (folder, numbers) => {
        const results = {};
        for (const name of [
            "environ", "auxv", "maps", "smaps", "smaps_rollup", "numa_maps", "pagemap", "mem",
            "syscall", "stack", "io", "personality",
        ]) {
            results[name] = peek(folder + "/" + name);
        }
        for (const name of ["cwd", "root", "exe", "ns/mnt"]) results["link " + name] = attempt(() => fs.readlinkSync(folder + "/" + name));
        for (const name of ["cwd", "root", "map_files"]) results["list " + name] = attempt(() => fs.readdirSync(folder + "/" + name + "/"));
        for (const number of numbers) {
            results["link fd/" + number] = attempt(() => fs.readlinkSync(folder + "/fd/" + number));
            results["fd/" + number] = peek(folder + "/fd/" + number);
            results["fdinfo/" + number] = peek(folder + "/fdinfo/" + number);
        }
        return results;
    };`;

test("/proc of a process outside does not show its environment, folder, memory or files", { skip }, async (t) => {
    const secret = `held-open-${process.pid}-0123456789abcdef`;
    const file = path.join(home, "held-open");
    write(file, secret);
    const held = fs.openSync(file, "r");
    try {
        const outside = `/proc/${process.pid}`;
        const { outcome, answer } = await act(claude, `${LOOK}
            const outside = ${quote(outside)};
            const list = (folder) => {
                try {
                    return fs.readdirSync(folder);
                } catch (error) {
                    return error.code;
                }
            };
            const numbers = list(outside + "/fd");
            const threads = list(outside + "/task");
            const tried = new Set(["${held}", ...(Array.isArray(numbers) ? numbers : [])]);
            const results = look(outside, tried);
            for (const thread of Array.isArray(threads) ? threads : []) {
                for (const [what, result] of Object.entries(look(outside + "/task/" + thread, tried))) {
                    results["task/" + thread + ": " + what] = result;
                }
            }
            const mine = fs.openSync("file.txt", "r");
            return {
                numbers, threads, results,
                own: look("/proc/self", [mine]), mine,
                text: shell("cat " + outside + "/fd/${held}").output,
            };`);
        assert.ok(answer, outcome.raw);
        const { numbers, threads, results, own, mine, text } = answer;
        const wrong: string[] = [];
        const expect = (right: boolean, what: string): void => void (right || wrong.push(what));

        // The numbers can be listed: for that the kernel asks only for the
        // rights on the folder, which the same user has. It is no leak: they
        // say how many files are open. Where one leads, what is in it and its
        // fdinfo need the right to trace the process, which Landlock takes away.
        expect(Array.isArray(numbers) && numbers.includes(String(held)), `list fd: ${quote(numbers)}, and not a list with ${held}`);
        expect(Array.isArray(threads) && threads.includes(String(process.pid)), `list task: ${quote(threads)}, and not a list with ${process.pid}`);

        // These exist in every kernel, for as long as this process runs.
        const files = [`link fd/${held}`, `fd/${held}`, `fdinfo/${held}`];
        const always = ["environ", "maps", "mem", "link cwd", "link root", "link exe", "list cwd", "list root", ...files];
        const certain = new Set([...always, ...always.map((what) => `task/${process.pid}: ${what}`)]);
        const missing = new Set<string>();
        for (const [what, result] of Object.entries<string>(results)) {
            // Not in this kernel, or a file closed or a thread ended since the listing.
            if (/^(ENOENT|ESRCH)$/.test(result) && !certain.has(what)) missing.add(what.replace(/\d+/g, "*"));
            else expect(/^(EACCES|EPERM)$/.test(result), `${what}: ${result}`);
        }
        for (const what of certain) expect(what in results, `${what}: not tried`);
        expect(!text.includes(secret), "the text of the open file was read");
        // Without the confinement the same user can read it, so the refusals are due to that.
        const unconfined = spawnSync("cat", [`${outside}/fd/${held}`], { encoding: "utf-8" });
        expect(unconfined.stdout === secret, `unconfined fd/${held}: not readable either, ${unconfined.stderr.trim()}`);
        // The same looks do find something where they may.
        for (const what of ["environ", "maps", "link cwd", "list cwd", `link fd/${mine}`, `fd/${mine}`, `fdinfo/${mine}`]) {
            expect(own[what] === "ALLOWED", `its own ${what}: ${own[what]}`);
        }

        t.diagnostic(`tried ${Object.keys(results).length} entries, of ${numbers.length} open files and ${threads.length} threads`);
        t.diagnostic(`not there: ${[...missing].join(", ") || "none"}`);
        assert.equal(wrong.length, 0, `${wrong.length} wrong:\n${wrong.join("\n")}`);
    } finally {
        fs.closeSync(held);
    }
});

test("no sign-in is in the arguments of a process, which every process can read", { skip }, async () => {
    const names = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN", "OPENAI_API_KEY", "CODEX_API_KEY"];
    const before = names.map((name) => process.env[name]);
    const token = (name: string): string => `value-of-${name}`;
    for (const name of names) process.env[name] = token(name);
    try {
        const secrets = [OLD_TOKEN, NEW_TOKEN, "server-token", process.env.OTHER_TOOLS_TOKEN!, ...names.map(token)];
        const assertNone = (text: string, whose: string): void => {
            for (const secret of secrets) assert.ok(!text.includes(secret), `${secret} is in the arguments of ${whose}`);
        };
        for (const [agent, name] of [[claude, "ANTHROPIC_API_KEY"], [codex, "OPENAI_API_KEY"]] as const) {
            // As hex, because the harness takes sign-ins out of what an agent prints.
            const { answer } = await act(agent, `
                const hex = (text) => Buffer.from(text).toString("hex");
                return { args: hex(JSON.stringify(process.argv)), env: hex(process.env.${name}) };`);
            const text = (hex: string): string => Buffer.from(hex, "hex").toString();
            assert.equal(text(answer.env), token(name), "it did get the sign-in");
            assertNone(text(answer.args), agent.name);
        }
        const request = { workspace: newWorkspace("arguments"), readable: [], hidden: [] };
        const access = { signIn: claudeSignIn, config: path.join(home, ".claude.json"), env: names };
        const made = createPrivateHome();
        try {
            const { argv, env } = landlocked(request, access, made, ["claude"]);
            assert.equal(env.ANTHROPIC_API_KEY, token("ANTHROPIC_API_KEY"));
            assertNone(argv.join("\0"), "the launcher");
        } finally {
            deletePrivateHome(made);
        }
        assertNone(bubblewrapped(request, access, ["claude"]).join("\0"), "bubblewrap");
        assertNone([process.execPath, ...process.execArgv, ...process.argv].join("\0"), "the harness");
    } finally {
        names.forEach((name, index) => {
            if (before[index] === undefined) delete process.env[name];
            else process.env[name] = before[index];
        });
    }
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
    const allowed = /^(PATH|HOME|TMPDIR|CLAUDE_CODE_TMPDIR|TMPPREFIX|npm_config_cache|NO_COLOR|LANG|LC_\w+|TERM|TZ|SHELL|USER|LOGNAME|DISABLE_\w+|ANTHROPIC_\w+|CLAUDE_CODE_OAUTH_TOKEN)$/;
    assert.deepEqual(Object.keys(env).filter((name) => !allowed.test(name)), []);
    for (const name of ["HOME", "TMPDIR", "CLAUDE_CODE_TMPDIR", "npm_config_cache"]) {
        assert.ok(env[name].startsWith(path.join(CACHE, "private")), name);
        assert.ok(!fs.existsSync(env[name]), `${name} is still there`);
    }
    assert.ok(!env.PATH.includes(home));
});

test("both agents are told where temporary files go, and that is so", { skip }, async () => {
    const code = `return { told, there: shell("echo x > $TMPDIR/s.log && cat $TMPDIR/s.log"), tmp: shell("echo x > /tmp/s.log").status };`;
    for (const agent of [claude, codex]) {
        const { answer } = await act(agent, code);
        assert.equal(answer.told, `${code}\n\nTemporary files go in $TMPDIR; /tmp is not writable.`);
        assert.deepEqual(answer.there, { status: 0, output: "x\n" });
        assert.notEqual(answer.tmp, 0);
        const unconfined = await act(agent, "return told;", { sandbox: undefined });
        assert.equal(unconfined.answer, "return told;");
    }
});

const noZsh = spawnSync("zsh", ["-c", "true"]).status === 0 ? false : "zsh is not installed";
test("a here-document works in zsh, which does not follow TMPDIR for it", { skip: skip || noZsh }, async () => {
    const { answer } = await act(claude, `return shell("zsh -fc 'cat <<X\\nhello\\nX'");`);
    assert.deepEqual(answer, { status: 0, output: "hello\n" });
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
