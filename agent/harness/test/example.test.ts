// The route shown in a T1 guidance is what an agent copies: put into the
// starting project, it compiles, passes `check` and answers. Each needs its
// installed baseline, which any run of it leaves in agent/.cache:
//
//   node agent/harness/run.ts --framework v5-preview-4.6.0 --agent reference --task build-orders --dry-run

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { CACHE, ROOT, must, overlay, sh } from "../lib.ts";

interface Example {
    /** The entry whose install and starting project the example is for. */
    baseline: string;
    guidance: string;
    /** What the example adds to createApp's list. */
    module: string;
    /** Method, path, role and body, with the status each is answered with. */
    requests: Array<[number, string, string, string, unknown?]>;
    /** The body of the second answer, the example's own. */
    answer: unknown;
}

const user = { name: "Grace", email: "grace@example.com" };
const letter = { subject: "4.6.0" };
const notice = { text: "Hello" };
const EXAMPLES: Example[] = [
    {
        baseline: "v5-preview-4.6.0",
        guidance: "AGENTS.v5-preview.t1-example.md",
        module: "NewsletterModule",
        requests: [
            [201, "POST", "/api/users", "", user],
            [200, "POST", "/api/newsletters/releases", "editor", letter],
            [400, "POST", "/api/newsletters/releases", "editor", { subject: "x".repeat(121) }],
            [401, "POST", "/api/newsletters/releases", "", letter],
            [403, "POST", "/api/newsletters/releases", "reader", letter],
            [404, "POST", "/api/newsletters/unknown", "editor", letter],
            [200, "GET", "/api/users", ""],
        ],
        answer: { to: ["grace@example.com"], from: "Ada", subject: "4.6.0" },
    },
    {
        baseline: "v5-main",
        guidance: "AGENTS.v5-main.t1.md",
        module: "NoticeModule",
        requests: [
            [201, "POST", "/api/users", "", user],
            [200, "POST", "/api/notices/1", "admin", notice],
            [400, "POST", "/api/notices/1", "admin", { text: "Hello", more: true }],
            [401, "POST", "/api/notices/1", "", notice],
            [403, "POST", "/api/notices/1", "reader", notice],
            [404, "POST", "/api/notices/2", "admin", notice],
            [200, "GET", "/api/users", ""],
        ],
        answer: { to: "Grace", from: "Ada", text: "Hello" },
    },
];

/** Stands in for the authenticator that the guard needs and the starting project does not have. */
const AUTHENTICATOR = `
import { provideSingleton, type Authenticator, type Identity } from "@expressots/core/next";

@provideSingleton()
export class StandIn implements Authenticator<{ name: string }> {
    authenticate(request: Request): Identity<{ name: string }> | undefined {
        const role = request.headers.get("x-test-role");
        return role ? { details: { name: "Ada" }, roles: [role] } : undefined;
    }
}
`;

/** Sends requests to the built application and prints the answers. */
const ASK = `
const { app } = require("./dist/src/app.js");
const ask = async ([method, path, role, body]) => {
    const response = await app.handler(new Request("http://localhost" + path, {
        method,
        headers: { "content-type": "application/json", ...(role && { "x-test-role": role }) },
        body: body && JSON.stringify(body),
    }));
    return [response.status, await response.json()];
};
(async () => {
    const answers = [];
    for (const request of JSON.parse(process.argv[1])) answers.push(await ask(request));
    console.log("ANSWERS" + JSON.stringify(answers));
})();
`;

for (const example of EXAMPLES) {
    const install = path.join(CACHE, "frameworks", example.baseline);
    const skip = fs.existsSync(path.join(install, "installed.json")) ? false : `${example.baseline} is not installed`;

    test(`the example of ${example.guidance} compiles and answers in the starting project`, { skip }, (t) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-example-"));
        t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
        overlay(path.join(ROOT, "base-v5-preview"), dir);
        fs.symlinkSync(path.join(install, "node_modules"), path.join(dir, "node_modules"));

        const code = /```ts\n([^]*?)```/.exec(fs.readFileSync(path.join(ROOT, "frameworks", example.guidance), "utf-8"))![1];
        const [controller, module, wiring] = code.split(/^(?=\/\/ src\/)/m);
        const write = (file: string, content: string): void => {
            fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
            fs.writeFileSync(path.join(dir, file), content);
        };
        for (const file of [controller, module]) write(/^\/\/ (\S+)/.exec(file)![1], file);

        // The import and the first line of the call, as the comments give them;
        // the call's options are the starting project's.
        const [importLine, callLine] = wiring.trim().split("\n").slice(1).map((line) => line.replace(/^\/\/ /, ""));
        const app = fs.readFileSync(path.join(dir, "src/app.ts"), "utf-8");
        const wired = `${importLine}\n${app.replace(/^export const app = createApp\(\[UserModule\], \{/m, () => callLine)}`;
        assert.ok(wired.includes(`[UserModule, ${example.module}]`));
        write("src/app.ts", wired);

        const bin = (name: string): string => path.join(dir, "node_modules/.bin", name);
        const build = (): void => void must(bin("tsc"), ["-p", "tsconfig.build.json"], { cwd: dir });
        // It compiles as it is, and the framework names what the guard still needs.
        build();
        const refused = sh(bin("expressots"), ["check"], { cwd: dir });
        assert.notEqual(refused.status, 0);
        assert.match(refused.stdout + refused.stderr, /EXP1007/);

        write("src/stand-in.ts", AUTHENTICATOR);
        write(
            "src/app.ts",
            `import { StandIn } from "./stand-in";\n${wired.replace(`prefix: "/api"`, `prefix: "/api", authenticate: StandIn`)}`,
        );
        build();
        must(bin("expressots"), ["check"], { cwd: dir });

        const requests = example.requests.map(([, ...request]) => request);
        const { stdout } = must("node", ["-e", ASK, JSON.stringify(requests)], { cwd: dir });
        const answers = JSON.parse(/^ANSWERS(.*)$/m.exec(stdout)![1]) as Array<[number, unknown]>;
        assert.deepEqual(answers.map(([status]) => status), example.requests.map(([status]) => status));
        assert.deepEqual(answers[1][1], example.answer);
    });
}
