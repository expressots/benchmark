// Rounds: every framework runs every task once per round, in an order that
// spreads what changes with time (the model's service, the machine) over
// all of them, and that can be stopped and gone on with.
//
// The recorded runs say how far a series is. Nothing else is kept.

import type { AgentOutcome } from "./agents.ts";
import type { Sandbox } from "./sandbox.ts";

/** What tells one measurement from another, as a recorded run holds it. */
export interface SeriesRun {
    series?: string;
    task: string;
    framework: { label: string } & Record<string, unknown>;
    agent: { name: string; version: string; model?: string };
    sandboxed?: boolean;
    /** What confined the agent. None in runs from when that was always bubblewrap. */
    sandbox?: Sandbox;
    /** What the agents were told (`promptsId`). None in runs from before it was recorded. */
    prompts?: string;
}

/** One run to do. */
export interface Slot {
    /** Counted from 1. */
    round: number;
    task: string;
    framework: string;
}

/**
 * The runs of a series, in order. The frameworks run a task one after the
 * other, so what is compared is minutes apart, and which of them goes first
 * moves on by one with each task and each round.
 */
export function schedule(frameworks: string[], tasks: string[], rounds: number): Slot[] {
    const slots: Slot[] = [];
    for (let round = 0; round < rounds; round++) {
        tasks.forEach((task, nth) => {
            frameworks.forEach((_, position) => {
                const framework = frameworks[(position + nth + round) % frameworks.length];
                slots.push({ round: round + 1, task, framework });
            });
        });
    }
    return slots;
}

/** The runs still to do: `n` recorded runs of a pair stand for its first `n` rounds. */
export function remaining(slots: Slot[], recorded: SeriesRun[]): Slot[] {
    const done = (slot: Slot): number =>
        recorded.filter((run) => run.framework.label === slot.framework && run.task === slot.task).length;
    return slots.filter((slot) => slot.round > done(slot));
}

/**
 * The checkout for a local framework, from `--repo` values: `<label>=<path>`
 * is for that label, and a plain path for every label without its own.
 */
export function repoFor(label: string, repos: string[]): string | undefined {
    const own = repos.find((repo) => repo.startsWith(`${label}=`));
    return own?.slice(label.length + 1) ?? repos.find((repo) => !repo.includes("="));
}

/** Whether a run's model is the one asked for. An agent may name helpers beside it. */
const usedModel = (model: string | undefined, wanted: string): boolean =>
    (model ?? "").split(", ").includes(wanted);

/** What confined a recorded run, or undefined when nothing did. */
const confinedBy = (run: SeriesRun): Sandbox | undefined => (run.sandboxed ? (run.sandbox ?? "bubblewrap") : undefined);

/**
 * Why a series cannot go on with this setup, or undefined when it can. Its
 * runs are compared with each other, so agent, model, prompts and framework
 * builds have to stay what they were.
 */
export function seriesConflict(
    recorded: SeriesRun[],
    now: { agent: string; version: string; model?: string; sandbox?: Sandbox; prompts: string; frameworks: SeriesRun["framework"][] },
): string | undefined {
    const canonical = (framework: SeriesRun["framework"]): string =>
        JSON.stringify(Object.entries(framework).filter(([, value]) => value !== undefined).sort());
    for (const run of recorded) {
        if (run.agent.name !== now.agent || run.agent.version !== now.version) {
            return `it was begun with ${run.agent.name} ${run.agent.version}, and this is ${now.agent} ${now.version}`;
        }
        if (now.model && !usedModel(run.agent.model, now.model)) {
            return `it was begun with the model ${run.agent.model}, not ${now.model}`;
        }
        if (confinedBy(run) !== now.sandbox) {
            return `it was begun with ${confinedBy(run) ?? "no"} sandbox, and this is ${now.sandbox ?? "none"}`;
        }
        if (run.prompts !== now.prompts) {
            return (
                "what the agent is told has changed since it was begun: the prompts of the tasks, " +
                "or the sentence about temporary files that is added under Landlock"
            );
        }
        const framework = now.frameworks.find(({ label }) => label === run.framework.label);
        if (framework && canonical(framework) !== canonical(run.framework)) {
            return `${run.framework.label} was ${canonical(run.framework)} and is now ${canonical(framework)}`;
        }
    }
    return undefined;
}

/**
 * Why an agent's run says nothing about the framework, or undefined when it
 * does: the agent itself ended with an error, such as a used-up limit or an
 * expired sign-in, or another model answered. A run out of time does count.
 */
export function unusable(outcome: AgentOutcome, wanted: string): string | undefined {
    if (outcome.timedOut) return undefined;
    if (outcome.exitStatus !== 0) return `the agent exited with ${outcome.exitStatus}`;
    const { tokens } = outcome;
    if (!tokens || tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite === 0) {
        return "the agent reported no use of the model";
    }
    if (!usedModel(outcome.model, wanted)) return `the model was ${outcome.model}, not ${wanted}`;
    return undefined;
}
