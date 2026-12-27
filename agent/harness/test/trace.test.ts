// Reading what an agent did: node --test 'agent/harness/test/*.test.ts'

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { toolTable } from "../tool-table.ts";
import { commandNames, readClaudeStream, redact, secretValues } from "../trace.ts";

const workspace =
    "/home/dev/benchmark/agent/.cache/runs/20261222T101500Z-v5-preview-local-claude-build-admin-delete-1";
const stream = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "claude-stream.jsonl"), "utf-8");

const bash = (command: string): string => {
    const event = {
        type: "assistant",
        message: { id: "m", content: [{ type: "tool_use", id: "t", name: "Bash", input: { command } }] },
    };
    return readClaudeStream(JSON.stringify(event), { workspace }).trace.calls[0].input;
};

test("a stream gives the run's totals and its tool calls in order", () => {
    const { result, trace } = readClaudeStream(stream, { workspace });
    assert.equal(result?.num_turns, 9);
    assert.equal(result?.total_cost_usd, 0.0712);
    const ok = (request: number, tool: string, input: string, resultChars: number, answer?: string) => ({
        request, tool, input, resultChars, error: answer !== undefined, ...(answer === undefined ? {} : { answer }),
    });
    assert.deepEqual(trace.calls, [
        ok(1, "Read", "AGENTS.md", 29),
        ok(1, "Bash", "ls src && cat package.json", 14),
        ok(2, "Grep", "defineGuard in src", 16),
        ok(3, "Write", "src/admin.guard.ts", 30 + workspace.length + "/src/admin.guard.ts".length),
        ok(4, "Edit", "src/users/users.controller.ts", 69, "<tool_use_error>String to replace not found in file.</tool_use_error>"),
        ok(5, "Bash", "cd . && npm run check 2>&1 | tail -20", 48, "Exit code 1\nsrc/users/users.controller.ts: error"),
        ok(
            6,
            "Bash",
            "ADMIN_TOKEN=… PORT=… npx tsx src/main.ts &\nsleep 2\n" +
                "curl -s -X DELETE -H 'x-admin-token: …' http://localhost:3111/users/1\n" +
                "cat > /tmp/try.mjs <<'JS' …\nnode /tmp/try.mjs",
            16,
        ),
    ]);
});

test("tokens are per request, with the output count from the end of the answer", () => {
    const { result, trace } = readClaudeStream(stream, { workspace });
    assert.equal(trace.requests.length, 7);
    assert.deepEqual(trace.requests[0], { input: 3, output: 160, cacheRead: 11000, cacheWrite: 5200 });
    const sum = (key: "input" | "output" | "cacheRead" | "cacheWrite") =>
        trace.requests.reduce((total, tokens) => total + tokens[key], 0);
    assert.deepEqual(
        [sum("input"), sum("output"), sum("cacheRead"), sum("cacheWrite")],
        [27, 1795, 116000, 7400],
    );
    assert.equal(sum("output"), result?.usage?.output_tokens);
});

test("no file contents and no values reach the trace", () => {
    const recorded = JSON.stringify(readClaudeStream(stream, { workspace }).trace);
    assert.doesNotMatch(recorded, /FILE.CONTENT|made-up-value|\/home\/dev/);
});

/** The recorded call of a tool that returned this. */
const returned = (content: unknown, isError: boolean, secrets: string[] = []) => {
    const events = [
        { type: "assistant", message: { id: "m", content: [{ type: "tool_use", id: "t", name: "Bash", input: { command: "x" } }] } },
        { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t", content, is_error: isError }] } },
    ];
    return readClaudeStream(events.map((event) => JSON.stringify(event)).join("\n"), { workspace, secrets }).trace.calls[0];
};

test("a call that failed keeps the beginning of its answer, and one that did not keeps none", () => {
    const refused = "Exit code 1\n(eval):1: permission denied: /tmp/s.log";
    assert.deepEqual(returned(refused, true), {
        request: 1, tool: "Bash", input: "x", resultChars: refused.length, error: true, answer: refused,
    });
    assert.ok(!("answer" in returned(refused, false)));
    assert.equal(returned([{ type: "text", text: "a" }, { type: "image" }, { type: "text", text: "b" }], true).answer, "a\nb");
    assert.equal(returned(undefined, true).answer, "");

    const long = returned("x".repeat(30_000), true);
    assert.equal(long.resultChars, 30_000);
    assert.equal(long.answer, `${"x".repeat(199)}…`);
});

test("secrets and the workspace are taken out of a failed call's answer, also where it is cut", () => {
    assert.equal(
        returned(`Exit code 1\nADMIN_TOKEN=hunter22\nplainvalue in ${workspace}/src/a.ts`, true, ["plainvalue"]).answer,
        "Exit code 1\nADMIN_TOKEN=…\n… in src/a.ts",
    );
    for (const secret of ["sk-ant-hunter22hunter22", "plainvalue-hunter22"]) {
        const { answer } = returned(`${"x ".repeat(95)}${secret} and more text than there is room for`, true, ["plainvalue-hunter22"]);
        assert.ok(answer!.length <= 200);
        assert.doesNotMatch(answer!, /sk-|plain|hunter/);
    }
});

test("a run that was stopped keeps what it did until then", () => {
    const cut = stream.slice(0, stream.indexOf('"toolu_06"') + 40);
    const { result, trace } = readClaudeStream(cut, { workspace });
    assert.equal(result, undefined);
    assert.equal(trace.calls.length, 5);
    assert.deepEqual(readClaudeStream("Not logged in\n", { workspace }), {
        result: undefined,
        trace: { requests: [], calls: [] },
    });
});

test("a subagent's calls are marked and are not requests of the main agent", () => {
    const inner = {
        type: "assistant",
        parent_tool_use_id: "toolu_01",
        message: { id: "sub", usage: {}, content: [{ type: "tool_use", id: "s", name: "Read", input: { file_path: "a" } }] },
    };
    const { trace } = readClaudeStream(`${stream}\n${JSON.stringify(inner)}`, { workspace });
    assert.equal(trace.requests.length, 7);
    assert.equal(trace.calls.at(-1)?.subagent, true);
});

test("secrets are removed from commands", () => {
    for (const command of [
        "API_KEY=hunter22 npm start",
        'export API_KEY="hunter22 hunter22" && npm start',
        "env FOO='hunter22 b' node x",
        "echo API_KEY=hunter22 >> .env",
        'curl -H "Authorization: Bearer hunter22" localhost',
        'curl -H "Authorization: hunter22" localhost',
        "curl -H 'x-api-key: hunter22' localhost",
        "curl -H 'x-api-key:hunter22' localhost",
        `curl -d '{"password":"hunter22"}' localhost`,
        `curl -d "{\\"token\\": \\"hunter22\\"}" localhost`,
        "curl localhost?token=hunter22",
        "curl -u admin:hunter22 localhost",
        "curl https://admin:hunter22@example.invalid/",
        "login --token hunter22",
        "echo sk-ant-hunter22",
        "cat > .env <<EOF\nhunter22\nEOF\nls",
        "cat > .env <<EOF\nhunter22",
        `node -e "fetch(u, { headers: { 'x-admin-token': 'hunter22' } })"`,
    ]) {
        assert.doesNotMatch(bash(command), /hunter22/, command);
    }
    assert.equal(redact("echo plainvalue", ["plainvalue"]), "echo …");
    assert.deepEqual(secretValues({ MY_TOKEN: "long-enough", PATH: "/usr/bin:/bin", KEY_TOKEN: "x" }), ["long-enough"]);
});

test("ordinary commands are kept as they are, and long ones are cut", () => {
    for (const command of [
        "npm run check",
        "grep -rn 'inject' src | head -5",
        "git diff --stat",
        'curl -s -H "x-api-key: $API_KEY" localhost:3000/users',
        "cat src/token.guard.ts src/auth/index.ts",
    ]) {
        assert.equal(bash(command), command);
    }
    assert.equal(bash("x".repeat(5000)).length, 200);
});

test("commands are named without what differs between runs", () => {
    const names = (command: string) => commandNames(bash(command));
    assert.deepEqual(names("cd app && npm run check 2>&1 | tail -5"), ["npm run check"]);
    assert.deepEqual(names("npx tsc --noEmit -p tsconfig.json; echo $?"), ["npx tsc", "echo"]);
    assert.deepEqual(names("npx expressots check"), ["npx expressots check"]);
    assert.deepEqual(names("PORT=3000 timeout 5 npm run dev > /tmp/log 2>&1 &\nsleep 1\ncurl -s 'localhost/a;b'"), [
        "npm run dev", "sleep", "curl",
    ]);
    assert.deepEqual(names(`node -e "a(); b()" && ./node_modules/.bin/jest`), ["node", "jest"]);
    assert.deepEqual(names("for i in 1 2; do curl localhost; done"), ["curl"]);
    assert.deepEqual(names("cat > a.ts <<'EOF'\nimport x; y && z\nEOF\nls"), ["cat", "ls"]);
    // A long command is recorded cut, and the cut may leave a piece of its own.
    assert.deepEqual(commandNames("npm test; ls dist\n…"), ["npm test", "ls"]);
});

test("the report shows median tool calls and the most common commands", () => {
    const { trace } = readClaudeStream(stream, { workspace });
    const run = (label: string, calls = trace.calls) => ({
        task: "build-admin-delete",
        framework: { label },
        trace: { ...trace, calls },
    });
    const table = toolTable([
        run("v5"), run("v5"), run("v5", trace.calls.slice(0, 1)),
        run("express", trace.calls.slice(0, 1)),
        { task: "build-admin-delete", framework: { label: "old" } },
    ]);
    assert.deepEqual(table.slice(2, -1), [
        "| Task | Framework | Runs | Requests | Read | Edit | Write | Bash | Grep | Glob | Failed | Most common Bash commands |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| build-admin-delete | express | 1 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | - |",
        "| build-admin-delete | v5 | 3 | 7 | 1 | 1 | 1 | 3 | 1 | 0 | 2 | `cat` ×4, `curl` ×2, `ls` ×2 |",
    ]);
    assert.deepEqual(toolTable([{ task: "t", framework: { label: "old" } }]), []);
});
