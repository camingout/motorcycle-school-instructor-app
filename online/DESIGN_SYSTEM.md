# Instructor Pro — Graphite & Deep Teal

This is the product-wide color and surface system. The implementation lives in
`online/src/app/design-tokens.css`; it is imported last by the root layout so
legacy page styles cannot silently replace the semantic tokens.

## Design intent

A calm, durable workspace for instructors and school administrators:
graphite neutrals, a restrained deep-teal brand accent, and distinct semantic
colors for success, warning, danger, and information. Accent color is reserved
for primary actions, active navigation, selected controls, and meaningful links.
It is not a decorative fill for every button or card.

## Semantic tokens

### Light theme

| Role | Token | Value |
|---|---|---|
| Brand accent | `--ip-color-accent` | `#347B62` |
| Accent hover | `--ip-color-accent-hover` | `#28664F` |
| Accent pressed | `--ip-color-accent-pressed` | `#225640` |
| Accent soft | `--ip-color-accent-soft` | `#E8F0EB` |
| Page | `--ip-color-page` | `#F4F6F5` |
| Surface | `--ip-color-surface` | `#FFFFFF` |
| Muted surface | `--ip-color-surface-muted` | `#F8FAF9` |
| Border | `--ip-color-border` | `#DCE4E1` |
| Text | `--ip-color-text` | `#1D2927` |
| Muted text | `--ip-color-muted` | `#5D6B68` |

### Dark theme

| Role | Token | Value |
|---|---|---|
| Brand accent | `--ip-color-accent` | `#347B62` |
| Accent hover | `--ip-color-accent-hover` | `#28664F` |
| Accent pressed | `--ip-color-accent-pressed` | `#3EAE90` |
| Accent soft | `--ip-color-accent-soft` | `#20342D` |
| Page | `--ip-color-page` | `#121A1B` |
| Surface | `--ip-color-surface` | `#1B2526` |
| Muted surface | `--ip-color-surface-muted` | `#222E2F` |
| Raised surface | `--ip-color-surface-raised` | `#263333` |
| Border | `--ip-color-border` | `#334240` |
| Text | `--ip-color-text` | `#EAF0ED` |
| Muted text | `--ip-color-muted` | `#A9B8B4` |

### Semantic status colors

Use the `--ip-color-success`, `--ip-color-warning`, `--ip-color-danger`,
and `--ip-color-info` tokens with their corresponding `*-soft` backgrounds.
Never communicate status by color alone; retain a label, icon, or other cue.

## Component rules

- Primary button: solid brand accent with white text.
- Secondary button: neutral surface, neutral border, normal text.
- Destructive action: semantic danger treatment; do not use the brand accent.
- Active navigation and selected controls: soft accent surface and accent border.
- Cards and dialogs: surface token, subtle border, consistent radius.
- Inputs: muted surface, neutral border, visible focus ring.
- Links: accent color, with a visible hover/focus state.
- Public booking widget: uses the same semantic brand and surface tokens in both themes.
- Reduced-motion preferences are respected.

## Accessibility and validation

The chosen primary button pair (#FFFFFF on #347B62) has a
contrast ratio above WCAG AA's 4.5:1 requirement for normal text. The dark
theme uses the same restrained brand green (#347B62), with #79A98F reserved for
small active indicators and icon accents.
All final component states still require visual/automated verification,
including hover, focus, disabled, placeholder, calendar states, and embedded
booking on third-party sites.

## Compatibility

Legacy aliases (`--ip-action`, `--ip-success`, `--border`, `--surface`,
and related names) intentionally map to semantic tokens so older screens can
adopt the palette without changing their business logic. New UI should use
the `--ip-color-*` semantic names directly.
