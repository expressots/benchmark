// What an agent did in a run: its tool calls and the tokens of each request
// to the model, read from Claude Code's `stream-json` output.
//
// This goes into the committed results, so it holds no secrets, and no file
// contents or tool output but the beginning of a failed call's answer: a
// call is its tool, a short summary of its input, and the size of what came
// back.

import * as os from "node:os";

export interface ToolCall {
    /** Which request to the model asked for it, counted from 1 like `Trace.requests`. */
    request: number;
    tool: string;
    /** The file, pattern or command, shortened, with secrets removed. */
    input: string;
    /** Length of the text the tool returned. Absent when the run ended first. */
    resultChars?: number;
    error?: boolean;
    /** Only of a call that failed: the beginning of what the tool returned, treated like `input`. */
    answer?: string;
    /** Made by a subagent; `request` is then the main agent's latest one. */
    subagent?: true;
}

export interface Tokens {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
}

export interface Trace {
    /** Tokens of each request the main agent made to the model, in order. */
    requests: Tokens[];
    calls: ToolCall[];
}

/** The last event of the stream: the run's totals. */
export interface ClaudeResult {
    num_turns?: number;
    total_cost_usd?: number;
    usage?: Record<string, number>;
    modelUsage?: Record<string, unknown>;
}

/** Of an input and of an answer, in characters. */
const MAX_TEXT = 200;

const SECRET_NAME = /token|secret|passw|api[-_]?key|credential|auth|cookie/i;

/** Values of this process's own environment that must not be repeated. */
export function secretValues(env: Record<string, string | undefined> = process.env): string[] {
    return Object.entries(env)
        .filter(([name, value]) => SECRET_NAME.test(name) && value !== undefined && value.length >= 8)
        .map(([, value]) => value!);
}

/** Remove what is, or looks like, a secret or the value of an environment variable. */
export function redact(text: string, secrets: string[] = []): string {
    for (const secret of secrets) text = text.replaceAll(secret, "…");
    return (
        text
            // user:password@host
            .replace(/(\w:\/\/)[^\s/@"']+@/g, "$1…@")
            .replace(/\b(Bearer|Basic)\s+[^\s"'\\]+/gi, "$1 …")
            // NAME=value. A value that starts with $ refers to one and is kept.
            .replace(/\b([A-Z_][A-Z0-9_]*)=(?!\$)(?:"(?:\\.|[^"\\])*"?|'[^']*'?|[^\s"';&|)])+/g, "$1=…")
            // x-api-key: value, "token": "value", --password value, -u user:password
            // Only from the start of a word: a long one would take seconds otherwise.
            .replace(
                /((?<![\w-])[\w-]*(?:token|secret|passw(?:or)?d|api[-_]?key|credentials?|authorization|cookie)[\w-]*\\?["']?\s*[:=]\s*\\?["']?)(?!\$|Bearer|Basic|…)[^\s"'\\&;|,)}]+/gi,
                "$1…",
            )
            .replace(/(--?[\w-]*(?:token|secret|password|api-?key)\s+["']?)(?![-$…])[^\s"']+/gi, "$1…")
            .replace(/(\s(?:-u|--user)\s+["']?)(?!\$)[^\s"':]+:[^\s"']+/g, "$1…")
            // Well-known shapes: Anthropic, OpenAI, GitHub, npm, AWS, JWT.
            .replace(/\b(?:sk-|gh[a-z]_|github_pat_|npm_(?=\w{30})|AKIA|eyJ)[\w.-]{8,}/g, "…")
    );
}

/** A command without the bodies of its here-documents, which are file contents. */
function withoutHeredocs(command: string): string {
    return command.replace(/(<<-?\s*(["']?)([\w.-]+)\2[^\n]*)\n[\s\S]*?(?:\n[ \t]*\3[ \t]*(?=\n|$)|$)/g, "$1 …");
}

/** The parts of a tool's input that say what it was used on, never contents. */
function describe(input: Record<string, unknown>): string {
    const text = (key: string): string | undefined =>
        typeof input[key] === "string" ? (input[key] as string) : undefined;
    const command = text("command");
    if (command !== undefined) return withoutHeredocs(command);
    const pattern = text("pattern");
    if (pattern !== undefined) return [pattern, text("path") ?? text("glob")].filter(Boolean).join(" in ");
    for (const key of ["file_path", "notebook_path", "path", "url", "query", "skill", "description"]) {
        const value = text(key);
        if (value !== undefined) return value;
    }
    return "";
}

/** A text as it may be recorded. What must not be is taken out before the cut, which could leave half of it. */
function shorten(text: string, workspace: string, secrets: string[]): string {
    const short = redact(text, secrets)
        .replaceAll(`${workspace}/`, "")
        .replaceAll(workspace, ".")
        .replaceAll(os.homedir(), "~")
        // Line breaks separate commands, so they stay.
        .replace(/\\\n/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\s*\n\s*/g, "\n")
        .trim();
    return short.length > MAX_TEXT ? `${short.slice(0, MAX_TEXT - 1)}…` : short;
}

/** The texts in what a tool returned. */
function textsOf(content: unknown): string[] {
    if (typeof content === "string") return [content];
    if (!Array.isArray(content)) return [];
    return content.map((part) => part?.text).filter((text) => typeof text === "string");
}

interface StreamEvent {
    type?: string;
    parent_tool_use_id?: string | null;
    message?: { id?: string; usage?: Record<string, number>; content?: unknown };
    event?: { type?: string; usage?: Record<string, number>; message?: { id?: string } };
}

export function readTokens(usage: Record<string, number>): Tokens {
    return {
        input: usage.input_tokens ?? 0,
        output: usage.output_tokens ?? 0,
        cacheRead: usage.cache_read_input_tokens ?? 0,
        cacheWrite: usage.cache_creation_input_tokens ?? 0,
    };
}

/**
 * Read the output of `claude -p --output-format stream-json --verbose
 * --include-partial-messages`, one JSON event per line. A run that was
 * stopped has a trace up to that point and no result.
 */
export function readClaudeStream(
    stdout: string,
    options: { workspace: string; secrets?: string[] },
): { result?: ClaudeResult; trace: Trace } {
    const trace: Trace = { requests: [], calls: [] };
    const requests = new Map<string, Tokens>();
    const calls = new Map<string, ToolCall>();
    let result: ClaudeResult | undefined;
    let streaming: string | undefined;

    for (const line of stdout.split("\n")) {
        let event: StreamEvent;
        try {
            event = JSON.parse(line);
        } catch {
            continue;
        }
        if (event === null || typeof event !== "object") continue;
        if (event.type === "result") {
            result = event as ClaudeResult;
            continue;
        }
        const main = !event.parent_tool_use_id;

        if (event.type === "stream_event" && main) {
            // An `assistant` event carries the output count from before the
            // answer was written. The real one comes at the answer's end.
            if (event.event?.type === "message_start") streaming = event.event.message?.id;
            const output = event.event?.type === "message_delta" ? event.event.usage?.output_tokens : undefined;
            const request = requests.get(streaming ?? "");
            if (request && output !== undefined) request.output = output;
        }

        const content = Array.isArray(event.message?.content) ? event.message.content : [];
        if (event.type === "assistant") {
            // One answer comes as several events, one per part, that share an id.
            const id = event.message?.id ?? "";
            if (main && !requests.has(id)) {
                const tokens = readTokens(event.message?.usage ?? {});
                requests.set(id, tokens);
                trace.requests.push(tokens);
            }
            for (const part of content) {
                if (part?.type !== "tool_use") continue;
                const call: ToolCall = {
                    request: trace.requests.length,
                    tool: String(part.name),
                    input: shorten(describe(part.input ?? {}), options.workspace, options.secrets ?? []),
                    ...(main ? {} : { subagent: true as const }),
                };
                calls.set(part.id, call);
                trace.calls.push(call);
            }
        } else if (event.type === "user") {
            for (const part of content) {
                const call = part?.type === "tool_result" ? calls.get(part.tool_use_id) : undefined;
                if (!call) continue;
                const texts = textsOf(part.content);
                call.resultChars = texts.reduce((total, text) => total + text.length, 0);
                call.error = part.is_error === true;
                if (call.error) call.answer = shorten(texts.join("\n"), options.workspace, options.secrets ?? []);
            }
        }
    }
    return { result, trace };
}

/** Programs whose next word says what they were used for. */
const WITH_SUBCOMMAND = new Set(["npm", "npx", "pnpm", "yarn", "bun", "node", "git", "expressots", "tsx", "docker"]);
const NOT_COMMANDS = new Set(["cd", "for", "while", "until", "if", "case", "done", "fi", "esac", "export", "set"]);

/**
 * The commands in a recorded Bash call, without what differs from one run to
 * the next: `cd app && npm run check 2>&1 | tail -5` is `npm run check`.
 */
export function commandNames(input: string): string[] {
    const names: string[] = [];
    const chain = input
        .replace(/<<-?\s*["']?[\w.-]+["']?/g, "")
        // What is quoted is an argument, and may hold separators.
        .replace(/"(?:\\.|[^"\\])*(?:"|$)|'[^']*(?:'|$)/g, '""')
        .replace(/&>>?\s*\S+|\d*>>?\s*(?:&\d|[^\s;&|)]+)/g, "")
        .split(/&&|\|\||[;\n&]/);
    for (const piece of chain) {
        const words = piece
            .split("|")[0]
            .replace(/[(){}!`]|\$(?=\()/g, " ")
            .trim()
            .replace(/^(?:(?:do|then|else|time|nohup|timeout\s+\S+|[A-Za-z_]\w*=\S*)(?:\s+|$))+/, "")
            .split(/\s+/)
            .filter((word) => word !== "…");
        // Nothing is left of a piece that was only the mark of a cut command.
        const program = words[0]?.split("/").pop();
        if (!program || program.startsWith("#") || program.startsWith('"') || NOT_COMMANDS.has(program)) continue;
        const name = [program];
        if (WITH_SUBCOMMAND.has(program)) {
            const rest = words.slice(1).filter((word) => !word.startsWith("-") && word !== '""');
            name.push(...rest.slice(0, rest[0] === "run" || rest[0] === "expressots" ? 2 : 1));
        }
        names.push(name.join(" "));
    }
    return names;
}
