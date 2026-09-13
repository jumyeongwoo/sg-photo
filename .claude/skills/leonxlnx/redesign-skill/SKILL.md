---
name: redesign-existing-projects
description: Upgrades existing websites and apps to premium quality. Audits current design, identifies generic AI patterns, and applies high-end design standards without breaking functionality. Works with any CSS framework or vanilla CSS.
---

# Redesign Skill

## How This Works

When applied to an existing project, follow this sequence:

1. **Scan** — Read the codebase. Identify the framework, styling method (Tailwind, vanilla CSS, styled-components, etc.), and current design patterns.
2. **Diagnose** — Run through the audit below. List every generic pattern, weak point, and missing state you find.
3. **Fix** — Apply targeted upgrades working with the existing stack. Do not rewrite from scratch. Improve what's there.

## Design Audit

### Typography

- **Browser default fonts or Inter everywhere.** Replace with a font that has character. Good options: `Geist`, `Outfit`, `Cabinet Grotesk`, `Satoshi`. For editorial/creative projects, pair a serif header with a sans-serif body.
- **Headlines lack presence.** Increase size for display text, tighten letter-spacing, reduce line-height.
- **Body text too wide.** Limit paragraph width to roughly 65 characters. Increase line-height for readability.
- **Only Regular (400) and Bold (700) weights used.** Introduce Medium (500) and SemiBold (600) for more subtle hierarchy.
- **Numbers in proportional font.** Use a monospace font or `font-variant-numeric: tabular-nums` for data-heavy interfaces.
- **All-caps subheaders everywhere.** Try lowercase italics, sentence case, or small-caps instead.
- **Orphaned words.** Single words sitting alone on the last line. Fix with `text-wrap: balance` or `text-wrap: pretty`.

### Color and Surfaces

- **Pure `#000000` background.** Replace with off-black, dark charcoal, or tinted dark (`#0a0a0a`, `#121212`).
- **Oversaturated accent colors.** Keep saturation below 80%.
- **More than one accent color.** Pick one. Remove the rest. Consistency beats variety.
- **Mixing warm and cool grays.** Stick to one gray family.
- **Purple/blue "AI gradient" aesthetic.** Replace with neutral bases and a single, considered accent.
- **Generic `box-shadow`.** Tint shadows to match the background hue instead of pure black at low opacity.
- **Random dark sections in a light mode page (or vice versa).** Commit to one consistent background tone; if contrast is needed, use a darker shade of the same palette.
- **Empty, flat sections with no visual depth.** Add background imagery (blurred/overlaid), subtle patterns, or ambient gradients.

### Layout

- **Everything centered and symmetrical.** Break symmetry with offset margins, mixed aspect ratios, or left-aligned headers.
- **Three equal card columns as feature row.** The most generic AI layout — consider a 2-column zig-zag or asymmetric grid instead.
- **Using `height: 100vh` for full-screen sections.** Replace with `min-height: 100dvh` to prevent mobile viewport jumping.
- **No max-width container.** Add a container constraint (~1200-1440px) with auto margins.
- **Uniform border-radius on everything.** Vary the radius: tighter on inner elements, softer on containers.
- **Symmetrical vertical padding.** Adjust optically — bottom padding often needs to be slightly larger.
- **Missing whitespace.** Dense layouts work for data dashboards, not marketing pages — let content breathe.
- **Buttons not bottom-aligned in card groups.** Pin CTAs to the bottom of each card for a clean horizontal line.
- **Inconsistent vertical rhythm in side-by-side elements.** Align shared elements (titles, prices, buttons) across all items.
- **Mathematical alignment that looks optically wrong.** Icons next to text or in circles often need 1-2px optical adjustment.

### Interactivity and States

- **No hover states on buttons.** Add background shift, slight scale, or translate on hover.
- **No active/pressed feedback.** Add a subtle `scale(0.98)` or `translateY(1px)` on press.
- **Instant transitions with zero duration.** Add smooth transitions (200-300ms) to interactive elements.
- **Missing focus ring.** Visible focus indicators are an accessibility requirement, not optional.
- **No loading states.** Use skeleton loaders that match the layout shape instead of generic spinners.
- **No empty states.** Design a composed "getting started" view rather than a blank screen.
- **No error states.** Clear, inline error messages for forms — never `window.alert()`.
- **Dead links / buttons linking to `#`.** Link to real destinations or visually disable them.
- **No indication of current page in navigation.** Style the active nav link differently.
- **Animations using `top`, `left`, `width`, `height`.** Switch to `transform` and `opacity` for smooth, GPU-accelerated animation.

### Content

- **AI copywriting cliches.** Avoid "Elevate", "Seamless", "Unleash", "Next-Gen", "Game-changer", "Delve", "In the world of...". Write plain, specific language.
- **Exclamation marks in success messages.** Remove them — be confident, not loud.
- **Vague error messages ("Oops!", "Something went wrong").** Be direct: name what happened and how to fix it.
- **Passive voice.** Use active voice.
- **Title Case On Every Header.** Use sentence case instead.

### Component Patterns

- **Generic card look (border + shadow + white background) on everything.** Remove the border, or use only background color, or only spacing — cards should exist only when elevation communicates hierarchy.
- **Modals for everything.** Use inline editing, slide-over panels, or expandable sections for simple actions.

### Code Quality

- **Div soup.** Use semantic HTML: `<nav>`, `<main>`, `<article>`, `<aside>`, `<section>`.
- **Missing alt text on images.** Describe image content for screen readers.
- **Arbitrary z-index values like `9999`.** Establish a clean z-index scale.
- **Commented-out dead code.** Remove all debug artifacts before shipping.

### Strategic Omissions (What's Typically Forgotten)

- No legal links (privacy policy, terms) in the footer.
- No "back" navigation — dead ends in user flows.
- No custom 404 page.
- No client-side form validation.
- No "skip to content" link for keyboard users.

## Fix Priority

Apply changes in this order for maximum visual impact with minimum risk:

1. **Font swap** — biggest instant improvement, lowest risk
2. **Color palette cleanup** — remove clashing or oversaturated colors
3. **Hover and active states** — makes the interface feel alive
4. **Layout and spacing** — proper grid, max-width, consistent padding
5. **Replace generic components** — swap cliche patterns for modern alternatives
6. **Add loading, empty, and error states** — makes it feel finished
7. **Polish typography scale and spacing** — the premium final touch

## Rules

- Work with the existing tech stack. Do not migrate frameworks or styling libraries.
- Do not break existing functionality. Test after every change.
- Before importing any new library, check the project's dependency file first.
- If the project uses Tailwind, check the version (v3 vs v4) before modifying config.
- Keep changes reviewable and focused. Small, targeted improvements over big rewrites.
