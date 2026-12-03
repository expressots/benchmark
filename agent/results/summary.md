# Agent benchmark results

## claude (claude-sonnet-5-5, 2.1.334 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.3.1 | 15 of 15 | 5 | 132,590 | 1,710 | 45 s | $0.16 |
| 4.4.0-local | 15 of 15 | 4 | 101,937 | 1,173 | 30 s | $0.08 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| recover-body-not-parsed | 4.3.1 | 3 of 3 | 5 | 128,658 | 1,618 | 45 s | $0.10 |
| recover-body-not-parsed | 4.4.0-local | 3 of 3 | 4 | 99,559 | 1,084 | 17 s | $0.07 |
| recover-controller-not-served | 4.3.1 | 3 of 3 | 4 | 95,739 | 1,055 | 13 s | $0.07 |
| recover-controller-not-served | 4.4.0-local | 3 of 3 | 4 | 99,569 | 1,173 | 19 s | $0.07 |
| recover-missing-inject | 4.3.1 | 3 of 3 | 5 | 133,777 | 2,008 | 92 s | $0.10 |
| recover-missing-inject | 4.4.0-local | 3 of 3 | 4 | 101,937 | 1,041 | 49 s | $0.08 |
| recover-unbound-dependency | 4.3.1 | 3 of 3 | 6 | 132,590 | 1,710 | 28 s | $0.10 |
| recover-unbound-dependency | 4.4.0-local | 3 of 3 | 5 | 130,958 | 1,579 | 46 s | $0.09 |
| recover-validation-skipped | 4.3.1 | 3 of 3 | 24 | 1,253,721 | 12,109 | 170 s | $0.45 |
| recover-validation-skipped | 4.4.0-local | 3 of 3 | 4 | 110,065 | 1,765 | 30 s | $0.11 |

## claude (claude-sonnet-5-5, 2.1.336 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.4.0 | 15 of 15 | 4 | 100,923 | 1,128 | 21 s | $0.08 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| recover-body-not-parsed | 4.4.0 | 3 of 3 | 4 | 98,511 | 1,108 | 17 s | $0.07 |
| recover-controller-not-served | 4.4.0 | 3 of 3 | 4 | 97,589 | 1,114 | 19 s | $0.07 |
| recover-missing-inject | 4.4.0 | 3 of 3 | 4 | 100,923 | 1,224 | 37 s | $0.08 |
| recover-unbound-dependency | 4.4.0 | 3 of 3 | 4 | 101,130 | 1,044 | 21 s | $0.08 |
| recover-validation-skipped | 4.4.0 | 3 of 3 | 6 | 131,843 | 2,148 | 24 s | $0.10 |

Tokens are everything the model read and wrote in the run, cached input included. Turns are counted by the agent itself, so they compare across frameworks for one agent and not across agents.
