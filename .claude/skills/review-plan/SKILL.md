---
name: review-plan
description: Review/debate plans before implementation with an external reviewer model (Codex CLI by default; Claude Code or Antigravity on request). Can run in plan mode — debates the plan and edits the plan file to fix accepted issues.
---

# Plan Review

## Purpose
Adversarially review a plan before implementation to **maximize its chance of achieving the stated target**: achievability, technology or capability claims that do not hold, logic and design flaws, missing steps, and places where the plan patches around a problem that an established standard solves better. Additions are proposed only when the target needs them.

## When to Use
After creating a plan, before implementing code. Requires a Markdown plan file with headings.

## Inputs
- **Plan path**: the user's (it may be outside the repository, such as a client's plan-mode file), else a single `*-plan.md` in the repo (`ls *plan*.md`, `find ./docs -maxdepth 3 -name "*plan*.md"`). Ask if several or none.
- Round 1 placeholders: `PLAN_PATH` (absolute), `USER_REQUEST` (original request plus the user's latest decisions), `SESSION_CONTEXT` (only what the reviewer cannot read in the plan or the repository: decisions and constraints from the conversation; where real samples live when the work parses, limits or guards input).
- Reply placeholders: `PLAN_PATH`, `SESSION_CONTEXT`, `FIXED_ITEMS`, `DISPUTED_ITEMS`.
- Skill `review-plan`, no mode.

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

## Handling findings (`next: respond`)
The reviewer's verdict decides the end: `APPROVE` or stalemate gives `next: done`. Otherwise classify every `review.blocks[]` issue, using this source-of-truth order: the user's latest decision, the original request and approved plan/target, verified repository constraints, the work under review, then the reviewer.

- **ACCEPT** a real defect or an unacceptable deviation from the approved target. Fix the root cause and verify the fix.
- **DISPUTE** with concrete evidence (request, plan, code, test): style preference, optional polish, speculative infrastructure, unrelated cleanup, and by default a request to add a limit (cap, max, timeout, truncation) that names no concrete resource at risk and no realistic failure. A finding about an ungrounded, over-restrictive or silently failing decision point (regex, parser, detector, guard, bound, default, fallback) is disputed only with a rerun on grounded inputs (real samples, specification examples or the stated domain), the command and its output, never by argument alone.
- **plan-gap**: the approved plan itself causes a bug, a performance loss, or a real risk that only showed up now, or a proposal outside the plan (another design, technology, feature, or a change to a fixed decision), from the reviewer or from you, holds up on its merits. Judge such a proposal on its merits, never by the plan's silence alone: if it is unsound, DISPUTE it with that evidence. Do not apply a plan change on your own. Present it to the user as a plan-change proposal: context, problem, options with cost, risk and reversibility, recommendation with benefit and harm, and what happens next if accepted. If the user agrees, record the change and its date in the plan; no new plan review is needed.
- **USER DECISION**: a valid finding whose fix would materially change user-visible behavior, scope, API, schema, persistence, compatibility, dependencies, or architecture. Finish the other fixes, then ask one decision at a time in the same five-part form, and wait for the answer before changing anything for it.

Fixing accepted issues, whether the fix is the reviewer's suggestion or your own:
- Judge the fix against the original target, not the finding's wording. Afterwards the work must still meet the request and the approved plan: its acceptance criteria, fixed decisions, and limits. A fix that would change the target is a plan-gap or USER DECISION, not a fix.
- The suggested fix is advisory. When the problem is real but the suggestion does not fit, fix it your own way and say how in `FIXED_ITEMS`; DISPUTE only a problem that is not real.
- A fix for a decision point is checked against all the grounded samples, not only the counter-example the reviewer gave.
- Change only what the defect needs. Do not widen a contract, loosen a check, add a limit, or refactor nearby code in passing.
- Most issues raised after the first round are bugs introduced by the previous round's fixes. Before replying, check everything each fix touches: what depends on the changed part (callers, other phases or sections), other places with the same pattern (fix the same defect there too), and the error and state paths it alters. Then rerun the affected verification.

Then reply with the rebuttal placeholders, even when everything was fixed: `FIXED_ITEMS` (one line per issue: `ISSUE-N: <title> — fixed in <file>:<line>`) and `DISPUTED_ITEMS` (`ISSUE-N: <title> — <evidence>`, or `None — all issues addressed`). The reviewer re-verifies and may raise new issues. There is no round cap.

For this skill, ACCEPT means editing the plan file so it reaches the user's existing target. A change of target, scope, acceptance criteria or architecture direction is a USER DECISION. A standards-based restructuring the plan proposes is not over-engineering when it has evidence (source, spike, breaking scope, migration cost); judge the evidence, and treat "too big a redesign" alone as no reason to reject it.

## Completion
APPROVE: if the plan has a `Plan Review` section (loop-plan), set it to `APPROVE (review-plan <session id>, <date>)`; do not add one to other plans. Stalemate: present the deadlocked issues and ask the user. Report rounds, verdict, issues found/fixed/disputed, user decisions, plan edits, and remaining risks.

## Rules
- In plan mode, stay in plan mode; the debate takes priority.
- Do not implement code. Never claim approval without `VERDICT: APPROVE` from the reviewer or an explicit user approval.
- Never hide a review-originated expansion inside a fix, test step, assumption, or rebuttal.
