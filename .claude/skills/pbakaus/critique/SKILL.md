# Design Critique

Evaluate an interface like a design director, using Nielsen's heuristics, cognitive load analysis, and persona-based walkthroughs. Produce a structured report with prioritized issues, then ask the user what to tackle first.

## Design Health Score

Score Nielsen's 10 heuristics 0-4 each (40 total). Be honest: a 4 means genuinely excellent; most real interfaces score 20-32.

| # | Heuristic | What to check |
|---|-----------|----------------|
| 1 | Visibility of System Status | Loading indicators, action confirmations, progress, current location, inline validation |
| 2 | Match Between System and Real World | Familiar terminology, logical order, recognizable icons, domain-appropriate language |
| 3 | User Control and Freedom | Undo/redo, cancel buttons, clear back navigation, easy filter/selection clearing |
| 4 | Consistency and Standards | Same terminology and results everywhere, platform conventions, visual/interaction consistency |
| 5 | Error Prevention | Confirmation before destructive actions, input constraints, smart defaults, autosave |
| 6 | Recognition Rather Than Recall | Visible options, contextual help, autocomplete, labeled icons |
| 7 | Flexibility and Efficiency | Keyboard shortcuts, customization, bulk actions, power-user features |
| 8 | Aesthetic and Minimalist Design | Only necessary info visible, clear hierarchy, no decorative clutter |
| 9 | Error Recovery | Plain-language errors, specific problem identification, actionable recovery, non-blocking |
| 10 | Help and Documentation | Searchable/contextual help, task-focused, concise |

Score bands: 36-40 Excellent · 28-35 Good · 20-27 Acceptable · 12-19 Poor · 0-11 Critical.

Heuristics 7 and 10 may be scored `n/a` on pure marketing/portfolio surfaces; renormalize the total to the applicable max when so.

## Cognitive Load Checklist

Evaluate against these 8 items (0-1 fail = low load/good, 2-3 = moderate, 4+ = critical):
- Single focus: can the user complete the primary task without distraction?
- Chunking: is info in digestible groups (≤4 items per group)?
- Grouping: are related items visually grouped (proximity, borders, shared background)?
- Visual hierarchy: is the most important thing immediately obvious?
- One thing at a time: one decision before the next, not simultaneous?
- Minimal choices: ≤4 visible options at any decision point?
- Working memory: does the user need to remember info from a prior screen?
- Progressive disclosure: is complexity revealed only when needed?

Working memory rule: humans hold ≤4 items at once. 5-7 is pushing it; 8+ is overload.

## Persona Walkthrough

Pick 2-3 relevant personas and walk the primary task through their eyes:

- **Alex (Power User)** — expects keyboard shortcuts, bulk actions, hates forced onboarding/slow animations.
- **Jordan (First-Timer)** — needs obvious first action, labeled icons, no jargon, visible help.
- **Sam (Accessibility-Dependent)** — keyboard-only, screen reader, needs visible focus, 4.5:1 contrast, no color-only meaning.
- **Riley (Stress Tester)** — probes empty/edge states, refresh mid-flow, unexpected input, silent failures.
- **Casey (Distracted Mobile User)** — one-handed thumb zone, state persistence across interruptions, ≥44px touch targets.

Report specific red flags per persona (exact elements/interactions that fail), not generic descriptions.

## Report structure

1. **Design Health Score** table (heuristics above)
2. **Overall Impression** — what works, what doesn't, single biggest opportunity
3. **What's Working** — 2-3 specifics
4. **Priority Issues** — 3-5 most impactful, each tagged P0-P3:
   - P0 Blocking, P1 Major (fix before release), P2 Minor (workaround exists), P3 Polish (nice-to-fix)
   - For each: **What**, **Why it matters**, **Fix**
5. **Persona Red Flags** — from the walkthrough above
6. **Minor Observations**
7. **Questions to the user** — 2-4 targeted questions tied to actual findings (priority direction, scope, constraints), each with 2-3 concrete options. Skip only when fewer than 3 Priority Issues were found.

Be direct and specific ("the submit button," not "some elements"). Don't soften criticism — developers need honest feedback to ship great design.
