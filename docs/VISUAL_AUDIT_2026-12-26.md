# Visual audit of existing MotoInstructor pages — 2026-12-26

**Target:** current Production site, `https://motoinstructor.app`  
**Work branch:** `audit/visual-existing-pages`  
**Status:** audit and responsive corrections are complete on this branch. The initial Production pass and expanded local production-build recheck are documented below. The Vercel Preview build is protected by SSO, so it was not directly browser-inspected. No Production changes were made.

## Standards used

The audit follows the MotoInstructor hybrid design standard proposed in PR #240:
- Fluent 2 for the 4 px spacing rhythm and spatial composition.
- Material Design 3 for adaptive behavior and list/detail patterns.
- Apple HIG for visual hierarchy, grouping and clarity.
- IBM Carbon for dense operational data and management screens.

The standard was read from the design-system branch before the audit. Existing colors and components were evaluated in place; this audit does not attempt a wholesale rebrand.

## Scope and method

Captured 60 full-page Chromium renders of the current Production site. The viewport matrix was:
- Desktop: 1440 × 1000
- Tablet: 834 × 1112
- Mobile: 390 × 844
- Narrow mobile: 320 × 720

For the six public indexable pages, captures included light theme at all four sizes and dark theme at desktop and mobile sizes. Other routes were captured in light theme at all four sizes.

### Routes rendered

| Route | Result |
|---|---|
| `/` | HTTP 200 |
| `/en` | HTTP 200 |
| `/download` | HTTP 200 |
| `/en/download` | HTTP 200 |
| `/demo` | HTTP 200 |
| `/en/demo` | HTTP 200 |
| `/booking` | HTTP 200 |
| `/sign-in` | HTTP 200 |
| `/workspace/personal` | redirects to sign-in |
| `/workspace/owner` | redirects to sign-in |
| `/workspace/admin` | redirects to sign-in |
| `/workspace/instructor` | redirects to sign-in |

The live sitemap contained the six public marketing/download/demo URLs above and no published school pages at the time of the audit. `/platform-admin` and `/onboarding/create-school` were also checked; both redirected to sign-in. `/embed/demo?locale=en` was checked separately.

## First-pass results

- All 60 captured responses returned HTTP 200.
- All captured pages had exactly one `<main>` landmark.
- No document-level or body-level horizontal scrolling was detected at the tested widths.
- No JavaScript console errors or failed network requests were recorded.
- The initial image check reported some unloaded SVGs because full-page screenshots do not necessarily trigger native lazy loading. A second pass forced all images to eager loading: all 20 images across the six public pages loaded successfully (natural width greater than zero). These were not broken assets.

## Defects found and corrections committed

### 1. Narrow mobile header overflow

At 320 px on `/` and `/en`, the header actions extended beyond the viewport. The primary CTA remained visible despite an earlier mobile rule intending to hide it; the later CSS override re-enabled it.

**Correction:** hide the header CTA at compact widths and keep the primary action available through the mobile navigation menu.

### 2. Tablet download preview protrusion

At 834 px on `/download` and `/en/download`, the rotated Android screenshot's transformed bounding box extended approximately 3 px beyond the viewport and intruded into the adjacent column.

**Correction:** constrain the screenshot to 296 px and reduce its rotation to 2 degrees between 761 px and 900 px.

### 3. English document language reset after hydration

After hydration, `/en`, `/en/download` and `/en/demo` reported `document.documentElement.lang === "uk"`. The server-rendered locale was being overwritten by the preferences provider's default/local-storage language.

**Correction:** make the URL locale authoritative on public localized routes while preserving the saved language preference in the authenticated workspace and sign-in flow.

### 4. Long localized headings at 320 px

A second text-overflow scan found that the Ukrainian homepage H1 and the FAQ section heading overflowed their content boxes at 320 px (H1 scroll width 319 px vs 284 px available; H2 302 px vs 284 px). The English FAQ heading had the same H2 issue.

**Correction:** at widths up to 360 px, reduce the homepage H1 to 38 px and the relevant section H2 headings to 32 px. A repeat text-overflow scan found no overflowing text elements on the checked public routes at 320, 390 and 834 px.

### 6. Public header overflow on demo pages at 320 px

On `/demo` and `/en/demo`, the public header's logo, theme control, language switch and menu button exceeded the available flex width at 320 px.

**Correction:** tighten compact-width spacing and control dimensions while preserving all controls and the logo.

### 7. Demo workspace top bar collapsed at phone widths

Below 600 px, the inner demo top bar attempted to keep its menu, page identity and branch/actions on one row. The page identity collapsed and action controls overlapped.

**Correction:** use a two-row adaptive grid: menu and page identity on the first row, branch/language/actions on the second. Keep the inner bar sticky below the public header.

### 8. Demo locale switch became visually blank on mobile

The compact action rule hid all text inside `.topbarButton`, including the plain-text UA/EN locale link.

**Correction:** give the locale link a distinct style that retains a visible label and usable touch target.

### 9. Ukrainian download H1 clipped at 320 px

The Ukrainian word “мотоінструктора” exceeded the narrow hero heading's available line width. The grid track also needed an explicit zero minimum to prevent intrinsic sizing from widening the column.

**Correction:** constrain the mobile grid to `minmax(0, 1fr)`, set hero children to `min-width: 0`, and allow the narrow H1 to wrap safely at 38 px.

### 5. English locale inside the embedded demo

The embedded route `/embed/demo?locale=en` initially advertised `lang="uk"` although its demo content was English.

**Correction:** pass the selected locale to the embed theme synchronizer and apply it to the embedded document. The preferences provider leaves this route's document language to the embed synchronizer.

## Access and coverage limitations

- Authenticated workspace pages could not be inspected in an authenticated state: all four tested workspace entry routes redirected to sign-in. The same applies to platform administration and school onboarding. Their signed-in layouts, dialogs, populated data states and role-specific navigation remain unaudited.
- No public school page was present in the live sitemap, so there was no current published slug to render.
- This is a web-page audit. The native Android application was not run in an emulator in this pass.
- The final Vercel Preview build reached READY but is protected by SSO; visual re-check was therefore completed against a local production build of the same branch instead of the protected Preview URL.

## Files changed in this audit branch

- `online/src/app/marketing-home.css` — compact header and tablet download preview corrections.
- `online/src/app/preferences-provider.tsx` — route-authoritative language for public localized pages.
- `online/src/app/embed/demo/demo-embed-theme-sync.tsx` — embedded document locale synchronization.
- `online/src/app/embed/demo/page.tsx` — passes the embed locale to the synchronizer.
- `online/src/app/demo/demo-workspace.tsx` — distinguishes the locale switch from count/action buttons.
- `online/src/app/demo/demo.module.css` — two-row responsive demo top bar and visible locale switch.


## Follow-up validation after corrections

- The latest branch passed a local Next.js production build, including TypeScript validation.
- A local production server was rendered again with Playwright after the fixes. Eight targeted cases passed:
  - Ukrainian homepage at 320 px with an opposing saved English preference.
  - English homepage at 320 px and 1440 px (dark theme) with an opposing saved Ukrainian preference.
  - Ukrainian and English download pages at 834 px.
  - English demo at 390 px (dark theme).
  - Embedded demo at 390 px with both `locale=en` and `locale=uk`, each with the opposite saved preference.
- In those cases the final document language matched the route/embed locale, the requested theme was applied, document width equaled viewport width, and each page had one main landmark.
- At 320 px, the mobile CTA is hidden as intended and the menu button stays within the viewport (right edge approximately 307 px). The download screenshot's transformed right edge is approximately 801 px at an 834 px viewport.
- The repeat text-overflow scan found no overflowing text elements on the seven public page routes checked at 320, 390 and 834 px.
- The corrected 320 px homepage and 834 px download-page screenshots were opened and visually inspected; the previously clipped heading and tablet screenshot protrusion are no longer present.
- The initial Production pass remains the source for the 60-render/HTTP/console summary above. The follow-up was performed against the local production build because the Vercel Preview URL redirects unauthenticated requests to Vercel SSO. The Preview build itself reached READY.
- The local sandbox does not have the production `NEXTAUTH_SECRET`; NextAuth endpoints therefore return 500 there. Sign-in and authenticated workspace UI are not counted as passing local follow-up cases. The first Production pass did render the public sign-in route, but did not have an authenticated session for the workspace.
- Native Android screens and authenticated workspace data states remain outside this pass.


## Expanded local visual recheck after narrow-screen corrections

- Rebuilt the latest audit branch with `npm run typecheck` and `npm run build`; both passed.
- Captured 64 full-page Chromium renders across 16 routes at all four viewports (1440 × 1000, 834 × 1112, 390 × 844 and 320 × 720).
- Captured additional full-page dark-theme renders for the six public marketing/download/demo pages at desktop and mobile sizes, plus 36 first-viewport screenshots covering light at all four sizes and dark at desktop/mobile.
- All 64 route renders completed with HTTP 200. The six authenticated workspace/admin/onboarding entry routes resolved to sign-in, as expected without an authenticated session.
- All rendered final pages had exactly one `<main>` landmark. Document and body widths matched the viewport at every tested route/size. Localized public routes and both embedded demo locale variants retained the correct `html lang`.
- No JavaScript console errors or failed network requests were recorded in this final local pass.
- The corrected 320 px homepage, download page and demo page were opened and visually inspected. The demo top bar now separates identity from controls, and the locale switch remains visible. The Ukrainian download H1 wraps inside its content column.
- The homepage's scaled interactive monitor intentionally clips its wider inner workspace to the bounded monitor viewport; this did not create document/body horizontal scrolling. This is a compact product preview, not a page-level overflow defect.
- Authenticated workspace data states, role-specific administration, published school pages and native Android emulator screens remain unaudited. The Vercel Preview remains SSO-protected, so this expanded visual pass was performed against the local production build of the same branch.
