# MotoInstructor Design System

**Status:** project design standard  
**Scope:** public marketing and SEO pages, school/admin web workspace, Android instructor app, and shared interactive demos.  
**Version:** 1.0

## 1. Product fit and system choice

MotoInstructor is a practical, data-rich tool used by motorcycle instructors and motorcycle-school owners/admins. Its interface must support fast daily operations (schedule, students, lessons, training programmes, school administration and payments), work on Android phones as well as desktop browsers, and remain understandable in Ukrainian and English.

Use a **hybrid system** rather than copying one vendor's visual language:

- **Microsoft Fluent 2 — primary spatial foundation.** Adopt its 4 px spacing base, deliberate proximity, 12-column grid as a flexible desktop option, alignment rules and responsive spacing. This is the most useful shared foundation across web and native Android.
- **Google Material Design 3 — adaptive behavior and Android component guidance.** Use canonical list-detail, feed and supporting-pane patterns; adapt by available window width, not by device name alone.
- **Apple Human Interface Guidelines — hierarchy, clarity and interaction quality.** Use clear reading order, intentional grouping, alignment, generous breathing room, safe content margins and layouts that tolerate larger text and localization.
- **IBM Carbon — dense enterprise data patterns.** Use its spacing discipline and stacking principles for calendars, tables, management lists, filters and other high-information screens. Do not import Carbon's visual brand wholesale.

The result should feel like one MotoInstructor product. Native platform conventions may differ, but shared tokens, semantic colors, typography hierarchy, spacing rhythm and interaction states must remain recognizable.

## 2. Design principles

1. **Task before decoration.** Put the next important action and the information needed to complete it first.
2. **Readable at a glance.** Schedule times, student names, lesson status, instructor identity and payment state must be easy to scan.
3. **Space communicates meaning.** Keep related controls close; separate unrelated groups with a larger gap before adding decorative dividers.
4. **Progressive disclosure.** Keep the default view focused. Put infrequent or advanced actions in details, menus or drawers.
5. **Adaptive, not merely shrunk.** Recompose navigation, panes and forms when space is constrained; do not scale a desktop screen down to phone width.
6. **Stable patterns.** Controls with the same purpose should look and behave the same across pages.
7. **Accessible interaction.** Keyboard focus, contrast, text resizing, touch targets, reduced motion and meaningful labels are part of visual quality.
8. **Locale-safe.** Ukrainian and English strings, dates, names and longer labels must not clip or force horizontal scrolling.

## 3. Design tokens

Tokens are the default vocabulary for new UI. Existing product colors and established component semantics must be audited before migration; do not perform a wholesale visual rebrand as part of an unrelated page change.

### 3.1 Typography

Use platform-native system sans-serif stacks unless a separately approved brand font is introduced.

| Token | Web | Android |
|---|---:|---:|
| Display | 40–56 px / 1.05–1.12 | 32–40 sp |
| H1 | 32–40 px / 1.15 | 28–32 sp |
| H2 | 24–30 px / 1.2 | 22–26 sp |
| H3 | 18–22 px / 1.3 | 18–20 sp |
| Body | 14–16 px / 1.45–1.65 | 14–16 sp |
| Body small | 12–13 px / 1.45 | 12–13 sp |
| Caption / metadata | 11–12 px / 1.35 | 11–12 sp |
| Numeric schedule data | tabular numerals | tabular figures where supported |

Web stack: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. If Inter is not loaded locally, the stack must fall back cleanly; do not introduce a blocking remote font dependency. Android should use the system sans-serif family and respect system font scaling.

Use weight 400 for long reading, 500–600 for labels and 650–750 for emphasis/actions. Avoid using uppercase + wide tracking for ordinary content; reserve it for short eyebrow labels and metadata.

### 3.2 Color

Use semantic roles, not raw hex values inside new components.

| Semantic token | Light theme | Dark theme | Use |
|---|---|---|---|
| `color.canvas` | `#F5F7F5` | `#121A1B` | page background |
| `color.surface` | `#FFFFFF` | `#1A2524` | cards, panels |
| `color.text.primary` | `#182321` | `#EDF4EF` | primary text |
| `color.text.secondary` | `#64736D` | `#A5B4AC` | secondary text |
| `color.border` | `#DFE7E1` | `#33413B` | subtle boundaries |
| `color.brand` | `#347B62` | `#70B99A` | brand/action accent |
| `color.brand.subtle` | `#E8F0EB` | `#20342D` | selected/soft surfaces |
| `color.focus` | high-contrast brand ring | high-contrast brand ring | keyboard focus |

These marketing colors are a starting semantic palette already present in the public-site theme, not permission to replace the existing `--ip-color-*` workspace or Android palettes without a separate contrast and regression audit.

Status colors must be semantic and consistent: success, warning, danger, informational and neutral. Never communicate status by color alone; pair it with text, iconography or shape. Check WCAG 2.2 AA contrast for text and controls in both themes. Disabled controls must remain legible.

### 3.3 Spacing scale

Primary base: **4 px**. Use the following tokens for all new layout and component spacing.

| Token | Value |
|---|---:|
| `space-0` | 0 |
| `space-1` | 4 px |
| `space-2` | 8 px |
| `space-3` | 12 px |
| `space-4` | 16 px |
| `space-5` | 20 px |
| `space-6` | 24 px |
| `space-8` | 32 px |
| `space-10` | 40 px |
| `space-12` | 48 px |
| `space-14` | 56 px |
| `space-16` | 64 px |
| `space-20` | 80 px |
| `space-24` | 96 px |

2, 6 and 10 px are allowed only for optical/icon alignment or a documented component-specific reason. Do not invent arbitrary spacing values when a token works. On narrow screens, reduce section and page padding by one or more scale steps while preserving group relationships.

### 3.4 Grid and content width

- Desktop web: use a 12-column grid where it helps; use 8 columns on medium layouts and 4 on compact layouts.
- Desktop content max width: 1200 px for marketing pages; 1280 px for dense workspace views unless the page has an established, justified width.
- Page gutters: 24–32 px desktop, 20–24 px tablet, 16 px compact mobile (never less than 12 px without a documented reason).
- Grid gutters: 24 px desktop, 16–20 px tablet, 12–16 px mobile.
- Prefer `minmax(0, 1fr)`, `min-width: 0`, fluid widths and content-driven sizing to prevent overflow.
- Long-form reading should use a narrower measure (roughly 60–75 characters per line), not the full dashboard width.
- Dense tables may scroll within their own labeled region when unavoidable; the whole page must not gain horizontal overflow.

### 3.5 Breakpoints

Treat these as initial project breakpoints. Change them when content constraints require it, and test the transition on both sides.

| Name | Width | Default composition |
|---|---:|---|
| Compact | 0–639 px | one primary column; compact navigation; stacked forms |
| Medium | 640–1023 px | one or two columns by content; navigation rail/drawer; optional supporting pane |
| Expanded | 1024–1439 px | full workspace navigation; two-pane layouts where useful |
| Wide | 1440 px and up | bounded content width; optional 12-column composition; avoid excessively long lines |

Also test at 320 px and 375 px; breakpoints are not a substitute for fluid behavior. For Android/tablet, use available window size classes and pane adaptation rather than checking device model or orientation alone.

### 3.6 Radius, borders and elevation

| Token | Value | Use |
|---|---:|---|
| `radius-sm` | 6 px | compact controls, chips |
| `radius-md` | 8 px | inputs, small buttons |
| `radius-lg` | 12 px | cards, menus |
| `radius-xl` | 16 px | large panels |
| `radius-2xl` | 20 px | prominent surfaces |
| `radius-pill` | 999 px | pills and circular controls |

Use 1 px semantic borders for separation. Shadows should communicate layering, not decorate every card: `shadow-1` for menus/popovers, `shadow-2` for dialogs/drawers and rare floating surfaces. Prefer border + surface contrast over a shadow on every container. Dark theme elevation should use subtle surface/light changes rather than heavy black shadows.

### 3.7 Component dimensions and interaction

- Web interactive target: at least 44 × 44 CSS px where practical.
- Android interactive target: at least 48 × 48 dp.
- Input and primary button height: 44–48 px/dp minimum; allow taller controls for multi-line content.
- Icon-only controls need an accessible name and a visible focus state.
- Form fields must have persistent labels; placeholders are examples, not labels.
- Define and implement default, hover, pressed, focus-visible, selected, disabled, loading, success and error states as relevant.
- Avoid relying on hover for essential actions; touch and keyboard users must have an equivalent path.

### 3.8 Motion

Use short, purposeful transitions (typically 120–200 ms) for state changes. Avoid decorative auto-motion in operational interfaces. Respect `prefers-reduced-motion` on web and Android system animation preferences. Never make motion the only way to communicate a state.

## 4. Canonical layouts by product area

### Public marketing and knowledge pages
- Clear hero hierarchy: one H1, one concise supporting message, one primary action and a secondary action only when useful.
- Constrain text width; keep a consistent header, section rhythm and footer.
- Use screenshots of actual product UI rather than abstract mockups when demonstrating product capability.
- Do not let decorative visuals compete with the main CTA or content.

### School/admin workspace
- Desktop: persistent primary navigation plus main work area; add a supporting pane only when it materially helps the active task.
- Tablet: navigation rail or collapsible drawer; list-detail or supporting pane only if both panes remain readable.
- Mobile: one primary task per view; use list-to-detail navigation, bottom sheets or full-screen forms rather than compressed side-by-side panes.
- Calendar and finance views may be information-dense, but prioritize current date, selected instructor, status legend and primary action. Keep filters and secondary totals visually subordinate.

### Android instructor app
- Preserve native Android navigation, touch behavior, back behavior and system text scaling.
- Use Material adaptive patterns for list-detail, feed and supporting-pane scenarios when window size allows.
- On compact phones, prioritize schedule, lesson status, student contact and next action; move infrequent controls into secondary navigation.
- Keep personal/local data visually distinct from school/organization data wherever both contexts appear.

### Demo and embedded previews
- Clearly label sample data and read-only or local-only behavior.
- An embedded workspace must not be rendered as a shrunken screenshot when it is expected to be interactive. Use a deliberate responsive frame and test its inner viewport independently.
- Ensure theme, locale, keyboard navigation and reduced-motion behavior are synchronized with the host page.

## 5. Accessibility and content rules

- Target WCAG 2.2 AA for web UI.
- Maintain visible focus, logical tab order, semantic headings, landmarks and accessible names.
- Do not use color as the sole status indicator.
- Avoid clipped text, fixed-height text containers and ellipses for essential data.
- Support 200% text zoom without overlap or loss of primary actions.
- Keep touch targets and controls separated enough to prevent accidental activation.
- Localize dates, numbers, currency and plural forms; allow Ukrainian and English strings to wrap naturally.
- Every page must have exactly one main landmark and a logical heading hierarchy.

## 6. Implementation guidance

- Web: Next.js + React. Define semantic CSS custom properties and component-level styles; avoid scattering raw colors, spacing and radii through page styles.
- Android: React Native / Expo. Map the same semantic roles to platform-native dp/sp values; do not copy CSS px literally into native layouts.
- Prefer shared tokens and reusable components over one-off CSS. Do not force marketing styles into the operational workspace or vice versa.
- Do not replace a working product palette or navigation model during an unrelated feature change.
- Before changing a legacy page, identify its current tokens, theme provider, component boundaries and responsive behavior. Migrate incrementally.

## 7. Required design QA

Every new or materially changed page/component must be rendered and visually inspected in both light and dark themes at these viewports:

| Class | Viewport |
|---|---|
| Desktop | 1440 × 1000 |
| Tablet | 834 × 1112 |
| Mobile | 390 × 844 |
| Narrow mobile smoke test | 320 × 720 |

For Android-native changes, additionally inspect at a phone-sized viewport (e.g. 360 × 800 dp) and a tablet/window-expanded layout when the feature supports it.

Capture full-page and first-viewport screenshots. Inspect actual rendered output, not only source code or a successful build. Check:

- horizontal page overflow and clipped content;
- alignment, spacing rhythm and container edges;
- heading/body/action hierarchy;
- text wrapping, truncation and localization;
- cards, tables, dialogs, drawers and sticky elements;
- light/dark contrast and status semantics;
- touch target size, focus visibility and keyboard access;
- responsive navigation and pane transitions;
- loading, empty, error and populated states where applicable.

If a defect is found, fix the underlying layout/token/component, recapture the same viewport and re-inspect. Repeat until all required viewports pass. A screenshot is evidence of rendering, not proof of functional correctness; run relevant interaction tests separately.

## 8. Reference standards

- Apple Human Interface Guidelines — Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Material Design 3 — Canonical layout examples: https://m3.material.io/foundations/layout/canonical-examples/overview
- Android Developers — Canonical layouts: https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts
- Android UI samples — CanonicalLayouts: https://github.com/android/user-interface-samples/tree/main/CanonicalLayouts
- Microsoft Fluent 2 — Layout: https://fluent2.microsoft.design/layout
- IBM Carbon — Spacing: https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview

These references are living standards. Recheck official documentation when making a design-system decision that depends on current platform behavior.
