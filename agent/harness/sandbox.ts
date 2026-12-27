// What confines an agent to its workspace, so that it cannot read the hidden
// checks: bubblewrap, or Landlock where user namespaces are turned off.

import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { CACHE, ROOT, sh } from "./lib.ts";

export type Sandbox = "bubblewrap" | "landlock";
export const SANDBOXES: Sandbox[] = ["bubblewrap", "landlock"];

/** What an agent program needs of the home folder and of the environment. */
export interface HomeAccess {
    /** Its sign-in, which a run may renew. */
    signIn: string;
    /** Its own configuration, which also says who is signed in. */
    config?: string;
    /** Names of variables that can hold its sign-in, or say where to use it. */
    env: string[];
}

export interface Confinement {
    workspace: string;
    /** Paths outside the workspace the project refers to, such as packed tarballs. */
    readable: string[];
    /** Folders that must stay hidden, besides the home folder and this repository. */
    hidden: string[];
}

const home = os.homedir();
const LAUNCHER = path.join(import.meta.dirname, "landlock.py");
const PRIVATE = path.join(CACHE, "private");

/** Node and the agent programs installed with it. */
const runtime = path.dirname(path.dirname(process.execPath));

/**
 * Wrap a command so that the agent sees the system, read-only, and of the
 * home folder only what is named: its workspace, its own sign-in, and the
 * Node installation it runs on. Everything else under home is hidden,
 * which includes this repository (the hidden checks and the reference
 * fixes) and any checkout of the framework's source. It gets a private
 * /tmp and its own process tree, which ends with it.
 */
export function bubblewrapped(request: Confinement, access: HomeAccess, command: string[]): string[] {
    const existing = (paths: string[]): string[] => paths.filter((item) => fs.existsSync(item));
    const read = existing([runtime, ...request.readable]);
    const write = existing([request.workspace, access.signIn, ...(access.config ? [access.config] : [])]);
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

// ---------------------------------------------------------------- Landlock

/** Not in it: /run, /var, /opt, /srv, /mnt, /root, /home and the shared /tmp. */
const SYSTEM = ["/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/libx32", "/etc", "/sys", "/proc", "/etc/resolv.conf"];
/** Not in it: /dev/shm and /dev/pts, which are shared with everything else that runs here. */
const DEVICES = ["null", "zero", "full", "random", "urandom", "tty"].map((name) => `/dev/${name}`);
/** All the agent gets of the environment, besides its sign-in and what `landlocked` sets. */
const VARIABLES = [
    "LANG", "LC_ALL", "LC_CTYPE", "TERM", "TZ", "SHELL", "USER", "LOGNAME",
    "NO_COLOR", "DISABLE_AUTOUPDATER", "DISABLE_UPDATES",
];

const inside = (item: string, folder: string): boolean => item === folder || item.startsWith(folder.replace(/\/*$/, "/"));

/** The real paths of those that exist, without those inside another. */
function realPaths(items: string[]): string[] {
    const real = [...new Set(items.filter((item) => fs.existsSync(item)).map((item) => fs.realpathSync(item)))];
    return real.filter((item) => !real.some((other) => other !== item && inside(item, other)));
}

/** Where a program is, by PATH, or undefined. */
export function findProgram(name: string): string | undefined {
    for (const folder of (process.env.PATH ?? "").split(path.delimiter).filter(path.isAbsolute)) {
        const file = path.join(folder, name);
        try {
            fs.accessSync(file, fs.constants.X_OK);
            if (fs.statSync(file).isFile()) return file;
        } catch {
            // not in this one
        }
    }
    return undefined;
}

/**
 * What to allow so that a program can start: its real file, and when npm
 * installed it, its package, or the packages of its scope: the binary for
 * this machine is in one beside it.
 */
export function programFiles(program: string): string {
    const real = fs.realpathSync(program);
    const parts = real.split(path.sep);
    const modules = parts.lastIndexOf("node_modules");
    return modules === -1 ? real : parts.slice(0, modules + 2).join(path.sep);
}

/** What may be read, as real paths. Throws when that would show what must stay hidden. */
export function readablePaths(request: Confinement, programs: string[]): string[] {
    // Not the whole prefix: it can be a folder such as ~/.local, with much else in it.
    const node = ["bin", "lib/node_modules", "include/node"].map((item) => path.join(runtime, item));
    const allowed = realPaths([...SYSTEM, ...node, ...programs.map(programFiles), ...request.readable]);
    const hidden = realPaths([home, os.userInfo().homedir]).concat(
        realPaths([path.dirname(ROOT), ...request.hidden]),
        // As they are, for what is inside another of them.
        [path.dirname(ROOT), CACHE, ...request.hidden].filter((item) => fs.existsSync(item)).map((item) => fs.realpathSync(item)),
    );
    for (const folder of allowed) {
        const shown = hidden.find((item) => inside(item, folder));
        if (shown) {
            throw new Error(
                `Landlock cannot hide a folder inside one it allows: the agent needs ${folder}, and ${shown} is in it. ` +
                    "Move that, or the program that needs the folder, to another place.",
            );
        }
    }
    return allowed;
}

/** A home and a temporary folder for one run. Only this user can enter it. */
export interface PrivateHome {
    dir: string;
    home: string;
    tmp: string;
}

/** Delete a folder an agent wrote to, also when it took rights away from parts of it. */
function deleteTree(dir: string): void {
    try {
        fs.rmSync(dir, { recursive: true, force: true });
    } catch {
        sh("chmod", ["-R", "u+rwX", dir]);
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * Not in the system's temporary folder: there it would outlive a harness
 * that was killed. Here the next run deletes what such a one left.
 */
export function createPrivateHome(root = PRIVATE): PrivateHome {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    for (const name of fs.readdirSync(root)) {
        try {
            process.kill(Number.parseInt(name, 10), 0);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ESRCH") deleteTree(path.join(root, name));
        }
    }
    const dir = path.join(fs.realpathSync(root), `${process.pid}-${randomBytes(4).toString("hex")}`);
    const made = { dir, home: path.join(dir, "home"), tmp: path.join(dir, "tmp") };
    for (const item of [made.dir, made.home, made.tmp]) fs.mkdirSync(item, { mode: 0o700 });
    return made;
}

export const deletePrivateHome = (made: PrivateHome): void => deleteTree(made.dir);

function parseObject(text: string | undefined): Record<string, unknown> | undefined {
    try {
        const value = JSON.parse(text ?? "");
        return value !== null && typeof value === "object" && !Array.isArray(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

const readIfThere = (file: string): string | undefined => {
    try {
        return fs.readFileSync(file, "utf-8");
    } catch {
        return undefined;
    }
};

/** The tokens and keys in a sign-in: long values with such a name. */
export function signInSecrets(text: string | undefined): string[] {
    const found = new Set<string>();
    const visit = (name: string, value: unknown): void => {
        if (typeof value === "string") {
            if (value.length >= 16 && /token|key|secret/i.test(name)) found.add(value);
        } else if (value !== null && typeof value === "object") {
            for (const [key, item] of Object.entries(value)) visit(key, item);
        }
    };
    visit("", parseObject(text));
    return [...found];
}

/** The secrets in an agent's sign-in as it is now, to remove them from what it printed. */
export function accessSecrets(access: HomeAccess, made?: PrivateHome): string[] {
    const { primaryApiKey } = parseObject(access.config && readIfThere(access.config)) ?? {};
    return [
        ...signInSecrets(readIfThere(access.signIn)),
        ...signInSecrets(made && readIfThere(placeIn(made, access.signIn))),
        ...signInSecrets(JSON.stringify({ primaryApiKey })),
        ...access.env.flatMap((name) => (/TOKEN|KEY/.test(name) && process.env[name] ? [process.env[name]] : [])),
    ];
}

/** Where a file of the real home is in the private one. */
const placeIn = (made: PrivateHome, file: string): string => path.join(made.home, path.relative(home, file));

/** Copy the sign-in into a private home. Returns its text, to tell later whether the run renewed it. */
export function lendSignIn(access: HomeAccess, made: PrivateHome): string | undefined {
    const put = (file: string, text: string): void => {
        fs.mkdirSync(path.dirname(placeIn(made, file)), { recursive: true, mode: 0o700 });
        fs.writeFileSync(placeIn(made, file), text, { mode: 0o600 });
    };
    const signIn = readIfThere(access.signIn);
    if (signIn !== undefined) put(access.signIn, signIn);
    const config = parseObject(access.config && readIfThere(access.config));
    if (config) {
        // Neither is part of a sign-in: tool servers, with their tokens, and
        // what was done in which folder. The agent is started without both.
        const { mcpServers: _servers, projects: _projects, ...rest } = config;
        put(access.config!, JSON.stringify(rest, null, 2));
    }
    return signIn;
}

/**
 * Bring a sign-in the run renewed back to the real home. The old one no
 * longer works then. Returns why it was not brought back, if there is a
 * reason to say so. The configuration stays behind: it is a person's, and
 * other sessions write to it.
 */
export function returnSignIn(access: HomeAccess, made: PrivateHome, lent: string | undefined): string | undefined {
    const copy = placeIn(made, access.signIn);
    if (lent === undefined || !fs.existsSync(copy)) return undefined;
    // An agent could put a link there, to a file it cannot read itself.
    if (fs.realpathSync(copy) !== copy || !fs.lstatSync(copy).isFile()) return "the run left something else in its place";
    const renewed = fs.readFileSync(copy, "utf-8");
    if (renewed === lent) return undefined;
    if (signInSecrets(renewed).length === 0) return "the run left a file without a sign-in";
    if (readIfThere(access.signIn) !== lent) return "another program changed it during the run, and that one was kept";

    // The file itself, when the place holds a link to it.
    const real = fs.realpathSync(access.signIn);
    const next = `${real}.${process.pid}-${randomBytes(4).toString("hex")}`;
    try {
        fs.writeFileSync(next, renewed, { mode: 0o600, flag: "wx", flush: true });
        fs.renameSync(next, real);
    } catch (error) {
        fs.rmSync(next, { force: true });
        // The error's own text has the path and the reason, not the content.
        return (error as Error).message;
    }
    return undefined;
}

/** A command confined with Landlock, and all of the environment it gets. */
export function landlocked(
    request: Confinement,
    access: HomeAccess,
    made: PrivateHome,
    command: string[],
): { argv: string[]; env: Record<string, string> } {
    const program = path.isAbsolute(command[0]) ? command[0] : findProgram(command[0]);
    if (!program) throw new Error(`${command[0]} is not installed: it is in no folder of PATH.`);
    const read = readablePaths(request, [program]);
    const env: Record<string, string> = {};
    for (const name of [...VARIABLES, ...access.env]) {
        if (process.env[name] !== undefined) env[name] = process.env[name];
    }
    // A program that is found and may not be started is an error for a shell,
    // not a reason to look further. So only folders the agent can use.
    const folders = [path.dirname(process.execPath), ...(process.env.PATH ?? "").split(path.delimiter)].filter(
        (item) => fs.existsSync(item) && read.some((folder) => inside(fs.realpathSync(item), folder)),
    );
    return {
        argv: [
            "python3", "-I", LAUNCHER,
            ...read.flatMap((item) => ["--read", item]),
            ...[request.workspace, made.dir].flatMap((item) => ["--write", fs.realpathSync(item)]),
            ...DEVICES.filter((item) => fs.existsSync(item)).flatMap((item) => ["--device", item]),
            "--", program, ...command.slice(1),
        ],
        env: {
            ...env,
            PATH: [...new Set(folders)].join(path.delimiter),
            HOME: made.home,
            TMPDIR: made.tmp,
            // Claude Code does not follow TMPDIR for the files of its shell.
            CLAUDE_CODE_TMPDIR: made.tmp,
            // Nor does zsh for its here-documents, which it writes to /tmp/zsh… otherwise.
            TMPPREFIX: path.join(made.tmp, "zsh"),
            npm_config_cache: path.join(made.tmp, "npm-cache"),
        },
    };
}

// ------------------------------------------------------------- the choice

/**
 * Try a way to confine for real: a command that has to start, and must not
 * be able to read a file of this repository. Returns why it does not work.
 */
export function trySandbox(kind: Sandbox): string | undefined {
    const made = createPrivateHome();
    try {
        // In this repository, and so under the home folder or beside it.
        const secret = path.join(made.dir, "secret");
        const workspace = path.join(made.dir, "home");
        fs.writeFileSync(secret, "");
        const command = ["/bin/sh", "-c", `cat "$1" 2>/dev/null && exit 9; echo works`, "sh", secret];
        const request = { workspace, readable: [], hidden: [] };
        const access = { signIn: path.join(home, ".none"), env: [] };
        let done;
        if (kind === "bubblewrap") {
            const [program, ...rest] = bubblewrapped(request, access, command);
            done = sh(program, rest, { cwd: workspace });
        } else {
            const own = { dir: workspace, home: workspace, tmp: workspace };
            const { argv, env } = landlocked(request, access, own, command);
            done = sh(argv[0], argv.slice(1), { cwd: workspace, onlyEnv: env });
        }
        if (done.status === 0 && done.stdout === "works\n") return undefined;
        if (done.status === 9) return "it starts a command, and does not hide this repository from it";
        return done.stderr.trim().split("\n")[0] || `it ended with ${done.status ?? "no status: is it installed?"}`;
    } catch (error) {
        return (error as Error).message;
    } finally {
        deletePrivateHome(made);
    }
}

/** Whether an agent program starts under Landlock: `<program> --version`, without a sign-in. Returns why it does not. */
export function tryProgram(name: string, hidden: string[]): string | undefined {
    const made = createPrivateHome();
    try {
        const request = { workspace: made.home, readable: [], hidden };
        const { argv, env } = landlocked(request, { signIn: "", env: [] }, made, [name, "--version"]);
        const done = sh(argv[0], argv.slice(1), { cwd: made.home, onlyEnv: env, timeoutMs: 60_000 });
        if (done.status === 0) return undefined;
        return done.stderr.trim().slice(0, 500) || `\`${name} --version\` ended with ${done.status}`;
    } catch (error) {
        return (error as Error).message;
    } finally {
        deletePrivateHome(made);
    }
}

/** The way to confine: the one asked for, or the first that works. Throws when none does. */
export function chooseSandbox(wanted?: string, attempt: typeof trySandbox = trySandbox): Sandbox {
    if (wanted !== undefined && !SANDBOXES.includes(wanted as Sandbox)) {
        throw new Error(`--sandbox takes ${SANDBOXES.join(" or ")}, not "${wanted}".`);
    }
    const reasons: string[] = [];
    for (const kind of wanted ? [wanted as Sandbox] : SANDBOXES) {
        const problem = attempt(kind);
        if (problem === undefined) return kind;
        reasons.push(`  ${kind}: ${problem}`);
    }
    throw new Error(
        `The agent cannot be confined here.\n${reasons.join("\n")}\n` +
            "Make one of them work, or pass --no-sandbox to let the agent run unconfined.",
    );
}
