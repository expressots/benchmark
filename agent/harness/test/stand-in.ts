// A home folder with a stand-in for the agent programs in it, for tests of
// the confinement. Import this before anything that imports `agents.ts`,
// which reads the home folder once.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Agent, AgentOutcome, AgentRequest } from "../agents.ts";
import type { Task } from "../tasks.ts";

export const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "confinement-")));
export const home = path.join(root, "home");
export const claudeSignIn = path.join(home, ".claude", ".credentials.json");
export const codexSignIn = path.join(home, ".codex", "auth.json");

export const OLD_TOKEN = "old-token-0123456789abcdef";
export const NEW_TOKEN = "new-token-0123456789abcdef";
export const claudeText = (token: string): string => JSON.stringify({ claudeAiOauth: { accessToken: token, expiresAt: 1 } });
export const codexText = (token: string): string => JSON.stringify({ tokens: { refresh_token: token } });

export function write(file: string, text: string, mode = 0o600): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, { mode });
}

// As the installer of Claude Code does it: a link in ~/.local/bin to a file below ~/.local/share.
const program = path.join(home, ".local", "share", "claude", "versions", "0.0.0");
write(program, fs.readFileSync(path.join(import.meta.dirname, "fixtures", "stand-in"), "utf-8"), 0o755);
fs.chmodSync(program, 0o755);
fs.mkdirSync(path.join(home, ".local", "bin"));
for (const name of ["claude", "codex"]) fs.symlinkSync(program, path.join(home, ".local", "bin", name));

write(path.join(home, "private-note"), "private");
write(claudeSignIn, claudeText(OLD_TOKEN));
write(codexSignIn, codexText(OLD_TOKEN));
write(
    path.join(home, ".claude.json"),
    JSON.stringify({ hasCompletedOnboarding: true, mcpServers: { a: { env: { A: "server-token" } } }, projects: { "/x": {} } }),
);

process.env.HOME = home;
process.env.PATH = `${path.join(home, ".local", "bin")}:${process.env.PATH}`;
process.env.OTHER_TOOLS_TOKEN = "token-of-another-tool";

process.on("exit", () => fs.rmSync(root, { recursive: true, force: true }));

export function newWorkspace(name: string): string {
    const dir = path.join(root, "runs", name);
    write(path.join(dir, "file.txt"), "mine");
    return dir;
}

/** Let the stand-in run some JavaScript, and return its answer. */
export async function act(
    agent: Agent,
    code: string,
    change: Partial<AgentRequest> = {},
): Promise<{ outcome: AgentOutcome; answer: any }> {
    const outcome = await agent.run({
        workspace: change.workspace ?? newWorkspace("this"),
        task: { prompt: code } as Task,
        timeoutMs: 60_000,
        sandbox: "landlock",
        readable: [],
        hidden: [],
        solutionDir: "",
        ...change,
    });
    let answer: unknown;
    for (const line of outcome.raw.split("\n")) {
        try {
            const event = JSON.parse(line);
            const text = event.result ?? event.item?.text;
            if (text !== undefined) answer = JSON.parse(text);
        } catch {
            // not an event
        }
    }
    return { outcome, answer };
}
