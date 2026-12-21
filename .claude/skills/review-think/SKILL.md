---
name: review-think
description: Peer debate with an external reviewer model (Codex CLI by default; Claude Code or Antigravity on request) on any technical question. Both think independently, challenge each other, converge to consensus or explicit disagreement.
---

# Think About

## Purpose
Peer reasoning, not code review: you and the reviewer analyze a technical question independently, challenge each other, and converge to consensus or an explicit disagreement. Both sides may research, read code, run commands, and try things out to check a claim.

## When to Use
- Decisions and tradeoffs: architecture, technology choice, design, approach.
- Investigations: why something fails, how a system behaves, whether a design holds up, what a change would break.
- Any reasoning you want challenged before acting on it.

Not for reviewing a written plan (`review-plan`), uncommitted changes, commits, or a branch (`review-impl`), or a PR (`review-pr`). When the request is one of those, say so and use that skill unless the user wants a debate.

## Sharpen the question first
Turn the request into a question with a clear decision or target, the context it depends on (stack, constraints, what was tried), and what a useful answer looks like. Infer missing context from the conversation and, when needed, the repository; list ambiguous signals instead of picking one. Do not ask the user to confirm the rewrite; ask only when the target cannot be inferred at all. Show `Sharpened question: "…"` in the user's language as you start. That text becomes `QUESTION`.

## Inputs
- Round 1 placeholders: `QUESTION`, `PROJECT_CONTEXT`, `RELEVANT_FILES`, `CONSTRAINTS`.
- Reply placeholders: `AGREED_POINTS`, `DISAGREED_POINTS`, `NEW_PERSPECTIVES`, `CONTINUE_OR_CONSENSUS_OR_STALEMATE`.
- Skill `review-think`, no mode. The reviewer runs with full access (web, commands, scratch files outside the project); it must not change project files.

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
- Write your independent analysis to `<session_dir>/analysis.md` before your first `review_wait`; the debate compares against that file.
- Your analysis may use web search, documentation tools, code reading, and experiments. Compare your `Position` with the reviewer's `review.position`, then `insights`, `considerations`, `recommendations` and `sources` (fallback `review.raw_markdown`), classifying genuine agreement, genuine disagreement, insights only you or only the reviewer raised, and same direction with different depth; cross-check sources and evidence.
- **Exit rule:** consensus once no significant disagreement remains; stalemate when the same disagreements repeat for two rounds. A point one side gave up without new evidence or argument is not consensus; restate it as a disagreement.

## Completion
Lead with the answer: your recommendation for the user's situation, confidence, and why. Then consensus points, remaining disagreements (point | you | reviewer), positions either side changed and the evidence that changed them, open questions, and consolidated sources. On stalemate, recommend which side to favor and ask the user. Write the same report to `<session_dir>/summary.md`.

## Rules
- You and the reviewer are analytical peers; the user's operational decisions control the debate.
- The reviewer must not modify project files. Claims carry their evidence: a URL, `file:line`, or a command and its result; separate facts from opinions.
