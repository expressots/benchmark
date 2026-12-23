// The route shown in the T1 guidance is what an agent copies: put into the
// starting project, it compiles, passes `check` and answers. It needs the
// installed baseline, which any run of it leaves in agent/.cache:
//
//   node agent/harness/run.ts --framework v5-preview-4.6.0 --agent reference --task build-orders --dry-run

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { CACHE, ROOT, must, overlay, sh } from "../lib.ts";

const INSTALL = path.join(CACHE, "frameworks", "v5-preview-4.6.0");
const GUIDANCE = path.join(ROOT, "frameworks", "AGENTS.v5-preview.t1-example.md");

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

const skip = fs.existsSync(path.join(INSTALL, "installed.json")) ? false : "v5-preview-4.6.0 is not installed";

test("the example of the T1 guidance compiles and answers in the starting project", { skip }, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-example-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    overlay(path.join(ROOT, "base-v5-preview"), dir);
    fs.symlinkSync(path.join(INSTALL, "node_modules"), path.join(dir, "node_modules"));

    const code = /```ts\n([^]*?)```/.exec(fs.readFileSync(GUIDANCE, "utf-8"))![1];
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
    assert.ok(wired.includes("[UserModule, NewsletterModule]"));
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

    const letter = { subject: "4.6.0" };
    const requests = [
        ["POST", "/api/users", "", { name: "Grace", email: "grace@example.com" }],
        ["POST", "/api/newsletters/releases", "editor", letter],
        ["POST", "/api/newsletters/releases", "editor", { subject: "x".repeat(121) }],
        ["POST", "/api/newsletters/releases", "", letter],
        ["POST", "/api/newsletters/releases", "reader", letter],
        ["POST", "/api/newsletters/unknown", "editor", letter],
        ["GET", "/api/users", ""],
    ];
    const { stdout } = must("node", ["-e", ASK, JSON.stringify(requests)], { cwd: dir });
    const answers = JSON.parse(/^ANSWERS(.*)$/m.exec(stdout)![1]) as Array<[number, unknown]>;
    assert.deepEqual(answers.map(([status]) => status), [201, 200, 400, 401, 403, 404, 200]);
    assert.deepEqual(answers[1][1], { to: ["grace@example.com"], from: "Ada", subject: "4.6.0" });
});
