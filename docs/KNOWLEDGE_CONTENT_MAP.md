# Knowledge Base content map

This file tracks published-intent assignments for the bilingual Knowledge Base. URLs are canonical and must not include a trailing slash.

| Locale | URL | Primary intent / cluster | Title | H1 |
|---|---|---|---|---|
| uk | /knowledge | Find practical MotoInstructor instructions | База знань MotoInstructor - інструкції для мотоінструкторів | База знань MotoInstructor |
| en | /en/knowledge | Find practical MotoInstructor instructions | MotoInstructor Knowledge Base - Guides for Motorcycle Instructors | MotoInstructor Knowledge Base |
| uk | /knowledge/baza-uchniv-motoshkoly | Manage the shared motorcycle-school student directory in the web dashboard | База учнів мотошколи - керування картками | Як керувати базою учнів у MotoInstructor |
| en | /en/knowledge/motorcycle-school-students | Manage the shared motorcycle-school student directory in the web dashboard | Motorcycle School Student Directory - Managing Profiles | How to Manage Students in MotoInstructor |
| uk | /knowledge/uchni-android | Manage a personal student directory in the Android app | Довідник учнів Android - контакти та картки | Як керувати учнями в Android-застосунку MotoInstructor |
| en | /en/knowledge/android-student-directory | Manage a personal student directory in the Android app | Android Student Directory - Contacts and Profiles | How to Manage Students in the MotoInstructor Android App |
| uk | /knowledge/kalendar-zaniat | View the Android daily lesson calendar and select dates | Календар занять - як переглядати розклад | Як користуватися календарем занять |
| en | /en/knowledge/driving-lesson-calendar | View the Android daily lesson calendar and select dates | Driving Lesson Calendar - How to View Your Schedule | How to Use the Driving Lesson Calendar |

## Intent separation

- The web-dashboard article covers the organisation-wide student directory, role-based editing permissions, contact details and profile overview.
- The Android article covers the local personal directory, mobile contact actions, profile deletion and the absence of automatic synchronisation with the web directory.
- The calendar guide pair covers the Android daily calendar, date picker, lesson cards and personal versus motorcycle-school lessons. The web dashboard schedule has a distinct interface and is not described as the Android calendar.
- These articles are not duplicates: they describe different products, data scopes and workflows.
- Language pairs are reciprocal translations/adaptations with matching hreflang metadata.

## Publication checklist

- [x] Unique URL, title, description and H1 for each article.
- [ ] Add actual Android screenshots to the calendar guide pair after publication.
- [x] Canonical URLs without trailing slashes.
- [x] Reciprocal Ukrainian/English hreflang.
- [x] Knowledge routes excluded from the proxy's default X-Robots-Tag noindex rule.
- [x] Knowledge index and article URLs included in sitemap.
- [x] Internal links between the web and Android student guides.
- [ ] Verify built HTML, HTTP headers, slash redirects and sitemap on Preview.
- [ ] Visually inspect desktop, tablet, mobile and narrow-mobile layouts in light and dark themes.
