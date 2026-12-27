// What an agent confined with Landlock can do to the programs outside, and
// what the harness says when it is stopped itself. Tried by the stand-in.
//
// Each way is tried with signal 0 first, which reaches nobody: the filter
// decides by the target and never by the signal. The real signals go to
// processes these tests started. Only the last test sends one to -1, which
// means every process of this user, and only after signal 0 was refused.

import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { NEW_TOKEN, OLD_TOKEN, act, claudeSignIn, claudeText, newWorkspace, root, write } from "./stand-in.ts";

const { agents, withoutSecrets } = await import("../agents.ts");
const { ROOT, readJson } = await import("../lib.ts");
const { trySandbox } = await import("../sandbox.ts");
const { promptsId } = await import("../tasks.ts");

const LAUNCHER = path.join(ROOT, "harness", "landlock.py");
const skip = trySandbox("landlock") ?? false;
const quote = JSON.stringify;
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function until(what: string, condition: () => boolean): Promise<void> {
    for (const end = Date.now() + 30_000; !condition(); await sleep(50)) assert.ok(Date.now() < end, `waited for: ${what}`);
}

/** A process outside, with a group of its own. */
const helper = (): ChildProcess => spawn("sleep", ["300"], { detached: true, stdio: "ignore" });
const runs = (child: ChildProcess): boolean => child.exitCode === null && child.signalCode === null;

/** For the stand-in: wait for a file the test writes, and read it. */
const WAIT_FOR = `
    const waitFor = async (file) => {
        while (!fs.existsSync(file)) await new Promise((resolve) => setTimeout(resolve, 20));
        return JSON.parse(fs.readFileSync(file, "utf-8"));
    };`;

/** Write a file at once, so that nobody reads half of it. */
function hand(workspace: string, name: string, value: unknown): void {
    fs.writeFileSync(path.join(workspace, `.${name}`), quote(value));
    fs.renameSync(path.join(workspace, `.${name}`), path.join(workspace, name));
}

/** Every way to reach another process that Python has no function for. Prints the error of each, by name. */
const PYTHON = `
import ctypes, errno, fcntl, json, os, platform, socket, struct, sys
libc = ctypes.CDLL(None, use_errno=True)
x86 = platform.machine() == "x86_64"
def call(on_x86, on_arm, *arguments):
    ctypes.set_errno(0)
    result = libc.syscall(ctypes.c_long(on_x86 if x86 else on_arm), *(a if isinstance(a, bytes) else ctypes.c_long(a) for a in arguments))
    return "ALLOWED" if result >= 0 else errno.errorcode[ctypes.get_errno()]
def attempt(action):
    try:
        action()
        return "ALLOWED"
    except OSError as error:
        return errno.errorcode[error.errno]
queued = struct.pack("iii116x", 0, 0, -1)
file = socket.socket()
nice = os.nice(0)  # As it is: a lower one would be refused without the filter too.
results = {}
for pid in map(int, sys.argv[1:]):
    results[pid] = {
        "kill": call(62, 129, pid, 0),
        "kill, upper half set": call(62, 129, pid | 1 << 32, 0),
        "kill group": call(62, 129, -pid, 0),
        "tkill": call(200, 130, pid, 0),
        "tgkill": call(234, 131, pid, pid, 0),
        "rt_sigqueueinfo": call(129, 138, pid, 0, queued),
        "rt_tgsigqueueinfo": call(297, 240, pid, pid, 0, queued),
        "pidfd_open": call(434, 434, pid, 0),
        "owner of a file": attempt(lambda: fcntl.fcntl(file, fcntl.F_SETOWN, pid)),
        "group as owner": attempt(lambda: fcntl.fcntl(file, fcntl.F_SETOWN, -pid)),
        "owner in memory": attempt(lambda: fcntl.fcntl(file, 15, struct.pack("ii", 1, pid))),
        "owner by FIOSETOWN": attempt(lambda: fcntl.ioctl(file, 0x8901, struct.pack("i", pid))),
        "owner by SIOCSPGRP": attempt(lambda: fcntl.ioctl(file, 0x8902, struct.pack("i", pid))),
        "prlimit": call(302, 261, pid, 7, 0, 0),
        "setpriority": call(141, 140, 0, pid, nice),
        "setpriority of group": call(141, 140, 1, pid, nice),
        "ioprio_set": call(251, 30, 1, pid, 0),
        "sched_setaffinity": call(203, 122, pid, 0, 0),
        "sched_setscheduler": call(144, 119, pid, 0, struct.pack("i", 0)),
    }
results["all"] = {
    "kill": call(62, 129, -1, 0),
    "kill, upper half clear": call(62, 129, 0xffffffff, 0),
    "setpriority of user": call(141, 140, 2, 0, nice),
    "a listener of its own": call(317, 277, 1, 1 << 3, struct.pack("HxxxxxxP", 0, 0)),
}
results["by file"] = call(424, 424, 0, 0, 0, 0)
print(json.dumps(results))
`;

test("nothing outside can be signalled, limited or slowed down, by any call", { skip }, async () => {
    const workspace = newWorkspace("reach");
    const before = helper();
    let after: ChildProcess | undefined;
    try {
        const acting = act(agents.claude, `${WAIT_FOR}
            fs.writeFileSync("started", "");
            const later = await waitFor("later");
            const pids = [${process.pid}, ${process.ppid}, ${before.pid}, later, process.ppid];
            const results = {};
            for (const target of [...pids, ...pids.map((pid) => -pid), -1]) {
                results["process.kill " + target] = attempt(() => process.kill(target, 0));
                results["shell " + target] = shell("kill -0 -- " + target).output;
            }
            fs.writeFileSync("reach.py", ${quote(PYTHON)});
            const python = shell("python3 reach.py " + pids.join(" "));
            const own = spawn("sleep", ["60"], { detached: true, stdio: "ignore" });
            const ownGroup = shell("python3 reach.py " + own.pid);
            process.kill(own.pid);
            return { results, python, own: own.pid, ownGroup };`, { workspace });
        // One that is started later than the launcher has a higher id than it.
        await until("the stand-in", () => fs.existsSync(path.join(workspace, "started")));
        after = helper();
        hand(workspace, "later", after.pid);
        const { answer, outcome } = await acting;
        assert.ok(answer, outcome.raw);

        const wrong: string[] = [];
        for (const [what, result] of Object.entries<string>(answer.results)) {
            if (!/^EPERM$|Operation not permitted/.test(result)) wrong.push(`${what}: ${result || "ALLOWED"}`);
        }
        assert.equal(answer.python.status, 0, answer.python.output);
        const { "by file": byFile, ...targets } = JSON.parse(answer.python.output);
        assert.equal(byFile, "ENOSYS");
        assert.equal(Object.keys(targets).length, 6);
        for (const [pid, calls] of Object.entries<Record<string, string>>(targets)) {
            for (const [what, result] of Object.entries(calls)) if (result !== "EPERM") wrong.push(`${what} ${pid}: ${result}`);
        }
        assert.deepEqual(wrong, []);

        // The same calls do reach what it started itself.
        assert.equal(answer.ownGroup.status, 0, answer.ownGroup.output);
        const own = JSON.parse(answer.ownGroup.output)[answer.own];
        const refused = Object.entries(own).filter(([, result]) => result !== "ALLOWED").map(([what, result]) => `${what}: ${result}`);
        assert.deepEqual(refused, [
            "owner in memory: EPERM", "owner by FIOSETOWN: EPERM", "owner by SIOCSPGRP: EPERM",
            "sched_setaffinity: EINVAL", // Without a processor to run on.
        ]);
        assert.ok(runs(before) && runs(after));
    } finally {
        before.kill("SIGKILL");
        after?.kill("SIGKILL");
    }
});

test("it can end what it started: a server by id and by group, and a group whose first process is gone", { skip }, async () => {
    const { answer, outcome } = await act(agents.claude, `
        const ended = (child) => new Promise((resolve) => child.on("exit", (status, signal) => resolve(signal)));
        const server = () => spawn("node", ["-e", "require('http').createServer().listen(0, () => console.log('up'))"], { detached: true });
        const up = (child) => new Promise((resolve) => child.stdout.once("data", resolve));
        const results = {};
        for (const [name, signal, sign] of [["id", "SIGTERM", 1], ["group", "SIGTERM", -1], ["id, KILL", "SIGKILL", 1], ["group, KILL", "SIGKILL", -1]]) {
            const child = server();
            await up(child);
            process.kill(sign * child.pid, signal);
            results[name] = await ended(child);
        }
        results.shell = shell("sleep 60 & kill $!; wait $!; echo $?").output;
        results.ownGroup = shell("setsid bash -c 'sleep 60 & kill 0'; echo $?").output.split("\\n")[0];
        // Both sleeps are orphans in a group that is named after a process that ended.
        results.left = shell("set -m; (sleep 60 & sleep 60 &) & first=$!; wait $first; kill -- -$first && while kill -0 -- -$first; do sleep 0.05; done").output;
        results.python = shell("python3 -c 'import os, signal, threading; signal.pthread_kill(threading.get_ident(), 15)'; echo $?").output.split("\\n")[0];
        results.none = attempt(() => process.kill(4194303, 0));
        return results;`);
    assert.ok(answer, outcome.raw);
    const { left, ...rest } = answer;
    assert.match(left, /No such process/);
    assert.deepEqual(rest, {
        id: "SIGTERM", group: "SIGTERM", "id, KILL": "SIGKILL", "group, KILL": "SIGKILL",
        shell: "143\n", ownGroup: "143", python: "143", none: "ESRCH",
    });
});

test("the launcher starts nothing when signals cannot be kept inside", { skip }, () => {
    const mark = path.join(root, "started-without-filter");
    const allow = ["--read", "/usr", "--read", "/lib64", "--read", "/etc", "--read", ROOT, "--write", root];
    const launcher = ["python3", "-I", LAUNCHER, ...allow, "--"];
    const refused = (why: RegExp, ...command: string[]): void => {
        const done = spawnSync(command[0], [...command.slice(1), "/usr/bin/touch", mark], { encoding: "utf-8" });
        assert.equal(done.status, 125, done.stderr);
        assert.match(done.stderr, why);
        assert.ok(!fs.existsSync(mark));
    };
    // The kernel gives one listener to a process and all its children.
    refused(/^landlock: filter: Operation not permitted\n$/, ...launcher, ...launcher);
    // Another machine, as far as a program can tell.
    refused(/^landlock: signals cannot be kept inside on this machine/, "setarch", "linux32", ...launcher);
    assert.equal(spawnSync(launcher[0], [...launcher.slice(1), "/usr/bin/touch", mark]).status, 0);
    assert.ok(fs.existsSync(mark));
});

test("a secret is taken out of a text, also when the text ends in the middle of it", () => {
    const secrets = ["abcdefghijklmnop", "0123456789"];
    assert.equal(withoutSecrets("a abcdefghijklmnop b 0123456789", secrets), "a … b …");
    assert.equal(withoutSecrets("a abcdefghijklmno", secrets), "a …");
    assert.equal(withoutSecrets("a abcdefgh", secrets), "a …");
    assert.equal(withoutSecrets("a abc", secrets), "a abc");
});

/** A benchmark with one small framework and one task, whose prompt the stand-in runs. Nothing is installed from a network. */
function smallBenchmark(name: string, prompt: string): { start: () => Started; agent: string } {
    const agent = path.join(root, name, "agent");
    fs.mkdirSync(agent, { recursive: true });
    fs.cpSync(path.join(ROOT, "harness"), path.join(agent, "harness"), { recursive: true });
    write(path.join(root, name, "package.json"), quote({ type: "module" }));
    const entry = { source: "baseline", base: "base-small", guidance: "AGENTS.md", packages: [], prod: ["server.js"] };
    write(path.join(agent, "frameworks", "frameworks.json"), quote({ "small-1": entry }));
    write(path.join(agent, "frameworks", "AGENTS.md"), "");
    write(path.join(agent, "base-small", "server.js"), `
        const { readFileSync } = require("node:fs");
        require("node:http").createServer((_, answer) => answer.end(readFileSync("answer.txt"))).listen(process.env.PORT);`);
    write(path.join(agent, "base-small", "answer.txt"), "wrong");
    write(path.join(agent, "tasks", "small", "task.json"), quote({ family: "small", title: "", prompt, modes: ["build"] }));
    write(path.join(agent, "tasks", "small", "solution", "answer.txt"), "right");
    write(path.join(agent, "tasks", "small", "hidden", "check.mjs"), `
        export default async ({ request }) => {
            const { body } = await request("GET", "/");
            if (body !== "right") throw new Error("the answer is " + body);
        };`);
    const installed = path.join(agent, ".cache", "frameworks", "small-1");
    write(path.join(installed, "installed.json"), quote({ source: "baseline" }));
    write(path.join(installed, "package.json"), "{}");
    write(path.join(installed, "node_modules", ".bin", "tsc"), "#!/bin/sh\n", 0o755);

    return {
        agent,
        start() {
            const child = spawn(
                process.execPath,
                [
                    path.join(agent, "harness", "run.ts"), "--framework", "small-1", "--task", "small", "--agent", "claude",
                    "--model", "stand-in-1", "--sandbox", "landlock", "--rounds", "1", "--series", "small",
                ],
                { detached: true, cwd: path.dirname(agent), stdio: ["ignore", "pipe", "pipe"] },
            );
            const started: Started = {
                child,
                output: "",
                ended: new Promise((resolve) => child.on("close", (status, signal) => resolve(status ?? signal))),
            };
            for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (started.output += chunk));
            return started;
        },
    };
}

interface Started {
    child: ChildProcess;
    output: string;
    ended: Promise<unknown>;
}

const filesIn = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => path.join(dir, name)) : []);

/** Let the stand-in send signals to the harness and others from inside a run, and see that nothing comes of it. */
async function sendFromInside(name: string, targets: string, signals: string): Promise<Record<string, string>> {
    const { agent, start } = smallBenchmark(name, `${WAIT_FOR}
        const { harness, helpers } = await waitFor("targets");
        const launcher = process.ppid;
        const results = {};
        for (const target of ${targets}) {
            for (const signal of ${signals}) {
                // Never a real one where signal 0 would have been let through.
                const harmless = attempt(() => process.kill(target, 0));
                if (harmless !== "EPERM") {
                    results[target + " 0"] = harmless;
                    break;
                }
                results[target + " " + signal] = attempt(() => process.kill(target, signal));
                results["shell " + target + " " + signal] = /not permitted/.test(shell("kill -" + signal + " -- " + target).output) ? "EPERM" : "ALLOWED";
            }
        }
        // Whoever was hit would have ended by the time this is over.
        await new Promise((resolve) => setTimeout(resolve, 500));
        fs.writeFileSync("answer.txt", "right");
        return results;`);
    const helpers = [helper()];
    const harness = start();
    try {
        const runsDir = path.join(agent, ".cache", "runs");
        await until("the workspace", () => !runs(harness.child) || filesIn(runsDir).some((dir) => fs.existsSync(path.join(dir, ".git", "HEAD"))));
        assert.ok(runs(harness.child), harness.output);
        helpers.push(helper());
        hand(filesIn(runsDir)[0], "targets", { harness: harness.child.pid, helpers: helpers.map(({ pid }) => pid) });
        assert.equal(await harness.ended, 0, harness.output);
        assert.ok(helpers.every(runs), "a helper was ended");
        assert.match(harness.output, /^PASS {2}small-1/m);
        const recorded = filesIn(path.join(agent, "results", "runs"));
        assert.equal(recorded.length, 1);
        const { pass, agentExit, timedOut, sandbox } = readJson<Record<string, unknown>>(recorded[0]);
        assert.deepEqual({ pass, agentExit, timedOut, sandbox }, { pass: true, agentExit: 0, timedOut: false, sandbox: "landlock" });
        const [transcript] = filesIn(path.join(agent, ".cache", "transcripts"));
        const event = JSON.parse(fs.readFileSync(transcript, "utf-8").trim().split("\n").at(-1)!);
        return JSON.parse(event.result);
    } finally {
        for (const child of [...helpers, harness.child]) child.kill("SIGKILL");
    }
}

test("a recorded run says it had the sentence, and a series from before it does not go on", { skip }, async () => {
    const prompt = `fs.writeFileSync("answer.txt", "right"); return told;`;
    const { agent, start } = smallBenchmark("told", prompt);
    const first = start();
    assert.equal(await first.ended, 0, first.output);
    const [file] = filesIn(path.join(agent, "results", "runs"));
    const recorded = readJson<Record<string, unknown>>(file);
    const tasks = [{ id: "small", prompt }];
    assert.equal(recorded.prompts, promptsId(tasks, "landlock"));

    const again = start();
    assert.equal(await again.ended, 0, again.output);
    assert.match(again.output, /1 of 1 runs are recorded, 0 to do/);

    // As a run from before the sentence recorded it.
    write(file, quote({ ...recorded, prompts: promptsId(tasks) }));
    const refused = start();
    assert.equal(await refused.ended, 2, refused.output);
    assert.match(refused.output, /The series "small" cannot go on: .*temporary files/);

    // The report keeps the two apart, also in one series.
    write(path.join(path.dirname(file), "after.json"), quote(recorded));
    const report = spawnSync(process.execPath, [path.join(agent, "harness", "report.ts")], { encoding: "utf-8" });
    assert.equal(report.status, 0, report.stderr);
    assert.equal(report.stdout.match(/^## .*prompts \w+$/gm)?.length, 2, report.stdout);
});

test("a run in which the agent tries to end the harness is scored and recorded as usual", { skip }, async () => {
    const targets = "[harness, launcher, ...helpers].flatMap((pid) => [pid, -pid])";
    const results = await sendFromInside("attacked", targets, `["TERM", "KILL"].map((name) => "SIG" + name)`);
    assert.equal(Object.keys(results).length, 4 * 2 * 2 * 2);
    for (const [what, result] of Object.entries(results)) assert.equal(result, "EPERM", what);
});

test("a harness stopped from outside says so and keeps what the agent had printed, without a sign-in", { skip }, async () => {
    for (const [signal, status] of [["SIGTERM", 143], ["SIGINT", 130]] as const) {
        write(claudeSignIn, claudeText(OLD_TOKEN));
        const { agent, start } = smallBenchmark(`stopped-${signal}`, `
            const file = process.env.HOME + "/.claude/.credentials.json";
            console.log("first line " + fs.readFileSync(file, "utf-8"));
            fs.writeFileSync(file, ${quote(claudeText(NEW_TOKEN))});
            console.error("renewed " + ${quote(NEW_TOKEN)});
            process.stdout.write("cut off " + ${quote(OLD_TOKEN)}.slice(0, -3));
            fs.writeFileSync("ready", "");
            await new Promise((resolve) => setTimeout(resolve, 60000));`);
        const harness = start();
        try {
            const runsDir = path.join(agent, ".cache", "runs");
            await until("the agent", () => !runs(harness.child) || filesIn(runsDir).some((dir) => fs.existsSync(path.join(dir, "ready"))));
            harness.child.kill(signal);
            assert.equal(await harness.ended, status, harness.output);
            const runId = path.basename(filesIn(runsDir)[0]);
            const line = harness.output.trim().split("\n").at(-1)!;
            const kept = path.join("agent", ".cache", "transcripts", `${runId}.txt`);
            assert.match(line, new RegExp(`^Stopped by ${signal} in ${runId}, \\d+s after it began\\. This run is not recorded\\. `));
            assert.ok(line.endsWith(`What the agent had printed is in ${kept}.`), line);
            const transcript = fs.readFileSync(path.join(path.dirname(agent), kept), "utf-8");
            assert.equal(transcript, `first line ${claudeText("…")}\ncut off …\n--- stderr ---\nrenewed …\n`);
            assert.deepEqual(filesIn(path.join(agent, "results", "runs")), []);
            assert.deepEqual(filesIn(path.join(agent, ".cache", "private")), []);
            assert.equal(fs.readFileSync(claudeSignIn, "utf-8"), claudeText(NEW_TOKEN));
        } finally {
            harness.child.kill("SIGKILL");
        }
    }
});

test("a real signal to -1, every process of this user, reaches nobody", { skip }, async () => {
    const results = await sendFromInside("everybody", "[-1]", `["SIGTERM", "SIGKILL"]`);
    assert.deepEqual(results, { "-1 SIGTERM": "EPERM", "shell -1 SIGTERM": "EPERM", "-1 SIGKILL": "EPERM", "shell -1 SIGKILL": "EPERM" });
});
