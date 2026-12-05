---
name: review-pr
description: Review someone else's pull request or branch with an external reviewer model (Codex CLI by default; Claude Code or Antigravity on request) as a peer: both review independently, debate the differences, and produce one consolidated review with a merge recommendation. No code changes.
---

# PR Review

## Purpose
Review a pull request you did not write: does it do what it claims, is it correct and safe, does it follow the project's rules, and is it ready to merge. You and the reviewer review independently, then reconcile into one review. Nothing in the project is edited or committed.

## When to Use
A PR or branch written by someone else (a teammate, a contributor, another agent session). For your own work, including your own PR before merge, use `review-impl` in branch mode: it fixes what it finds.

## Inputs
- **The PR.** GitHub: `gh pr view <n> --json number,url,title,body,baseRefName,headRefOid,commits,files` and `gh pr view <n> --comments` (decisions already made in review). Fetch the head without checking it out: `git fetch origin <baseRefName> pull/<n>/head`. A plain branch: its name, and the base it merges into.
- `BASE_BRANCH`: the base it merges into (e.g. `origin/main`). `HEAD_REF`: the PR head as a SHA (`headRefOid`, or `git rev-parse <branch>`), so every round reviews the same version even if the author pushes meanwhile. Validate both with `git rev-parse --verify <ref>^{commit}`.
- **Running the code.** When the review needs tests or a build, create a detached worktree outside the repository (`git worktree add --detach "$(mktemp -d)/pr" <HEAD_REF>`), name it in `SESSION_CONTEXT`, and remove it with `git worktree remove` when the review ends.
- Round 1 placeholders: `PR_TITLE`, `PR_DESCRIPTION` (body, plus linked issues), `BASE_BRANCH`, `HEAD_REF`, `USER_REQUEST` (what the user wants from this review), `SESSION_CONTEXT` (review discussion and decisions, worktree path).
- Reply placeholders: `SESSION_CONTEXT`, `BASE_BRANCH`, `HEAD_REF`, `AGREED_POINTS`, `DISAGREED_POINTS`, `NEW_FINDINGS`, `CONTINUE_OR_CONSENSUS_OR_STALEMATE`.
- Skill `review-pr`, no mode.

## Running the review
The runner keeps all session state; you supply content and follow `next`.

- **Tools.** Use the MCP tools `review_begin`, `review_wait`, `review_reply`, `review_end` (server `cross-review`). Without them, or when the client refuses a call (for example in a restricted mode), run the same verbs through the CLI: `node ".claude/skills/cross-review/scripts/review-runner.js" begin|wait|reply|end ...` with the input in a file or on stdin (`--input -`); each prints JSON. Run every verb of one session from the same sandbox context: a process started outside a sandbox can look dead to a `wait` run inside one.
- **Input.** One markdown string with the template's placeholder values: `NAME: value` lines first (optionally between `---` lines), then one `## NAME` section per multi-line value. Omitted optional placeholders fall back to the template's defaults.
- **Start:** `review_begin {skill, mode?, input, working_dir, reviewer?, model?, effort?}` (CLI: `begin --skill <skill> [--mode <mode>] --input <file|-> --working-dir "$PWD" [--reviewer R] [--model M] [--effort E]`).
- **Reviewer, model and effort.** Pass `reviewer` (`codex`, `claude` for Claude Code, or `agy` for Antigravity), `model` or `effort` only when the user names one or the plan's review checkpoint does; otherwise omit them, without asking the user which reviewer to use, and the runner applies the dashboard settings (workspace, then global), else Codex with its default model and effort `high`. Do not pick a reviewer, model or effort from the size of the diff or the question. The session keeps its reviewer for every round; the runner remembers model and effort too, so pass them again only to change them.
- **Wait:** call `review_wait {session_dir}` (CLI: `wait <session_dir>`) until `next` is not `running`. Report the specific `activities` (e.g. "reviewer: reading src/auth.js"), never just "running".
- **Act on `next`:**
  - `respond` / `cross_check`: handle the round as described below, then `review_reply {session_dir, input}` and wait again.
  - `done`: the review reached its end (approved or stalemate). Call `review_end`, then report.
  - `ask_user`: the round has no verdict. Read `review.raw_markdown`, tell the user what the reviewer said, and ask how to proceed.
  - `stopped`: an error, stall, or timeout ended the round. Call `review_end` once (it only stops), report `next_reason` and any partial `review`, and do not start a replacement session on your own. When the reviewer had started (the result has a `thread_id`), the same session can continue with `review_reply`, which keeps the reviewer's context and costs less than starting over: tell the user, and resume it when they ask, for example after a new login or once quota returns. Fill that reply as for a normal round, keeping paths, branches, diff commands, and other scope values; add a note in `SESSION_CONTEXT` (`AGREED_POINTS` for review-think) that the previous turn was interrupted and ask the reviewer to finish it; finding and response lists are `None` unless something changed.
- `status: completed` means the reviewer finished its turn, not that the review is over; only `next` decides.
- **User authority.** The user's latest explicit instruction about running this review overrides this skill, this protocol, and the reviewer: continue, stop, skip, resume a stopped session, accept the current result as approved, change model or effort, or handle it some other way. Follow it as given rather than the default procedure; record an approval the user grants as the user's, not the reviewer's. It does not authorize product, API, schema, or compatibility changes the user did not ask for.

## Peer cross-analysis (`next: cross_check`)
The reviewer's verdict here is advisory; you decide when the debate ends, using this skill's exit rule.

1. **Information barrier.** Right after `review_begin`, work through the returned `analysis_prompt` on your own and finish your analysis before calling `review_wait` or reading any reviewer output.
2. When `next` is `cross_check`, compare your findings with the reviewer's: agreements, disagreements, points only one side raised, and same direction with different severity or depth.
3. If the exit rule is met, call `review_end {session_dir, outcome: "consensus"}`; if the same disagreements persist without new evidence, use `outcome: "stalemate"`. Otherwise `review_reply` with your agreements, disagreements (defended with evidence), and new points, and wait again. Concede a point only for evidence or an argument you had not weighed, and name it; the reviewer pushing back is not a reason.
4. `next: done` means the reviewer or the runner detected a stalemate: call `review_end {session_dir, outcome: "stalemate"}`, present the deadlocked points with your recommendation, and let the user decide.

For this skill:
- Write your FINDING-{N} entries as `analysis_prompt` describes to `<session_dir>/analysis.md` before your first `review_wait`.
- Compare them with the reviewer's `review.blocks[]`: map each FINDING to the ISSUE about the same problem, then list agreements, disagreements (whether it is real, its severity, whether it blocks), and points only one side raised. Verify a disputed point in the code before you argue it.
- **Exit rule:** consensus once both sides agree on every blocking finding; stalemate when the same disagreement repeats for two rounds.

## Completion
Lead with the merge recommendation: **request changes** if any agreed finding blocks merge, otherwise **approve** (with the non-blocking findings as comments); on a stalemate over a blocking point, present both sides and let the user decide. Then the blocking findings, the non-blocking ones, disagreements (point | you | reviewer), and what was not checked (tests not run, files skimmed). Draft the review as the user would post it: a summary plus one comment per finding at its `file:line`, in the PR's language. Write the report to `<session_dir>/summary.md`. Post to the PR (`gh pr review`, `gh api` for line comments) only when the user asks.

## Rules
- Never edit the project, commit, push, or check out the PR in the user's working tree.
- You and the reviewer are equal peers; the reviewer only reviews and never edits.
