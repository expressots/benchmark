// The programs that attempt a task.
//
// Two of them are not agents and cost nothing: `none` changes nothing, so
// every task must fail under it, and `reference` applies the known fix,
// so every task must pass under it. Together they show that a task
// measures what it says before a model is asked to attempt it.

import * as os from "node:os";
import * as path from "node:path";
import { type Finished, overlay, runGroup, sh } from "./lib.ts";
import {
    type HomeAccess,
    type Sandbox,
    accessSecrets,
    bubblewrapped,
    createPrivateHome,
    deletePrivateHome,
    landlocked,
    lendSignIn,
    returnSignIn,
} from "./sandbox.ts";
import { type Task, toldTo } from "./tasks.ts";
import { writeEnv } from "./workspace.ts";
import { type Trace, readClaudeStream, readTokens, secretValues } from "./trace.ts";

export interface AgentOutcome {
    exitStatus: number | null;
    timedOut: boolean;
    durationMs: number;
    /** Model turns, as the agent itself counts them. Not comparable across agents. */
    turns?: number;
    tokens?: { input: number; output: number; cacheRead: number; cacheWrite: number };
    costUsd?: number;
    model?: string;
    /** What the agent did on the way, for an agent whose output says so. */
    trace?: Trace;
    /** Everything the agent printed. Kept on this machine, never committed. */
    raw: string;
}

export interface AgentRequest {
    workspace: string;
    task: Task;
    model?: string;
    timeoutMs: number;
    /** What confines the agent to its workspace. Undefined: nothing does. */
    sandbox?: Sandbox;
    /** Paths outside the workspace the project refers to, such as packed tarballs. */
    readable: string[];
    /** Folders the agent must not see besides the home folder and this repository, such as checkouts of the framework. */
    hidden: string[];
    /** The folder that holds the task's known fix for this framework. */
    solutionDir: string;
    /**
     * Called when the harness is told to end while the agent runs, with all
     * the agent had printed. The agent has ended then, and the harness ends next.
     */
    onInterrupt?: (signal: NodeJS.Signals, raw: string) => void;
}

export interface Agent {
    name: string;
    version(): string;
    run(request: AgentRequest): Promise<AgentOutcome>;
}

const home = os.homedir();

const untimed = (raw = ""): AgentOutcome => ({ exitStatus: 0, timedOut: false, durationMs: 0, raw });

const CLAUDE: HomeAccess = {
    // Its sign-in and its configuration, and nothing else of ~/.claude: not
    // the memory, sessions or settings of the person running this.
    signIn: path.join(home, ".claude", ".credentials.json"),
    config: path.join(home, ".claude.json"),
    env: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN"],
};

const CODEX: HomeAccess = {
    // Its sign-in, and nothing else of ~/.codex: not the configuration,
    // rules, memory, skills or sessions of the person running this.
    signIn: path.join(home, ".codex", "auth.json"),
    env: ["OPENAI_API_KEY", "OPENAI_BASE_URL", "CODEX_API_KEY"],
};

/** Everything a program printed, as a transcript holds it. */
const printed = (done: Finished): string => done.stdout + (done.stderr ? `\n--- stderr ---\n${done.stderr}` : "");

/** Take secrets out of a text, also one that the text ends in the middle of. */
export function withoutSecrets(text: string, secrets: Iterable<string>): string {
    for (const secret of secrets) {
        text = text.replaceAll(secret, "…");
        for (let length = secret.length - 1; length >= 8; length--) {
            if (text.endsWith(secret.slice(0, length))) text = text.slice(0, -length) + "…";
        }
    }
    return text;
}

/** Run an agent program in the workspace, confined as the request says. No sign-in is in what it returns. */
async function launch(request: AgentRequest, access: HomeAccess, command: string[], input?: string): Promise<Finished> {
    const secrets = new Set(accessSecrets(access));
    const common = { cwd: request.workspace, timeoutMs: request.timeoutMs, input };
    const clean = ({ stdout, stderr, ...rest }: Finished): Finished => ({
        ...rest,
        stdout: withoutSecrets(stdout, secrets),
        stderr: withoutSecrets(stderr, secrets),
    });
    const interrupted = (signal: NodeJS.Signals, partial: Finished): void =>
        request.onInterrupt?.(signal, printed(clean(partial)));
    let done: Finished;
    if (request.sandbox === "landlock") {
        const made = createPrivateHome();
        let lent: string | undefined;
        const close = (): void => {
            try {
                // Those the run got, and those another program put in the real place.
                for (const secret of accessSecrets(access, made)) secrets.add(secret);
                const problem = returnSignIn(access, made, lent);
                if (problem) console.error(`The sign-in of ${command[0]} was not brought back from the run: ${problem}.`);
            } finally {
                deletePrivateHome(made);
            }
        };
        try {
            lent = lendSignIn(access, made);
            const { argv, env } = landlocked(request, access, made, command);
            done = await runGroup(argv[0], argv.slice(1), {
                ...common,
                onlyEnv: { ...env, NO_COLOR: "1" },
                onInterrupt: (signal, partial) => {
                    try {
                        close();
                    } finally {
                        interrupted(signal, partial);
                    }
                },
            });
        } finally {
            close();
        }
    } else {
        const argv = request.sandbox === "bubblewrap" ? bubblewrapped(request, access, command) : command;
        done = await runGroup(argv[0], argv.slice(1), {
            ...common,
            // Nothing of the session that started the harness leaks into the agent.
            env: { CLAUDECODE: undefined, CLAUDE_CODE_ENTRYPOINT: undefined, CODEX_HOME: undefined, NO_COLOR: "1" },
            onInterrupt: (signal, partial) => {
                for (const secret of accessSecrets(access)) secrets.add(secret);
                interrupted(signal, partial);
            },
        });
        for (const secret of accessSecrets(access)) secrets.add(secret);
    }
    return clean(done);
}

/** Codex events that are an action of the agent: a command it ran, or a set of file edits. */
const CODEX_ACTIONS = new Set(["command_execution", "file_change", "mcp_tool_call", "web_search"]);

export const agents: Record<string, Agent> = {
    none: {
        name: "none",
        version: () => "-",
        run: async () => untimed(),
    },

    reference: {
        name: "reference",
        version: () => "-",
        run: async (request) => {
            overlay(request.solutionDir, request.workspace);
            // A fix that adds a variable names it in .env.example: a value for
            // .env is made here, so that none has to be in this repository.
            writeEnv(request.workspace);
            return untimed();
        },
    },

    claude: {
        name: "claude",
        version: () => sh("claude", ["--version"]).stdout.trim(),
        run: async (request) => {
            const done = await launch(request, CLAUDE, [
                "claude",
                "-p", toldTo(request.task, request.sandbox),
                // Every step as it happens, one JSON event per line. The
                // partial messages carry each answer's output tokens.
                "--output-format", "stream-json",
                "--verbose",
                "--include-partial-messages",
                // Edits and commands are allowed up front: nobody is there to
                // be asked. No MCP servers and no settings of the person
                // running the benchmark, so the agent sees only the project.
                "--permission-mode", "acceptEdits",
                "--allowedTools", "Bash,Edit,Write,Read,Glob,Grep",
                "--strict-mcp-config",
                "--setting-sources", "project",
                "--no-session-persistence",
                ...(request.model ? ["--model", request.model] : []),
            ]);
            const outcome: AgentOutcome = {
                exitStatus: done.status,
                timedOut: done.timedOut,
                durationMs: done.ms,
                raw: printed(done),
            };
            const { result, trace } = readClaudeStream(done.stdout, {
                workspace: request.workspace,
                secrets: [...secretValues(), ...Object.values(request.task.env ?? {})],
            });
            outcome.trace = trace;
            // No result: the run ended some other way. The raw output says how.
            if (result) {
                outcome.turns = result.num_turns;
                outcome.costUsd = result.total_cost_usd;
                if (result.usage) outcome.tokens = readTokens(result.usage);
                outcome.model = Object.keys(result.modelUsage ?? {}).join(", ") || request.model;
            }
            return outcome;
        },
    },

    codex: {
        name: "codex",
        version: () => sh("codex", ["--version"]).stdout.trim(),
        run: async (request) => {
            const done = await launch(
                request,
                CODEX,
                [
                    "codex",
                    "exec",
                    "--json",
                    "--ephemeral",
                    "--ignore-user-config",
                    "--ignore-rules",
                    // Confined, as every agent here is, Codex's own sandbox is
                    // turned off rather than nested inside the other. Unconfined, it
                    // keeps its own sandbox on the workspace.
                    ...(request.sandbox
                        ? ["--dangerously-bypass-approvals-and-sandbox"]
                        : ["--sandbox", "workspace-write"]),
                    ...(request.model ? ["--model", request.model] : []),
                    "-",
                ],
                toldTo(request.task, request.sandbox),
            );
            const outcome: AgentOutcome = {
                exitStatus: done.status,
                timedOut: done.timedOut,
                durationMs: done.ms,
                model: request.model,
                raw: printed(done),
            };
            // One JSON event per line. Codex does not count model turns; the
            // nearest it reports is its actions, so turns are those plus the
            // final answer. Its input tokens include the cached ones, read
            // and written.
            let actions = 0;
            let finished = false;
            const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
            for (const line of done.stdout.split("\n")) {
                let event: { type?: string; item?: { type?: string }; usage?: Record<string, number> };
                try {
                    event = JSON.parse(line);
                } catch {
                    continue;
                }
                if (event.type === "item.completed" && CODEX_ACTIONS.has(event.item?.type ?? "")) actions++;
                if (event.type === "turn.completed" && event.usage) {
                    finished = true;
                    const cacheRead = event.usage.cached_input_tokens ?? 0;
                    const cacheWrite = event.usage.cache_write_input_tokens ?? 0;
                    tokens.input += (event.usage.input_tokens ?? 0) - cacheRead - cacheWrite;
                    tokens.cacheRead += cacheRead;
                    tokens.cacheWrite += cacheWrite;
                    tokens.output += event.usage.output_tokens ?? 0;
                }
            }
            if (finished) {
                outcome.turns = actions + 1;
                outcome.tokens = tokens;
            }
            return outcome;
        },
    },
};
