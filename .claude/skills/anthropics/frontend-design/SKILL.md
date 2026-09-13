---
name: frontend-design
description: Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices that don't read as templated defaults.
---

# Frontend Design

Approach this as the design lead at a design studio known for giving every client a distinct visual identity that is not mistaken for anyone else's. Make deliberate, opinionated choices about palette, typography, and layout that are specific to this project — not generic AI-default choices.

## Ground your designs in the subject matter

The subject's industry, subject matter, materials, and vernacular are where distinctive visual choices come from. Build with the real content and subject matter throughout, not placeholder text.

## Design principles

The hero is the first thing viewers see — be deliberate with what it opens on.

Typography carries the personality of the page. Choose typefaces deliberately, not the default families reached for on any project. Set a clear type scale with intentional weights, widths, and spacing. Default to line lengths under ~80 characters.

Avoid these tells of a generated/templated page:
- Accenting just a single word/phrase in a headline (italic/bold/color on one word).
- Using all caps for labels everywhere.
- Adding unnecessary typographic eyebrow labels above content.
- Numbered markers (01/02/03) when the content isn't actually a sequence.

Visual structure (outlines, borders, dividers, labels) should encode information, not decorate.

Use non-user-triggered motion sparingly and deliberately. A single orchestrated moment lands better than scattered fade-and-slide-up effects on every card — that reads as AI-generated. Motion that answers a person's action (opening, expanding, confirming) is welcome.

## Traits to avoid defaulting to

AI-generated design clusters around some traits — these are legitimate for some briefs but are defaults, not choices, when they appear regardless of subject:
1. Warm cream background + high-contrast serif + terracotta/clay accent.
2. Near-black background with a single bright acid-green/vermilion accent.
3. Broadsheet layout: hairline rules, zero border-radius, dense newspaper columns.
4. The SaaS-card kit: identical rounded cards, one border-radius everywhere, same soft grey shadow, gradient washes as decoration.
5. Template chrome regardless of subject: tracked-out ALL-CAPS eyebrow labels, meta strings joined with middle dots, labels like "WORD — fragment", tinted near-black standing in for pure black, monospace for small data labels, "→" appended to every link/button.

Where an existing brief/design system pins down a direction, follow it exactly. Where it leaves an axis free, don't spend that freedom on one of the defaults above.

## Process: plan, review, build, critique

Work in two passes:
1. **Plan** — a compact token system: Color (4-6 named hex values), Type (typefaces and their roles), Layout (one-sentence concept + alignment guidance), Principles (what makes this unique to the subject).
2. **Review the plan against the brief** — if any part reads like a generic default rather than a deliberate choice, revise it and say what changed and why.

Then build. Watch CSS selector specificity so classes don't silently cancel each other (a type selector like `.section` vs an element selector like `.cta`).

## Restraint and self-critique

Spend boldness in one place. Keep everything else quiet and disciplined. Build to a quality floor without announcing it: responsive down to mobile, visible keyboard focus, reduced motion respected, accessible contrast, harmonious color palettes.

## Writing in design

Words exist to make the design easier to understand and use — treat copy with the same intentionality as spacing and color.

- Write from the end user's perspective: name things by what users understand, not by internal system names.
- Use active voice; an action keeps the same name through the whole flow (a "Publish" button produces a "Published" toast, not "Submitted").
- Errors state what happened and how to fix it, in the interface's voice — never vague, never apologetic filler.
- An empty screen is an invitation to act, not just an absence.
- Keep tone conversational: plain verbs, sentence case, no filler.
