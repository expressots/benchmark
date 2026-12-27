// The programs that attempt a task.
//
// Two of them are not agents and cost nothing: `none` changes nothing, so
// every task must fail under it, and `reference` applies the known fix,
// so every task must pass under it. Together they show that a task
// measures what it says before a model is asked to attempt it.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { overlay, runGroup, sh } from "./lib.ts";
import type { Task } from "./tasks.ts";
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
    /** Confine the agent to its workspace with bubblewrap. */
    sandbox: boolean;
    /** Paths outside the workspace the project refers to, such as packed tarballs. */
    readable: string[];
    /** The folder that holds the task's known fix for this framework. */
    solutionDir: string;
}

export interface Agent {
    name: string;
    version(): string;
    run(request: AgentRequest): Promise<AgentOutcome>;
}

const home = os.homedir();

const untimed = (raw = ""): AgentOutcome => ({ exitStatus: 0, timedOut: false, durationMs: 0, raw });

/** What an agent needs from the home folder besides its workspace. */
interface HomeAccess {
    /** Files and folders it must be able to write: its sign-in and state. */
    write: string[];
    /** Folders it only reads. */
    read: string[];
}

/**
 * Wrap a command so that the agent sees the system, read-only, and of the
 * home folder only what is named: its workspace, its own sign-in, and the
 * Node installation it runs on. Everything else under home is hidden,
 * which includes this repository (the hidden checks and the reference
 * fixes) and any checkout of the framework's source. It gets a private
 * /tmp and its own process tree, which ends with it.
 */
function sandboxed(request: AgentRequest, access: HomeAccess, command: string[]): string[] {
    const existing = (paths: string[]): string[] => paths.filter((item) => fs.existsSync(item));
    // Node and the agent programs installed with it.
    const runtime = [path.dirname(path.dirname(process.execPath))];
    const read = existing([...runtime, ...access.read, ...request.readable]);
    const write = existing([request.workspace, ...access.write]);
    return [
        "bwrap",
        "--die-with-parent",
        "--unshare-pid",
        "--ro-bind", "/", "/",
        "--dev", "/dev",
        "--proc", "/proc",
        "--tmpfs", "/tmp",
        "--tmpfs", home,
        ...read.flatMap((item) => ["--ro-bind", item, item]),
        ...write.flatMap((item) => ["--bind", item, item]),
        "--setenv", "npm_config_cache", "/tmp/npm-cache",
        "--chdir", request.workspace,
        ...command,
    ];
}

function launch(request: AgentRequest, access: HomeAccess, command: string[], input?: string) {
    const argv = request.sandbox ? sandboxed(request, access, command) : command;
    return runGroup(argv[0], argv.slice(1), {
        cwd: request.workspace,
        timeoutMs: request.timeoutMs,
        input,
        // Nothing of the session that started the harness leaks into the agent.
        env: { CLAUDECODE: undefined, CLAUDE_CODE_ENTRYPOINT: undefined, CODEX_HOME: undefined, NO_COLOR: "1" },
    });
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
            // Its sign-in and its configuration, and nothing else of ~/.claude:
            // not the memory, sessions or settings of the person running this.
            const access = {
                write: [path.join(home, ".claude", ".credentials.json"), path.join(home, ".claude.json")],
                read: [],
            };
            const done = await launch(request, access, [
                "claude",
                "-p", request.task.prompt,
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
                raw: done.stdout + (done.stderr ? `\n--- stderr ---\n${done.stderr}` : ""),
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
            // Its sign-in, and nothing else of ~/.codex: not the configuration,
            // rules, memory, skills or sessions of the person running this.
            const access = { write: [path.join(home, ".codex", "auth.json")], read: [] };
            const done = await launch(
                request,
                access,
                [
                    "codex",
                    "exec",
                    "--json",
                    "--ephemeral",
                    "--ignore-user-config",
                    "--ignore-rules",
                    // In bubblewrap, as every agent here is, Codex's own sandbox
                    // is turned off rather than nested inside it. Unconfined, it
                    // keeps its own sandbox on the workspace.
                    ...(request.sandbox
                        ? ["--dangerously-bypass-approvals-and-sandbox"]
                        : ["--sandbox", "workspace-write"]),
                    ...(request.model ? ["--model", request.model] : []),
                    "-",
                ],
                request.task.prompt,
            );
            const outcome: AgentOutcome = {
                exitStatus: done.status,
                timedOut: done.timedOut,
                durationMs: done.ms,
                model: request.model,
                raw: done.stdout + (done.stderr ? `\n--- stderr ---\n${done.stderr}` : ""),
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
