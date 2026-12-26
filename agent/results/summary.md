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
| 4.3.1 | 9 of 9 | 10 | 262,211 | 4,298 | 43 s | $0.23 |
| 4.4.0 | 15 of 15 | 4 | 100,923 | 1,128 | 21 s | $0.08 |
| 4.4.1 | 9 of 9 | 7 | 214,993 | 3,842 | 51 s | $0.18 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-api-key-guard | 4.3.1 | 3 of 3 | 10 | 262,211 | 4,298 | 43 s | $0.20 |
| build-api-key-guard | 4.4.1 | 3 of 3 | 7 | 214,993 | 3,842 | 38 s | $0.18 |
| build-audit-log | 4.3.1 | 3 of 3 | 5 | 130,846 | 2,873 | 33 s | $0.11 |
| build-audit-log | 4.4.1 | 3 of 3 | 5 | 137,176 | 2,917 | 37 s | $0.11 |
| build-update-endpoint | 4.3.1 | 3 of 3 | 13 | 599,937 | 7,509 | 113 s | $0.37 |
| build-update-endpoint | 4.4.1 | 3 of 3 | 10 | 379,387 | 5,557 | 66 s | $0.25 |
| recover-body-not-parsed | 4.4.0 | 3 of 3 | 4 | 98,511 | 1,108 | 17 s | $0.07 |
| recover-controller-not-served | 4.4.0 | 3 of 3 | 4 | 97,589 | 1,114 | 19 s | $0.07 |
| recover-missing-inject | 4.4.0 | 3 of 3 | 4 | 100,923 | 1,224 | 37 s | $0.08 |
| recover-unbound-dependency | 4.4.0 | 3 of 3 | 4 | 101,130 | 1,044 | 21 s | $0.08 |
| recover-validation-skipped | 4.4.0 | 3 of 3 | 6 | 131,843 | 2,148 | 24 s | $0.10 |

## codex (gpt-6.1-terra, codex-cli 0.174.0)

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.3.1 | 9 of 9 | 11 | 251,634 | 2,106 | 66 s | - |
| 4.4.1 | 8 of 9 | 13 | 251,050 | 2,421 | 70 s | - |
| 4.5.0 | 12 of 12 | 13 | 267,307 | 2,140 | 60 s | - |
| v5-decorators | 12 of 12 | 7 | 105,241 | 1,813 | 46 s | - |
| v5-decorators-standard | 12 of 12 | 7 | 114,988 | 1,928 | 49 s | - |
| v5-functional | 12 of 12 | 8 | 103,922 | 1,932 | 49 s | - |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-api-key-guard | 4.3.1 | 3 of 3 | 13 | 251,634 | 2,106 | 66 s | - |
| build-api-key-guard | 4.4.1 | 2 of 3 | 13 | 251,050 | 2,243 | 70 s | - |
| build-api-key-guard | 4.5.0 | 3 of 3 | 12 | 269,832 | 1,947 | 54 s | - |
| build-api-key-guard | v5-decorators | 3 of 3 | 7 | 102,766 | 1,519 | 40 s | - |
| build-api-key-guard | v5-decorators-standard | 3 of 3 | 6 | 103,100 | 1,644 | 41 s | - |
| build-api-key-guard | v5-functional | 3 of 3 | 8 | 102,267 | 1,630 | 40 s | - |
| build-audit-log | 4.3.1 | 3 of 3 | 7 | 131,351 | 1,962 | 56 s | - |
| build-audit-log | 4.4.1 | 3 of 3 | 8 | 212,449 | 1,868 | 54 s | - |
| build-audit-log | 4.5.0 | 3 of 3 | 11 | 167,044 | 1,880 | 51 s | - |
| build-audit-log | v5-decorators | 3 of 3 | 6 | 103,080 | 1,771 | 47 s | - |
| build-audit-log | v5-decorators-standard | 3 of 3 | 6 | 103,415 | 1,722 | 42 s | - |
| build-audit-log | v5-functional | 3 of 3 | 6 | 102,732 | 1,844 | 46 s | - |
| build-orders | 4.5.0 | 3 of 3 | 13 | 264,782 | 3,301 | 85 s | - |
| build-orders | v5-decorators | 3 of 3 | 6 | 107,401 | 2,588 | 62 s | - |
| build-orders | v5-decorators-standard | 3 of 3 | 7 | 126,162 | 2,594 | 65 s | - |
| build-orders | v5-functional | 3 of 3 | 7 | 123,186 | 2,318 | 56 s | - |
| build-update-endpoint | 4.3.1 | 3 of 3 | 14 | 367,272 | 2,817 | 84 s | - |
| build-update-endpoint | 4.4.1 | 3 of 3 | 17 | 433,440 | 2,762 | 103 s | - |
| build-update-endpoint | 4.5.0 | 3 of 3 | 16 | 430,901 | 3,165 | 83 s | - |
| build-update-endpoint | v5-decorators | 3 of 3 | 9 | 121,348 | 1,854 | 45 s | - |
| build-update-endpoint | v5-decorators-standard | 3 of 3 | 10 | 125,596 | 2,084 | 52 s | - |
| build-update-endpoint | v5-functional | 3 of 3 | 9 | 121,089 | 2,069 | 51 s | - |

## claude (claude-sonnet-5-5, 2.1.337 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.5.0 | 12 of 12 | 7 | 228,309 | 4,147 | 45 s | $0.15 |
| v5-decorators | 12 of 12 | 5 | 137,314 | 2,973 | 27 s | $0.10 |
| v5-decorators-standard | 12 of 12 | 4 | 110,659 | 3,220 | 38 s | $0.10 |
| v5-functional | 12 of 12 | 6 | 145,279 | 3,440 | 32 s | $0.11 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-api-key-guard | 4.5.0 | 3 of 3 | 7 | 188,729 | 3,555 | 38 s | $0.13 |
| build-api-key-guard | v5-decorators | 3 of 3 | 5 | 135,755 | 3,134 | 27 s | $0.11 |
| build-api-key-guard | v5-decorators-standard | 3 of 3 | 5 | 136,410 | 2,770 | 40 s | $0.11 |
| build-api-key-guard | v5-functional | 3 of 3 | 6 | 156,595 | 3,203 | 29 s | $0.11 |
| build-audit-log | 4.5.0 | 3 of 3 | 5 | 135,106 | 2,923 | 32 s | $0.09 |
| build-audit-log | v5-decorators | 3 of 3 | 3 | 75,190 | 2,490 | 22 s | $0.08 |
| build-audit-log | v5-decorators-standard | 3 of 3 | 3 | 75,044 | 2,284 | 34 s | $0.07 |
| build-audit-log | v5-functional | 3 of 3 | 3 | 73,443 | 2,028 | 19 s | $0.07 |
| build-orders | 4.5.0 | 3 of 3 | 10 | 312,078 | 5,997 | 52 s | $0.18 |
| build-orders | v5-decorators | 3 of 3 | 5 | 138,570 | 3,960 | 48 s | $0.12 |
| build-orders | v5-decorators-standard | 3 of 3 | 4 | 110,347 | 4,541 | 40 s | $0.11 |
| build-orders | v5-functional | 3 of 3 | 6 | 159,008 | 4,181 | 36 s | $0.12 |
| build-update-endpoint | 4.5.0 | 3 of 3 | 9 | 313,040 | 4,839 | 54 s | $0.19 |
| build-update-endpoint | v5-decorators | 3 of 3 | 6 | 170,443 | 2,960 | 27 s | $0.11 |
| build-update-endpoint | v5-decorators-standard | 3 of 3 | 4 | 112,068 | 3,647 | 32 s | $0.11 |
| build-update-endpoint | v5-functional | 3 of 3 | 6 | 164,332 | 3,669 | 31 s | $0.12 |

## claude (claude-sonnet-5-5, 2.1.346 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.5.1 | 12 of 12 | 10 | 349,971 | 6,302 | 61 s | $0.23 |
| express-5.2 | 12 of 12 | 4 | 103,383 | 3,713 | 31 s | $0.10 |
| hono-5.0 | 12 of 12 | 4 | 107,216 | 3,696 | 33 s | $0.11 |
| nestjs-12.6 | 12 of 12 | 4 | 104,090 | 4,523 | 38 s | $0.12 |
| v5-decorators-standard | 12 of 12 | 6 | 162,263 | 3,745 | 31 s | $0.13 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-api-key-guard | 4.5.1 | 3 of 3 | 9 | 310,601 | 5,217 | 56 s | $0.23 |
| build-api-key-guard | express-5.2 | 3 of 3 | 4 | 103,183 | 3,778 | 31 s | $0.11 |
| build-api-key-guard | hono-5.0 | 3 of 3 | 4 | 102,600 | 2,860 | 26 s | $0.10 |
| build-api-key-guard | nestjs-12.6 | 3 of 3 | 4 | 100,842 | 3,238 | 28 s | $0.10 |
| build-api-key-guard | v5-decorators-standard | 3 of 3 | 5 | 147,299 | 3,217 | 27 s | $0.14 |
| build-audit-log | 4.5.1 | 3 of 3 | 5 | 135,990 | 2,654 | 31 s | $0.11 |
| build-audit-log | express-5.2 | 3 of 3 | 4 | 100,182 | 2,473 | 23 s | $0.09 |
| build-audit-log | hono-5.0 | 3 of 3 | 4 | 102,286 | 2,658 | 25 s | $0.10 |
| build-audit-log | nestjs-12.6 | 3 of 3 | 3 | 77,244 | 2,682 | 25 s | $0.09 |
| build-audit-log | v5-decorators-standard | 3 of 3 | 3 | 76,463 | 2,405 | 24 s | $0.08 |
| build-orders | 4.5.1 | 3 of 3 | 11 | 391,928 | 7,867 | 66 s | $0.28 |
| build-orders | express-5.2 | 3 of 3 | 4 | 102,936 | 4,182 | 32 s | $0.11 |
| build-orders | hono-5.0 | 3 of 3 | 4 | 105,140 | 4,268 | 36 s | $0.12 |
| build-orders | nestjs-12.6 | 3 of 3 | 6 | 177,032 | 6,499 | 50 s | $0.15 |
| build-orders | v5-decorators-standard | 3 of 3 | 6 | 180,129 | 4,829 | 38 s | $0.15 |
| build-update-endpoint | 4.5.1 | 3 of 3 | 13 | 495,808 | 6,921 | 66 s | $0.28 |
| build-update-endpoint | express-5.2 | 3 of 3 | 5 | 130,148 | 3,647 | 31 s | $0.11 |
| build-update-endpoint | hono-5.0 | 3 of 3 | 5 | 130,937 | 4,055 | 36 s | $0.12 |
| build-update-endpoint | nestjs-12.6 | 3 of 3 | 4 | 113,166 | 5,572 | 46 s | $0.14 |
| build-update-endpoint | v5-decorators-standard | 3 of 3 | 6 | 184,214 | 3,767 | 31 s | $0.16 |

## claude (claude-sonnet-5-5, 2.1.355 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| 4.4.1 | 13 of 15 | 10 | 309,129 | 4,731 | 56 s | $0.17 |
| express-5.2 | 15 of 15 | 4 | 98,084 | 1,966 | 19 s | $0.08 |
| v5-preview-local | 15 of 15 | 6 | 163,800 | 3,327 | 32 s | $0.11 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | 4.4.1 | 3 of 3 | 8 | 185,953 | 3,380 | 42 s | $0.13 |
| build-admin-delete | express-5.2 | 3 of 3 | 4 | 101,233 | 3,345 | 26 s | $0.09 |
| build-admin-delete | v5-preview-local | 3 of 3 | 8 | 218,716 | 3,717 | 41 s | $0.13 |
| build-api-key-guard | 4.4.1 | 2 of 3 | 15 | 399,483 | 4,742 | 72 s | $0.15 |
| build-api-key-guard | express-5.2 | 3 of 3 | 6 | 142,971 | 1,590 | 21 s | $0.07 |
| build-api-key-guard | v5-preview-local | 3 of 3 | 8 | 238,368 | 3,730 | 40 s | $0.14 |
| build-audit-log | 4.4.1 | 3 of 3 | 7 | 189,541 | 2,827 | 42 s | $0.11 |
| build-audit-log | express-5.2 | 3 of 3 | 4 | 97,868 | 1,966 | 17 s | $0.07 |
| build-audit-log | v5-preview-local | 3 of 3 | 4 | 102,638 | 1,850 | 26 s | $0.08 |
| build-orders | 4.4.1 | 3 of 3 | 10 | 309,129 | 4,731 | 65 s | $0.18 |
| build-orders | express-5.2 | 3 of 3 | 4 | 103,648 | 3,682 | 30 s | $0.10 |
| build-orders | v5-preview-local | 3 of 3 | 6 | 163,800 | 3,547 | 32 s | $0.13 |
| build-update-endpoint | 4.4.1 | 2 of 3 | 21 | 713,021 | 7,991 | 90 s | $0.28 |
| build-update-endpoint | express-5.2 | 3 of 3 | 3 | 73,313 | 1,633 | 17 s | $0.07 |
| build-update-endpoint | v5-preview-local | 3 of 3 | 5 | 132,032 | 2,557 | 25 s | $0.10 |

## claude (claude-sonnet-5-5, 2.1.358 (Claude Code))

Every task together. Turns, tokens and time are medians over the runs; cost is the mean.

| Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- |
| v5-main | 25 of 25 | 6 | 159,951 | 3,538 | 37 s | $0.12 |
| v5-main-t1 | 25 of 25 | 6 | 173,982 | 3,175 | 31 s | $0.12 |
| v5-main-t2 | 25 of 25 | 6 | 175,503 | 3,403 | 37 s | $0.13 |
| v5-main-t3 | 25 of 25 | 6 | 174,606 | 3,562 | 39 s | $0.12 |
| v5-main-t4 | 25 of 25 | 7 | 196,600 | 3,521 | 36 s | $0.12 |

By task:

| Task | Framework | Passed | Turns | Tokens | Output tokens | Time | Cost per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | v5-main | 5 of 5 | 8 | 236,661 | 4,278 | 50 s | $0.15 |
| build-admin-delete | v5-main-t1 | 5 of 5 | 4 | 115,597 | 3,283 | 31 s | $0.12 |
| build-admin-delete | v5-main-t2 | 5 of 5 | 9 | 267,751 | 4,873 | 58 s | $0.15 |
| build-admin-delete | v5-main-t3 | 5 of 5 | 7 | 203,467 | 3,871 | 44 s | $0.13 |
| build-admin-delete | v5-main-t4 | 5 of 5 | 6 | 175,935 | 3,705 | 41 s | $0.13 |
| build-api-key-guard | v5-main | 5 of 5 | 8 | 238,839 | 4,004 | 41 s | $0.14 |
| build-api-key-guard | v5-main-t1 | 5 of 5 | 8 | 240,611 | 3,955 | 42 s | $0.15 |
| build-api-key-guard | v5-main-t2 | 5 of 5 | 10 | 276,472 | 4,055 | 50 s | $0.15 |
| build-api-key-guard | v5-main-t3 | 5 of 5 | 8 | 234,523 | 3,580 | 39 s | $0.14 |
| build-api-key-guard | v5-main-t4 | 5 of 5 | 8 | 244,418 | 3,863 | 46 s | $0.15 |
| build-audit-log | v5-main | 5 of 5 | 4 | 111,877 | 2,240 | 25 s | $0.10 |
| build-audit-log | v5-main-t1 | 5 of 5 | 4 | 112,035 | 2,140 | 23 s | $0.10 |
| build-audit-log | v5-main-t2 | 5 of 5 | 5 | 133,980 | 2,189 | 28 s | $0.09 |
| build-audit-log | v5-main-t3 | 5 of 5 | 4 | 110,895 | 2,091 | 26 s | $0.09 |
| build-audit-log | v5-main-t4 | 5 of 5 | 4 | 110,351 | 2,170 | 23 s | $0.10 |
| build-orders | v5-main | 5 of 5 | 7 | 207,023 | 3,983 | 37 s | $0.13 |
| build-orders | v5-main-t1 | 5 of 5 | 6 | 174,009 | 3,318 | 32 s | $0.13 |
| build-orders | v5-main-t2 | 5 of 5 | 6 | 173,749 | 3,692 | 34 s | $0.13 |
| build-orders | v5-main-t3 | 5 of 5 | 6 | 172,727 | 3,905 | 35 s | $0.13 |
| build-orders | v5-main-t4 | 5 of 5 | 7 | 200,375 | 3,521 | 36 s | $0.13 |
| build-update-endpoint | v5-main | 5 of 5 | 5 | 139,555 | 2,242 | 26 s | $0.10 |
| build-update-endpoint | v5-main-t1 | 5 of 5 | 6 | 167,239 | 2,233 | 26 s | $0.10 |
| build-update-endpoint | v5-main-t2 | 5 of 5 | 5 | 140,169 | 2,551 | 29 s | $0.10 |
| build-update-endpoint | v5-main-t3 | 5 of 5 | 7 | 193,947 | 2,606 | 42 s | $0.11 |
| build-update-endpoint | v5-main-t4 | 5 of 5 | 5 | 141,020 | 2,710 | 32 s | $0.11 |

Variants against their baseline. Turns are listed run by run, in the order they ran; tokens are medians and costs are means. A variant is kept if a whole round takes it fewer turns with ranges that do not overlap, or if its median is lower on 4 of 5 tasks. Both need 5 runs of each task.

Series `v5-t1-t4`:

### v5-main-t1 against v5-main

| Task | Turns, baseline | Turns, variant | Ranges | Tokens, baseline | Tokens, variant | Cost, baseline | Cost, variant | Passed, baseline | Passed, variant |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | 8, 10, 5, 14, 6 (5–14, median 8) | 6, 4, 7, 4, 4 (4–7, median 4) | overlap | 236,661 | 115,597 | $0.147 | $0.120 | 5 of 5 | 5 of 5 |
| build-api-key-guard | 8, 9, 8, 7, 5 (5–9, median 8) | 7, 10, 8, 10, 8 (7–10, median 8) | overlap | 238,839 | 240,611 | $0.139 | $0.147 | 5 of 5 | 5 of 5 |
| build-audit-log | 5, 4, 4, 4, 5 (4–5, median 4) | 4, 7, 4, 4, 4 (4–7, median 4) | overlap | 111,877 | 112,035 | $0.096 | $0.099 | 5 of 5 | 5 of 5 |
| build-orders | 8, 6, 5, 7, 9 (5–9, median 7) | 6, 7, 7, 6, 6 (6–7, median 6) | overlap | 207,023 | 174,009 | $0.132 | $0.125 | 5 of 5 | 5 of 5 |
| build-update-endpoint | 5, 5, 4, 7, 5 (4–7, median 5) | 7, 6, 3, 4, 6 (3–7, median 6) | overlap | 139,555 | 167,239 | $0.098 | $0.101 | 5 of 5 | 5 of 5 |
| **A whole round** | 34, 34, 26, 39, 30 (26–39, median 34) | 30, 34, 29, 28, 28 (28–34, median 29) | overlap | 982,944 | 844,409 | $0.611 | $0.592 | 25 of 25 | 25 of 25 |

**Do not keep:** it wins on 2 of 5 tasks, and a round takes 28–34 turns against 26–39, ranges that overlap.

### v5-main-t2 against v5-main

| Task | Turns, baseline | Turns, variant | Ranges | Tokens, baseline | Tokens, variant | Cost, baseline | Cost, variant | Passed, baseline | Passed, variant |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | 8, 10, 5, 14, 6 (5–14, median 8) | 8, 8, 9, 10, 9 (8–10, median 9) | overlap | 236,661 | 267,751 | $0.147 | $0.153 | 5 of 5 | 5 of 5 |
| build-api-key-guard | 8, 9, 8, 7, 5 (5–9, median 8) | 10, 7, 10, 7, 11 (7–11, median 10) | overlap | 238,839 | 276,472 | $0.139 | $0.151 | 5 of 5 | 5 of 5 |
| build-audit-log | 5, 4, 4, 4, 5 (4–5, median 4) | 3, 4, 5, 5, 6 (3–6, median 5) | overlap | 111,877 | 133,980 | $0.096 | $0.094 | 5 of 5 | 5 of 5 |
| build-orders | 8, 6, 5, 7, 9 (5–9, median 7) | 5, 6, 6, 11, 6 (5–11, median 6) | overlap | 207,023 | 173,749 | $0.132 | $0.133 | 5 of 5 | 5 of 5 |
| build-update-endpoint | 5, 5, 4, 7, 5 (4–7, median 5) | 5, 5, 4, 5, 10 (4–10, median 5) | overlap | 139,555 | 140,169 | $0.098 | $0.104 | 5 of 5 | 5 of 5 |
| **A whole round** | 34, 34, 26, 39, 30 (26–39, median 34) | 31, 30, 34, 38, 42 (30–42, median 34) | overlap | 982,944 | 970,427 | $0.611 | $0.635 | 25 of 25 | 25 of 25 |

**Do not keep:** it wins on 1 of 5 tasks, and a round takes 30–42 turns against 26–39, ranges that overlap.

### v5-main-t3 against v5-main

| Task | Turns, baseline | Turns, variant | Ranges | Tokens, baseline | Tokens, variant | Cost, baseline | Cost, variant | Passed, baseline | Passed, variant |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | 8, 10, 5, 14, 6 (5–14, median 8) | 7, 6, 6, 8, 7 (6–8, median 7) | overlap | 236,661 | 203,467 | $0.147 | $0.132 | 5 of 5 | 5 of 5 |
| build-api-key-guard | 8, 9, 8, 7, 5 (5–9, median 8) | 8, 8, 7, 10, 6 (6–10, median 8) | overlap | 238,839 | 234,523 | $0.139 | $0.137 | 5 of 5 | 5 of 5 |
| build-audit-log | 5, 4, 4, 4, 5 (4–5, median 4) | 6, 4, 4, 4, 4 (4–6, median 4) | overlap | 111,877 | 110,895 | $0.096 | $0.095 | 5 of 5 | 5 of 5 |
| build-orders | 8, 6, 5, 7, 9 (5–9, median 7) | 7, 5, 10, 6, 4 (4–10, median 6) | overlap | 207,023 | 172,727 | $0.132 | $0.133 | 5 of 5 | 5 of 5 |
| build-update-endpoint | 5, 5, 4, 7, 5 (4–7, median 5) | 5, 7, 7, 5, 7 (5–7, median 7) | overlap | 139,555 | 193,947 | $0.098 | $0.113 | 5 of 5 | 5 of 5 |
| **A whole round** | 34, 34, 26, 39, 30 (26–39, median 34) | 33, 30, 34, 33, 28 (28–34, median 33) | overlap | 982,944 | 950,556 | $0.611 | $0.609 | 25 of 25 | 25 of 25 |

**Do not keep:** it wins on 2 of 5 tasks, and a round takes 28–34 turns against 26–39, ranges that overlap.

### v5-main-t4 against v5-main

| Task | Turns, baseline | Turns, variant | Ranges | Tokens, baseline | Tokens, variant | Cost, baseline | Cost, variant | Passed, baseline | Passed, variant |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | 8, 10, 5, 14, 6 (5–14, median 8) | 6, 6, 5, 8, 7 (5–8, median 6) | overlap | 236,661 | 175,935 | $0.147 | $0.127 | 5 of 5 | 5 of 5 |
| build-api-key-guard | 8, 9, 8, 7, 5 (5–9, median 8) | 8, 7, 7, 9, 9 (7–9, median 8) | overlap | 238,839 | 244,418 | $0.139 | $0.147 | 5 of 5 | 5 of 5 |
| build-audit-log | 5, 4, 4, 4, 5 (4–5, median 4) | 4, 4, 4, 5, 8 (4–8, median 4) | overlap | 111,877 | 110,351 | $0.096 | $0.099 | 5 of 5 | 5 of 5 |
| build-orders | 8, 6, 5, 7, 9 (5–9, median 7) | 6, 7, 5, 7, 7 (5–7, median 7) | overlap | 207,023 | 200,375 | $0.132 | $0.125 | 5 of 5 | 5 of 5 |
| build-update-endpoint | 5, 5, 4, 7, 5 (4–7, median 5) | 9, 4, 4, 5, 7 (4–9, median 5) | overlap | 139,555 | 141,020 | $0.098 | $0.113 | 5 of 5 | 5 of 5 |
| **A whole round** | 34, 34, 26, 39, 30 (26–39, median 34) | 33, 28, 25, 34, 38 (25–38, median 33) | overlap | 982,944 | 970,244 | $0.611 | $0.611 | 25 of 25 | 25 of 25 |

**Do not keep:** it wins on 1 of 5 tasks, and a round takes 25–38 turns against 26–39, ranges that overlap.

What the agent did, by task. Requests to the model, calls of each tool and failed calls are medians over the runs; commands are counted over all of them.

| Task | Framework | Runs | Requests | Read | Edit | Write | Bash | Grep | Glob | bash | Failed | Most common Bash commands |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| build-admin-delete | v5-main | 5 | 8 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 0 | `cat` ×38, `grep` ×15, `sed` ×13 |
| build-admin-delete | v5-main-t1 | 5 | 4 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | `cat` ×35, `ls` ×6, `git ls-files` ×5 |
| build-admin-delete | v5-main-t2 | 5 | 9 | 0 | 0 | 0 | 8 | 0 | 0 | 0 | 0 | `cat` ×31, `grep` ×20, `ls` ×10 |
| build-admin-delete | v5-main-t3 | 5 | 7 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 1 | `cat` ×40, `ls` ×13, `npm run check` ×6 |
| build-admin-delete | v5-main-t4 | 5 | 6 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | `cat` ×30, `ls` ×10, `sed` ×9 |
| build-api-key-guard | v5-main | 5 | 8 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 1 | `cat` ×38, `grep` ×14, `ls` ×9 |
| build-api-key-guard | v5-main-t1 | 5 | 8 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 1 | `cat` ×42, `ls` ×18, `grep` ×16 |
| build-api-key-guard | v5-main-t2 | 5 | 9 | 0 | 0 | 0 | 8 | 0 | 0 | 0 | 1 | `cat` ×31, `grep` ×22, `ls` ×15 |
| build-api-key-guard | v5-main-t3 | 5 | 8 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 1 | `cat` ×32, `ls` ×17, `grep` ×14 |
| build-api-key-guard | v5-main-t4 | 5 | 8 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 1 | `cat` ×37, `ls` ×14, `grep` ×13 |
| build-audit-log | v5-main | 5 | 4 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | `cat` ×27, `curl` ×9, `sleep` ×6 |
| build-audit-log | v5-main-t1 | 5 | 4 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | `cat` ×27, `curl` ×6, `git ls-files` ×5 |
| build-audit-log | v5-main-t2 | 5 | 5 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | `cat` ×26, `curl` ×8, `echo` ×5 |
| build-audit-log | v5-main-t3 | 5 | 4 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | `cat` ×28, `curl` ×8, `echo` ×6 |
| build-audit-log | v5-main-t4 | 5 | 4 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | `cat` ×29, `curl` ×13, `sleep` ×9 |
| build-orders | v5-main | 5 | 7 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | `cat` ×27, `curl` ×12, `grep` ×9 |
| build-orders | v5-main-t1 | 5 | 6 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | `cat` ×30, `grep` ×10, `curl` ×8 |
| build-orders | v5-main-t2 | 5 | 6 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | `cat` ×27, `grep` ×16, `c` ×6 |
| build-orders | v5-main-t3 | 5 | 6 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 | `cat` ×29, `curl` ×11, `grep` ×6 |
| build-orders | v5-main-t4 | 5 | 7 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | `cat` ×28, `grep` ×9, `curl` ×7 |
| build-update-endpoint | v5-main | 5 | 5 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | `cat` ×17, `curl` ×5, `ls` ×5 |
| build-update-endpoint | v5-main-t1 | 5 | 6 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | `cat` ×24, `ls` ×15, `python3` ×5 |
| build-update-endpoint | v5-main-t2 | 5 | 5 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | `cat` ×24, `echo` ×8, `ls` ×8 |
| build-update-endpoint | v5-main-t3 | 5 | 7 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | `cat` ×23, `sleep` ×10, `ls` ×7 |
| build-update-endpoint | v5-main-t4 | 5 | 5 | 0 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | `cat` ×19, `ls` ×9, `sleep` ×8 |

Tokens are everything the model read and wrote in the run, cached input included. Turns are counted by the agent itself, so they compare across frameworks for one agent and not across agents.
