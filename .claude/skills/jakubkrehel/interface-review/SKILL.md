---
name: interface-review
description: Reviews a code change (uncommitted work, current branch, or a PR) for UI/UX regressions and gaps across accessibility, typography, layout, color, and writing — rather than auditing the whole screen.
---

# Change review

Reviews a *change*, not the whole codebase. The question being answered is "did this change make the interface worse or leave it incomplete?" — not "what's wrong with this page in general."

## Scope

Resolve what changed first:
1. If there are commits ahead of the base branch, diff against `git merge-base origin/<default-branch> HEAD`, plus any uncommitted changes.
2. Otherwise, if the working tree is dirty, review the uncommitted changes.
3. If neither, there's no change to review — say so rather than inventing one (don't silently fall back to reviewing the last commit, which may be someone else's work).

Exclude lockfiles, snapshots, generated output, and vendored code from the review, and name what was excluded.

## Read both sides of the diff

Regressions are invisible if you only read the added (`+`) lines. Read the removed (`-`) side too, watching for:
- a removed `aria-label`, `alt`, or focus-handling attribute
- a removed loading/empty/error state
- a removed responsive class (`truncate`, breakpoint variant)
- text or copy that got dropped without a replacement

A removal is only a regression when nothing in the change replaces it.

## A diff is not a surface

A changed shared component or design token affects every place that imports it, not just the file that changed. Expand review to the direct importers/consumers of anything shared (a component, a Tailwind config token, a shared hook) — check at most a handful of the most relevant consumers and say how many were not checked.

## Classify every finding

- **Introduced** — the change created this problem.
- **Regression** — the change weakened something that was previously correct/present.
- **Pre-existing** — present in the touched code but not caused by this change. Report at most a few of these, clearly separated, and never let them affect the overall verdict.

## Hold the change to its stated intent

Read the PR/commit description and check whether the change is complete relative to what it claims:
- A new variant/size/theme applied to some states but not all (hover, focus, active, disabled, loading).
- A new interactive element added without the states its siblings already have (aria-label, focus ring, empty/loading/error state).
- A control added to one page but not the sibling pages that already carry its peers (drifts from the sitewide pattern).

## Output format

1. **Scope** — what was diffed, file count, exclusions.
2. **Findings table** — Severity (HIGH/MEDIUM/LOW) | Domain (Accessibility/Typography/Layout/Color/Writing) | Status (Introduced/Regression) | Location (`file:line`) | Issue | Fix. Omit the table if there are none, and state "No actionable interface findings in this change."
3. **Pre-existing findings** (optional, capped, clearly separated from the verdict).
4. **Verdict** — `Block` if any HIGH remains, `Approve` otherwise.

Never mutate the working tree to do this review (no checkout/stash of someone else's branch). Correctness, tests, and security are out of scope — name the concern once and point at the project's normal code review instead of duplicating it here.
