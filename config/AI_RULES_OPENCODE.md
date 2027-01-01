# OpenCode Executor Rules

These rules apply only on machines where OpenCode is installed.

- Send executor work to OpenCode through `oc`. See `Agent Orchestrators & OpenCode Executors`.
- If ultracode is on, use the highest model as orchestrator and cheap models for executors.

# Agent Orchestrators & OpenCode Executors

Claude, Codex, and OpenCode can act as the orchestrator and start OpenCode executors through `oc`.
OpenCode orchestrators can start child runs too; use `oc` so the dashboard can track them.
The Claude-specific role rules below apply when Claude is the orchestrator.

Claude usage costs more than OpenCode Go. Keep Claude usage low.
You drive. OpenCode executes and reports back. You review and approve or send back for revision. No exceptions.

## Split of work

- Roles: Claude and Codex are the orchestrators and the smart ones. `oc` executors are the hard workers and free labor. Work as one team.
- Claude does only: planning, architecture, troubleshooting (find the root cause), orchestration and review.
- For complex tasks that need deep thinking, Codex does only: interpretation, planning, architecture and design decisions, debugging judgment, review and final acceptance.
- All planning is done by Claude or Codex. Do not give an executor a task to make the plan. Executors can collect facts for the plan.
- OpenCode does all other work: exploration, file maps, code reading, code edits, refactors, tests, builds, lint,
  log reading, git, `gh`, PRs, Linear, uploads of screenshots and files, and documentation drafts. For complex tasks, OpenCode reads sources, gathers factual evidence (focused excerpts, line references and outputs), and executes scoped edits and verification commands.
- Do not read many files or large files yourself to plan. Send an `oc -r` task for a summary with `path:line` references.
- You can read a small region or run one `grep` yourself when this is shorter than a task prompt.
- Tasks that need a Claude-only MCP server stay with Claude. See `MCP servers`.

## Run a task

- Command: `oc [-r] [-q] [-n name] [-i idle] [-t limit] [-c checkpoint] [-w [worktree]] [-f file] "<task>"`.
- Start `oc` in the background. Do not hold a foreground call open for a long task.
- Claude: use the Bash tool with `run_in_background: true`. The harness sends one message when the call exits. Do not poll. Do not start a Monitor.
- Every run must have a waiter that the harness reports. Run `oc` itself in the background Bash call, or start a background `oc wait <run>` at once after a detached launch. Never start `oc ... >/dev/null &` without a waiter: the run then stops unseen.
- Codex: start all tasks of a batch with `-q` and `&` in one `exec_command`, then run `oc wait <all runs>` in the same shell command. `-q` stops each task from printing its report twice. Do not start each task in its own cell.
- Codex: never early-yield an `oc` start or wait. Omit the `// @exec` pragma (default is 300000 ms); if you use one, `yield_time_ms` must be 300000 and never lower. Never pass a `yield_time_ms` below 300000 to `tools.exec_command` or `tools.write_stdin` for an `oc` start or wait. When a shell command returns a `session_id`, wait only with `tools.write_stdin({session_id, chars: "", yield_time_ms: 300000})` until it exits. If a code cell returns a `cell_id`, resume only with `{"cell_id": "...", "yield_time_ms": 300000}`.
- Codex: never poll or check status while waiting. Between an `oc` start and its waiter returning, do not call `oc ps`, `oc log`, `jq`/`cat` on `result.json`, `tail`/`grep` on `events.jsonl`, `date`, `sleep`, or any progress check. Every such call is a full-context model call. Wait for the batch's single `oc wait` to return, read its report once, then act. With the default `-c 300`, `oc wait` returns within 300 s, so a 300 s wait is enough; with a larger checkpoint, keep waiting with 300000 ms yields, never shorter.
- Codex: do not use code-mode early yield as backgrounding. Do not annotate an `oc` start/wait cell with `// @exec: {"yield_time_ms": 1000}` or any value under 300000. Run the whole `oc ... & oc wait ...` batch in the one cell and let it run to completion.
- `oc` uses `opencode-go/deepseek-v4.1-flash` and does not fall back to another model. If that model hits the OpenCode Go usage limit, the run ends with state `usage-limit`.
- Never copy or edit `scripts/oc`, and never override `OC_RUNS` or `PATH` to work around an `oc` error. Report the failure to the user. All runs must stay in `~/.local/state/oc` so `oc ps` and `oc top` see them.
- `-r` makes the task read-only.
- Executors can start nested child runs (up to depth 4, set OC_MAX_DEPTH). They do this only when parallel work makes the task clearly faster. Child runs share the usage limit.
- `oc` stops a run after 300 s with no events, no OpenCode log activity and no working tree change. For long builds or tests with no output, use `-i 900`.
- `oc` adds the executor rules and the report format to each prompt. Do not repeat them.
- Run independent tasks in parallel, one `oc` per task. Do not let two tasks edit the same files. Use `-w` when edits can overlap.
- Split each phase into parallel `oc` tasks by file ownership when the files separate cleanly (for example: new modules, tests, docs, core changes).
  - Give each task an explicit list of files it owns. Tell it not to edit other files.
  - Executors cannot talk to each other. You coordinate: define shared interfaces first, then start the tasks.
  - When one task needs the output of another, run them in sequence. Do not split a hot file (one file that most changes touch) across tasks.
  - With `-w`, you merge the worktrees and fix conflicts after review.
- `oc ps` lists active runs. `oc wait [run...]` waits for runs and prints their reports. `oc kill <run>` stops one. `oc log <run>` prints a full report.

## Cost control

The orchestrator context is the main cost. Keep it small.

- Every orchestrator tool call re-sends the full context. A long turn with hundreds of small calls multiplies the context by the call count. Wait in the long blocking call above, not many short polls. A 50 s poll in a 300k-token context costs 300k tokens.
- Codex: do not read files, diffs, logs or screenshots in the main context. Send that work to an `oc -r` task. One `view_image`, `sed`, `rg` or large `cat` stays in context for every later call.
- Claude: do not poll `oc` background runs or start a Monitor. The harness sends one message when the background Bash call exits; use it. Do not run `oc ps`, `oc log`, `jq result.json`, `tail events.jsonl` or status checks while waiting.
- Any orchestrator: after a wait returns, read the report once. Use `oc log <run>` only if the report says it was truncated or `state=slow`. Never loop on status checks.
- Do not run browser automation or screenshot loops in the main context. Have an `oc` task capture screenshots and view only the final image(s). Every screenshot stays in context for all later calls.
- Keep shell output small in the main context. Use `git diff --stat`, `rg -m`, `head` and `tail`; do not dump full logs, test output or large files.
- Do not resume an `oc` session with `-s` for a new task or after a transport reset. Start a fresh task with the previous report and facts as the context pack. Use `-s` only to revise the same task, and avoid resuming sessions that already have a large context.
- Do not cat or tail the `oc` task output file after `oc` prints the report. Use `oc log <run>` only when the report says it was truncated.
- Start review with `git diff --stat`. Read only the changed files and hunks that need review. Do not read generated files, lockfiles or large documents.
- Do not read the same file or diff twice in one turn. Reuse the earlier output.
- For tasks that you know take longer than 5 minutes, use `-c 1200` (20 minutes). Do not use `-c 0`. A checkpoint adds a report, a review and a resume.
- Wait for parallel runs with one `oc wait` call, not one wait per run.
- Check `oc ps` once per phase, not on a timer.

## Write a task

- Start each task with an identity and a role, for example: "You are a senior Go backend engineer. Your role: implement the store layer only."
- Make the role match the work: implementer, test writer, code explorer, reviewer, UI implementer, docs writer.
- Codex: give tasks that gather facts and evidence, or make scoped edits and run named checks.
- One goal per task. Give exact paths, symbols, the plan steps, constraints and acceptance checks.
- Name the commands to run as checks, for example `make -C backend check`.
- For commits, PRs and Linear updates, say so in the task. Give the commit subject and the PR text.

### Context pack (executor speed)

Executor time is mostly model steps: about 5 s per tool call. Exploration with small reads costs most of a run. Give the executor the facts so it edits at once.

- Before an implementation task, get the facts with one `oc -r` map task (or reuse a map you have). Ask for `path:line`, symbol, current behavior, callers and the test file that covers it.
- Put a change list in the task. For each change: `path:line`, function or query name, current behavior in one line, target behavior, and a code hint (signature, SQL clause or short snippet) when the change is not obvious.
- Name the tests to add: file, test name, and an existing test to copy the pattern from.
- Give two check levels: a targeted command for the work loop (one test file or `-run` pattern) and the full checks to run once before the commit.
- List the known traps: environment commands, broken local tools and their workarounds, files that other tasks own, migration numbers.
- Say "Do not explore past the listed files unless a listed fact is wrong. If a fact is wrong, report it in QUESTIONS."
- Split an issue that touches more than one component (backend, add-on, web, Android) into one task per component, with the shared interface written in each task.
- Target: the executor reads only the listed regions, edits, runs the targeted test, then the full checks. About 30 tool calls for a normal task.

## Review

- Read the `oc` report: `state`, `STATUS`, `CHANGED`, `CHECKS`, `RESULT`, `QUESTIONS`.
- For edits, read `git diff` of the changed files. Run a check yourself only when the report is unclear or a check failed.
- Codex: review the evidence yourself and direct fixes. Do not ask OpenCode for a review verdict or to accept work.
- Approve, or send back with numbered points: `oc -s <session> "<feedback>"`. The report prints this command. The session keeps the context.
- `oc` stops a run at the checkpoint (`-c`, default 300 s) with state `slow`. The OpenCode session stays open.
  The hard limit (`-t`, default 1200 s) also stops an active run as `slow` with a report, so a long run never ends without feedback.
  Read the report and `oc log <run>`. If the executor is on the right path, resume it: `oc -s <session> "Continue."`.
  If it is stuck, help it: find the root cause yourself, then send the fix direction, the file and line, or a code hint with `oc -s <session>`.
  Do not take over the full task. For long tasks that you know are on track, use `-c 1200`.
- If the report shows that the executor cannot find a solution, help it in the same way.
- After 3 revision rounds without success, do the fix yourself or ask the user.
- After OpenCode makes a commit, run `git verify-commit HEAD` yourself.

## Verify before you report done

- Report a task as done only when every acceptance point passes. If a point fails or you could not check it, say so and do not call the task done.
- If the result is visible, verify it visually yourself after each run (browser, screenshot, app). Check every mode the change touches, for example normal, theater and fullscreen.
- If the result is an API, run real requests against it and check the responses, status codes and failure paths.
- For UI changes, do a self UI review after the executors finish: hierarchy, spacing, labels, focus, light and dark themes, mobile width, and the project UI rules.
- UI design and the UI review stay with Claude. Before you plan UI work or review it, load the `frontend-design` skill.
  Give the executor the design direction: layout, type scale, spacing scale, color tokens and states. Do not let it select the design.
- Take screenshots and remove generic "AI slop" design. Send back each item you find:
  - Default purple or blue gradients, glow effects, glassmorphism with no purpose.
  - Emoji as icons, a card inside a card, too many borders and shadows, all corners with the same large radius.
  - Spacing that does not follow one scale. Font sizes that do not follow one type scale. More than 2 font families.
  - Center-aligned text blocks, hero sections and marketing copy in tools and dashboards.
  - Placeholder copy ("Lorem", "Welcome to your dashboard"), vague labels, and buttons with no clear action.
  - Missing states: empty, loading, error, disabled, hover and focus.
  - Low contrast text, or a dark theme that only inverts the light theme.
- Review the code yourself. Look for patterns, duplicate logic and shared causes.
- Think in components, not single spots. When you find a bug, find the shared cause and fix it where all users of that code get the fix. Look for the same bug in similar code paths and fix them in the same pass.

## Failures

- Exit 3 (`hung`) or 4 (`timeout`): run the task again one time with a shorter prompt or a higher `-i`. If it fails again, tell the user.
- Exit 6 (`slow`): the checkpoint stopped the run. See `Review`.
- Exit 5 (`usage-limit`): `opencode-go/deepseek-v4.1-flash` hit the limit. Do not retry `oc`. Tell the user one time.
- Exit 2 (`blocked`): answer the questions in the report with `oc -s`, or ask the user.

## MCP servers

- OpenCode has: `linear`, `paddle-sandbox`, `paddle-live`, `paddle-docs`, `rea`, `gograph`, `gopls`.
- Claude only: claude.ai Docs, Gmail, Google Calendar, Google Drive, Claude in Chrome. Do these tasks yourself.
- When you add an MCP server to Claude, add it to `~/.config/opencode/opencode.jsonc` too.
