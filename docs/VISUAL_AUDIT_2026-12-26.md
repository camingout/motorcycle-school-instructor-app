# Visual audit of existing MotoInstructor pages — 2026-12-26

**Target:** current Production site, `https://motoinstructor.app`  
**Work branch:** `audit/visual-existing-pages`  
**Status:** first-pass audit complete; responsive and locale corrections committed to the branch; Preview re-check pending. No Production changes were made.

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

### 4. English locale inside the embedded demo

The embedded route `/embed/demo?locale=en` initially advertised `lang="uk"` although its demo content was English.

**Correction:** pass the selected locale to the embed theme synchronizer and apply it to the embedded document. The preferences provider leaves this route's document language to the embed synchronizer.

## Access and coverage limitations

- Authenticated workspace pages could not be inspected in an authenticated state: all four tested workspace entry routes redirected to sign-in. The same applies to platform administration and school onboarding. Their signed-in layouts, dialogs, populated data states and role-specific navigation remain unaudited.
- No public school page was present in the live sitemap, so there was no current published slug to render.
- This is a web-page audit. The native Android application was not run in an emulator in this pass.
- The corrections are not yet declared visually passed. They require a Preview deployment and a repeat render/inspection of affected routes and adjacent breakpoints.

## Files changed in this audit branch

- `online/src/app/marketing-home.css` — compact header and tablet download preview corrections.
- `online/src/app/preferences-provider.tsx` — route-authoritative language for public localized pages.
- `online/src/app/embed/demo/demo-embed-theme-sync.tsx` — embedded document locale synchronization.
- `online/src/app/embed/demo/page.tsx` — passes the embed locale to the synchronizer.
