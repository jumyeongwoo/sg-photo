---
name: web-quality-audit
description: Lighthouse-style web quality checklist covering performance, accessibility, SEO, and best practices. Use for "audit my site", "review web quality", "check page quality".
---

# Web quality audit

A code-level checklist covering Performance, Accessibility, SEO, and Best Practices. Where live Lighthouse/DevTools tooling isn't available, use this as a manual source-inspection checklist instead.

## Performance

**Core Web Vitals targets**: LCP < 2.5s, INP < 200ms, CLS < 0.1.

- Compress images; use WebP/AVIF with fallbacks; serve correctly sized images (`srcset`).
- Minimize JavaScript: remove unused code, code-split, defer non-critical scripts.
- Extract critical CSS, remove unused styles.
- `font-display: swap`; preload critical fonts.
- Lazy-load below-the-fold images/iframes/heavy components.
- Set explicit width/height (or aspect-ratio) on images and embeds to prevent layout shift.

## Accessibility

**Perceivable**:
- Every `<img>` has meaningful `alt`; decorative images use `alt=""`.
- Color contrast ≥ 4.5:1 for normal text, 3:1 for large text (WCAG AA).
- Don't rely on color alone to convey meaning — pair with icon or text.

**Operable**:
- All functionality reachable via keyboard, no keyboard traps.
- Visible focus indicators on every interactive element.
- "Skip to main content" link for keyboard users.

**Understandable**:
- `lang` attribute set on `<html>`.
- Consistent navigation structure across pages.
- Form errors clearly described and associated with their field.
- Every form input has an associated label.

**Robust**:
- No duplicate IDs, properly nested elements.
- ARIA used only when native elements can't do the job; roles match actual behavior.

## SEO

- Unique, descriptive `<title>` per page.
- Page-specific meta descriptions.
- Logical heading hierarchy with a descriptive primary heading.
- Descriptive link text (not "click here").
- Mobile-friendly: responsive design, tap targets ≥ 48px.
- HTTPS everywhere.

## Best practices

- No mixed content over HTTPS.
- No vulnerable/outdated dependencies.
- No deprecated APIs (`document.write`, sync XHR).
- Valid doctype, `<meta charset="UTF-8">` first in `<head>`.
- Clean console — no errors, no CORS issues.
- No intrusive interstitials, especially on mobile.
- Buttons do what their label says — no misleading actions.

## Severity levels

| Level | Description | Action |
|-------|-------------|--------|
| Critical | Security vulnerabilities, complete failures | Fix immediately |
| High | Core Web Vitals failures, major a11y barriers | Fix before launch |
| Medium | Performance opportunities, SEO improvements | Fix within sprint |
| Low | Minor optimizations, code quality | Fix when convenient |

## Output format

```
### Findings
- **[Category/Severity]** Issue description. File: `path:line`
  - Impact: why this matters
  - Fix: specific change

### Summary
- Performance: X findings
- Accessibility: X findings
- SEO: X findings
- Best Practices: X findings

### Recommended priority
1. ...
2. ...
```
