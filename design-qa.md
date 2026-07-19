# Design QA

## Comparison Target

- source visual truth path: `/Users/jaredyoung/.codex/generated_images/019f4fb9-a884-7762-8531-9895728d8b44/exec-94b114f8-035c-46d3-8ceb-7655eacb6b84.png`
- implementation URL: `http://127.0.0.1:4173/`
- final desktop implementation screenshot: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/homepage-desktop-revised.png`
- final normalized comparison: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/homepage-comparison-revised-review.png`
- desktop viewport: `1488 × 1051` browser layout viewport, compared against the `1487 × 1058` source visual
- mobile viewport: `391 × 844` browser layout viewport
- state: homepage at the top, dark theme, navigation closed, assistant closed for the primary comparison

## Full-View Comparison Evidence

The final side-by-side comparison is `homepage-comparison-revised-review.png`. The implementation preserves the source hierarchy and visual grammar: restrained top navigation, oversized name and senior title, cyan discipline line, short operational positioning statement, paired calls to action, portrait-led technical backdrop, four proof signals, and a three-system section immediately after the hero.

Intentional deviations support the user's approved direction rather than representing drift:

- violet, magenta, and amber accents distinguish security, AI, and automation instead of keeping every project cyan
- authentic project evidence images replace the source concept's uniform line-diagram placeholders
- the real headshot remains intact inside a framed portrait rather than using an identity-altering generated cutout
- project cards carry explicit Professional, Internship, Practical Project, and Academic R&D context labels

No actionable P0, P1, or P2 fidelity mismatch remains.

## Focused Region Comparison Evidence

- hero and proof rail: `homepage-comparison-revised-review.png`
- flagship card imagery and domain accents: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/gallery-desktop.png`
- representative project detail: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/project-threatlocker-top.png`
- mobile homepage: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/homepage-mobile-raw.png`
- final mobile assistant: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/assistant-open-mobile-final.png`

These focused views were needed because card context labels, portrait crop, assistant controls, evidence text, mobile wrapping, and narrow-screen fixed positioning were too small to judge reliably in the combined full-view image.

## Required Fidelity Surfaces

- fonts and typography: Space Grotesk provides the condensed display hierarchy and Inter keeps body/UI text legible. The revised desktop scale closely matches the source; headings, labels, buttons, and mobile wrapping remain readable without truncating core content.
- spacing and layout rhythm: the final desktop hero, proof rail, and systems transition align with the source proportions. Cards, metadata, and project-detail panels use a consistent 12px radius and restrained elevation. Desktop and mobile layouts have no document-level horizontal overflow.
- colors and visual tokens: the navy/cyan foundation matches the approved source. Violet, magenta, amber, and green are used semantically and selectively to add the requested character without weakening the senior technical tone.
- image quality and asset fidelity: the implementation uses the real professional portrait, authentic project screenshots/artifacts, the official ThreatLocker wordmark asset, and a generated raster circuit backdrop. No new CSS gradients, CSS illustrations, emoji substitutes, or inline SVG stand-ins are used for the redesign.
- copy and content: professional, internship, practical-project, coursework, team-research, and academic contexts are explicit. Unsupported assurance language was removed, team contribution boundaries were added, and assistant evidence links now resolve to the actual supporting page, résumé, credential artifact, or verified profile.

## Findings

No open P0, P1, or P2 findings.

## Primary Interactions Tested

- evidence lenses: mouse selection, ARIA selected state, keyboard ArrowRight navigation, and panel content update
- assistant: launcher, close, Escape, reset, deterministic no-API starter, live OpenAI answer, source chips, follow-up suggestions, loading completion, and project-context label
- gallery: search, result count, reset, AI/ML filter, active state, tier visibility, and one-column mobile card layout
- mobile navigation: open, expanded state, link visibility, and close
- contact form: semantic labels, programmatically associated errors, invalid-state handling, and first-invalid-field focus are covered by source and automated tests; no external Formspree submission was performed during QA
- abuse controls: six custom questions per session, five-second cooldown, twenty accepted questions per IP/day, strict same-origin handling, and pre-call monthly budget reservation

## Responsive and Runtime Checks

- desktop homepage: `1488 × 1051`, no horizontal overflow
- mobile homepage: `391 × 844`, no horizontal overflow
- mobile assistant: panel width equals the document client width, panel scroll width equals client width, launcher hides while open, and the header close control remains visible
- mobile gallery: hero, toolbar, filters, and cards remain within the document client width; cards collapse to one column
- representative project page: security accent applied, skip link targets the main content, contextual assistant label reads `Ask about this project`, and no horizontal overflow
- browser console: no warnings or errors on homepage, gallery, mobile homepage, or representative project page
- automated suite: 20 tests passed

## Comparison History

### Iteration 1 — desktop above-the-fold density

- earlier finding: [P2] the initial desktop hero and proof rail were substantially taller than the source, pushing flagship project evidence below the first viewport
- earlier evidence: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/homepage-comparison-normalized.png`
- fix: reduced desktop hero minimum height, portrait scale, heading scale, proof-rail padding, and systems-section top spacing in `css/home-redesign.css`
- post-fix evidence: `homepage-comparison-revised-review.png`
- result: resolved; the major-region proportions now align while preserving differentiated project cards

### Iteration 2 — mobile assistant fixed-position collision

- earlier finding: [P1] the assistant panel extended beneath the narrow browser gutter, message text and the close control were clipped, and the launcher overlapped the form
- earlier evidence: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/assistant-open-mobile.png`
- fix: changed the mobile panel to left/right constrained auto width, hid the launcher while the panel is open, constrained the grid to `minmax(0, 1fr)`, added zero minimum widths to grid children, and enabled safe text wrapping
- post-fix evidence: `/Users/jaredyoung/.codex/visualizations/2026/07/11/019f4fb9-a884-7762-8531-9895728d8b44/eportfolio-final/assistant-open-mobile-final.png`
- result: resolved; panel and children have equal client/scroll widths, the close control is visible, and the input remains unobstructed

## Implementation Checklist

- [x] match desktop hero hierarchy and density to the approved source
- [x] preserve real portrait and authentic project evidence
- [x] differentiate project domains with restrained accent colors
- [x] verify desktop and mobile responsiveness
- [x] verify assistant deterministic and live-answer flows
- [x] verify gallery search/filter behavior
- [x] verify accessibility focus and mobile fixed controls
- [x] check console output and horizontal overflow
- [x] rerun automated tests and syntax validation

## Follow-up Polish

- [P3] Add absolute canonical and social-preview URLs after the production hostname is selected.

final result: passed
