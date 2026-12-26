# MotoInstructor UI Design & Visual QA Skill

> Mandatory operating procedure for AI agents and developers changing any page, screen, component, navigation, or responsive behavior in this repository.

## Required reading before work

1. Read the repository-root `DESIGN.md` in full before planning or editing UI.
2. Read the relevant platform guidance linked from `DESIGN.md` when the change involves adaptive layouts, native Android behavior, dense data or accessibility.
3. Inspect the existing page, shared components, theme provider, CSS/token files and nearby tests before editing.
4. If the task changes SEO/public page structure, also read the project's SEO page rules if present (currently maintained under `docs/SEO_PAGE_RULES.md`). Do not invent a replacement if the file is absent; report that it is unavailable.
5. Identify the page's states, locales, themes and responsive compositions that the change can affect.

Do not start implementation until the applicable rules have been read. Do not assume that a previous page's patterns apply without checking the current page.

## Workflow

### 1. Design

- State the user task, primary content, primary action and information hierarchy.
- Choose a canonical layout: single column, list-detail, feed, supporting pane, dashboard grid or a deliberate combination.
- Define compact, medium and expanded behavior before writing CSS.
- Reuse semantic tokens from `DESIGN.md` and existing product theme tokens. If a required token is missing, propose a named token rather than scattering a raw value.
- Plan light/dark, Ukrainian/English, loading/empty/error/populated and keyboard/touch states where relevant.
- Preserve existing business logic, data ownership and authorization boundaries.

### 2. Develop

- Build from existing shared components and theme providers.
- Use semantic HTML and a single `<main>` landmark per page.
- Prefer fluid constraints (`minmax(0, 1fr)`, `min-width: 0`, bounded content widths) over brittle fixed widths.
- Do not solve overflow by hiding essential content or adding page-level horizontal scrolling.
- Use responsive composition changes rather than scaling down desktop UI.
- Ensure all controls have correct accessible names, labels, focus states and touch targets.
- Keep page-specific CSS scoped; avoid regressions in shared headers, navigation, theme and other routes.
- Add or update functional tests for changed interactions.

### 3. Build and render

Run the relevant checks for the touched app before visual review:

- Web: from `online/`, run `npm ci`, `npm run typecheck` and `npm run build` (plus relevant test scripts).
- Android: run the repository's relevant Jest/Expo validation and native build workflow for the touched area.
- Start the actual app or use its deployed Preview URL. A source review or successful build alone is not visual verification.
- Use the screenshot helper:
  ```bash
  bash scripts/capture-page.sh "https://<preview-host>/<route>" "artifacts/visual/<page-name>"
  ```
  It captures desktop, tablet and mobile full-page screenshots using Playwright CLI. Ensure Chromium is installed with `npx playwright install chromium` when the runner has not installed it.
- Capture both first viewport and full page when the page is long. For a theme-aware route, capture light and dark. For localized routes, capture each locale that changed.
- For interactive demos/iframes, inspect the inner frame at its actual rendered size as well as the outer page.

Required viewport matrix:

| Profile | Viewport |
|---|---|
| Desktop | 1440 × 1000 |
| Tablet | 834 × 1112 |
| Mobile | 390 × 844 |
| Narrow mobile | 320 × 720 |

For Android-native work, also verify a phone at approximately 360 × 800 dp and a tablet/expanded window when supported.

### 4. Visual inspection

Open every generated screenshot and inspect it visually. Do not mark this step complete merely because screenshot files exist.

Check at minimum:

- no horizontal page overflow, clipped cards, cut-off buttons or overlapping text;
- alignment of page edges, columns, headings, forms and repeated rows;
- spacing follows the token scale and expresses grouping correctly;
- clear visual hierarchy and sensible density;
- all text is readable and localized strings wrap naturally;
- navigation, sticky headers, drawers, dialogs and embedded frames fit the viewport;
- light and dark themes have sufficient contrast and no mixed-theme surfaces;
- primary controls have practical touch targets and visible keyboard focus;
- no essential action depends on hover;
- content remains usable at 200% text zoom where applicable.

When possible, also run browser checks for `document.documentElement.scrollWidth > document.documentElement.clientWidth`, visible elements outside the viewport, console errors and failed network requests. Treat these as diagnostics, not a replacement for screenshot inspection.

### 5. Correct and repeat

If a visual or responsive defect is found:

1. Record the viewport, theme, locale and exact defect.
2. Identify the root cause (container sizing, grid constraints, typography, spacing, overflow, sticky/fixed positioning, theme token or component state).
3. Fix the underlying rule; avoid one-off offsets that only repair one screenshot.
4. Rebuild/reload and recapture the affected viewport plus adjacent breakpoint(s).
5. Inspect the new screenshots again.
6. Repeat until the required matrix passes.

Do not leave known visual defects as TODOs when the task scope permits fixing them. If blocked by missing data, auth, unavailable preview or unavailable browser tooling, state exactly what could not be verified; never claim a visual pass without seeing the rendered output.

### 6. Completion report

Report separately:

- code/build/test status;
- exact routes, themes, locales and viewports actually rendered;
- visual defects found and corrected;
- remaining limitations or blocked checks;
- PR/merge/deployment status.

Do not equate a green build with a visual pass. Do not merge or deploy unless the user explicitly authorizes that release step.

## Screenshot helper

The repository helper is `scripts/capture-page.sh`. It produces full-page screenshots at desktop, tablet and mobile sizes. Use unique output folders per route and run so screenshots from different commits are not mixed.
