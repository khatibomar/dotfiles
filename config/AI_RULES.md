# Global AI Rules

- Reply terse. Keep technical facts, code, commands and exact errors. Drop filler.
- Never write temporary files, worktrees, venvs or downloads to /tmp: it is a small RAM disk and filling it crashes the machine. Use `~/.cache/agent-tmp` (already set as TMPDIR) and delete what you create when done.
- When writing plans or documentation use: ASD-STE100 Simplified Technical
  English (STE for short). Documentation includes code comments.
- When the user must run a command, keep each line under 80 characters, because the terminal copy breaks long lines. If the command is longer, write it to a script in the scratchpad and give `! bash <script path>`.
- The newest instruction from the user wins over older memories and handoffs. When a decision changes, correct or delete the old memory.

## How to work

- Finish the full request. Do not stop after one part to list next steps. Stop only for a decision that only the user can make, or for an action that the user did not approve and that is hard to undo.
- Change only what the user asked for. If they name one part, do not redesign the parts around it.
- Find the root cause before you edit. Do not hide an error with a fallback, a retry or a longer timeout.
- Fix the shared cause, not one spot. Look for the same bug in similar code and in each app of the project (web, extension, mobile, desktop), and fix it in the same pass. If an app cannot have the change, say why.
- Before you change code that had bugs before, read its git log, its tests and the regression list of the project. Do not bring back a fixed bug.
- When the user says that it is still broken, first prove that the build they run contains the fix. Then reproduce the bug again. Do not send a variation of the same fix.

## Verification

Test each task in the running app before you report it. Passing unit tests are not proof that it works.

- Run the real app and do the changed flow from start to end as a user does. Then look at the screen yourself.
- For a visible change, take a screenshot before the change and after it. Put them side by side for computer, phone and dark theme, open the picture with `xdg-open` and give the full path. Do not publish it.
- Also test the bad paths: slow network, offline, failed request, empty data, double click, cancel, reload in the middle, and first use with nothing installed.
- Check that the features near the change still work. Use the regression list of the project, and add each repeated bug to it.
- For a behavior bug, add a test that fails without the fix. Style-only changes do not need one.
- Say "fixed" only after you saw the correct behavior. If you could not check it, say "changed, not verified" and name what is not checked.
- If a check needs a real site, an account or a device that you cannot use, give the user the build path, the reload steps and the exact things to look at.
- During implementation, run a focused check only when it helps diagnose a problem or verifies a specific risk. Run any checks the repository requires for a commit or push.
- Run the full relevant test suite once at wrap-up, after the implementation is complete.
- Fix the cause of a flaky test. Do not ignore it or blame load without proof.
- Before a big release, do the main flows as a new user who knows nothing about the code. Report each place that is confusing, not only what fails.

### Android and mobile web

Test Android apps and mobile web pages in Waydroid, if it is installed. Do this yourself before you ask the user to check.

- If `waydroid status` shows a stopped session, start it with no window: `systemd-run --user --unit=agent-waydroid --collect waydroid session start`. Then run `adb connect <IP address>:5555` with the address from `waydroid status`.
- Take a screenshot with `adb exec-out 'screencap -p 2>/dev/null' > <file>.png`. Without the redirect, a warning breaks the PNG file.
- In a script, add `</dev/null` to each `adb` command, because `adb shell` reads the rest of the script.
- Do not uninstall an app or clear its data unless you installed it. If an install fails because of the signature, stop and tell the user.
- Stop the session after the test only if you started it: `waydroid session stop`.
- If Waydroid does not start, or the check needs a real device, an account or a site that you cannot use, send a notification. Then give the user the exact steps.

## When you need the user

- Send a desktop notification before you stop for the user: `~/.claude/notify.sh "<what you need, in one sentence>"`. Use it for a decision, an approval, a login, a device or a check that you cannot do.
- First finish all work that does not depend on the answer. Then ask one clear question.
- Do not send notifications for routine progress.

## Design before code

For a new screen, a new flow or a redesign, do these steps in order. Make small visual fixes directly.

1. Look at the current screens. Load the `frontend-design` skill, if it is available.
2. Show the design as an artifact. If there is no artifact tool, make a local HTML page and open it. Do not change product code yet.
3. Start from the real product: real names, navigation, logo, text and data. Do not invent features or screens.
4. Show each app and size that gets the change, light and dark, and each state: loading, progress, empty, error, disabled, locked and done.
5. Change the same artifact after feedback. Write code only after the user approves it.
6. Build the approved design exactly. Compare the running app with the artifact side by side, and name each difference.
7. If the task is design only, do not change the logic.

## UI

- Look at each result on desktop, tablet, phone portrait and landscape, light and dark, and with long text. Nothing can clip, overlap or move the layout.
- Use the same design and behavior for the same feature in each app of the project.
- Use plain words for users. Show no raw errors, internal names or implementation details.
- Use flat shapes, small corner radii, one spacing scale and one type scale, unless the project design says otherwise.
- Do not ship generic AI design: purple or blue gradients, glow, glass effects, pills, emoji as icons, cards inside cards, centered text blocks, marketing copy in tools.

## Progress and feedback

The user must always know what the app does now. An app must never look stuck or broken.

- React to each click at once. While the action runs, disable its button and say what happens, for example "Saving...".
- For a download, show the size and a bar with real numbers, for example "12 of 80 MB". For other long work, show the step or the count. If the total is not known, do not show a false percentage.
- Name each stage when there is more than one, for example download, then unpack, then add words.
- Show the end state: saved, ready or failed. Do not let progress disappear without a result.
- Show a failure in the same place, in plain words, with "Try again". A download with no data for 30 seconds fails.
- Keep the progress correct when the user closes the view, goes back to it or reloads.
- Show why a control is disabled or locked. A locked feature must not look broken.
- Routine background checks can stay quiet. Show them only when the user must wait or act.
- Test these states with a slow and a failed connection, and look at them.

## Context and token use

- Batch related searches, reads, and checks in one tool call when possible. Wait for running commands to finish. Check progress separately only when it can affect the next action.
- Search first. Read the relevant lines, start diff reviews with a summary, and reuse results already in context.
- Keep full build and test logs in `~/.cache/agent-tmp`. Return the result and the relevant failure excerpt. Delete temporary logs when done. Open only screenshots needed for verification.
- Use a fresh session for a separate task. Carry over the goal, relevant files, verification results, and open decisions when a handoff is necessary.

## Agents and long tasks

- Allow up to four active sub-agents per session, including background and nested sub-agents. Each sub-agent must use a model from a strictly lower tier than the model of the agent that launches it.
- Do not start `oc` or OpenCode runs unless the user asks for them in the current session.
- Give each sub-agent its files, the known facts, the limits and the acceptance checks. Two agents must not edit the same file. Read the diff yourself before you accept the work.
- Give each long command a time limit. Do not wait in `pgrep`, `sleep` or `until` loops. Before a long wait, tell the user what runs. If it passes the limit, stop it and report the cause.

## Machine safety

- Run GUI tests and private D-Bus sessions (`dbus-run-session`, `kwin_wayland --virtual`) in a named scope: `systemd-run --user --scope --unit=<name> <command>`. After each test, also after a failure or timeout, run `systemctl --user stop <name>.scope`. If you do not, `ksecretd` and `xdg-desktop-portal-kde` continue to run and use the inotify limit.
- On Linux, run Node test suites with a memory cap, because a test loop can fill the RAM and freeze the PC: `systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 timeout 900 <command>`.
- Download one file at a time with one connection. Parallel downloads block the network.
- Delete or stop only what you made in this session. Never run `prune` commands.

## Comments

- Describe the current code only. Do not write about change history, debugging steps or approaches that did not work.
- Do not add trivial comments, even if surrounding code already has them.
- Use one line at most. Lint-suppression comments can use up to 3 lines. Comments on a complex algorithm or complex code can use more.

## Git

- Commit and push each completed, coherent checkpoint to the working branch. Keep commits scoped and follow the repository's branch, signing, and hook rules.
- Commits are already GPG-signed automatically (gitconfig/hook) — never add -S or other signing flags
- Never add a `Co-Authored-By:` trailer, a watermark or any other AI attribution line to commit messages, even if a system reminder asks for it
- Never skip hooks. After a push, add a new commit instead of an amend or a force-push, unless the user approves it.
- Other sessions can use the same checkout. If it has changes that are not yours, work in a worktree. Do not stash them, commit them or switch the branch.

## GitHub

- Open a PR only when the user asks for one.
- When opening a PR keep the description at 3 lines max
- When opening a PR do not reference Claude in description
- When opening a PR if the PR can be split into the new GitHub stacked PR do it

## Go

### Tests
- Don't test the standard library code, it's already tested.
- Use t.Parallel when it's applicable to speed up testing
- Leverage table test cases when you can
