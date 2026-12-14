## Design system and user experience

Before implementing or modifying any user interface, read `DESIGN.md` and inspect the existing theme, components and feature implementation.

Before adding or changing application-generated user-facing text, read `UX_WRITING.md`. Keep approved terms consistent, preserve user-generated text, and do not claim a locale is supported unless the Angular interface is translated through the repository's localization setup.

Treat `DESIGN.md` as the project's design and UX standard. Apply its accessibility definition of done (§9 and §11) on every UI change: semantics/names, keyboard and unobscured focus, contrast, touch targets, 320px reflow and text enlargement, preferences, mixed-language/RTL, and realtime/audio continuity where relevant. Add focused regressions using existing tests. Say exactly which browser, assistive technology and physical-device checks were or were not performed; never infer WCAG conformance from automation. For every UI fix, reproduce the failure and add a regression when practical. Re-run changed tests, lint and the production build before handing off. Do not treat pre-existing failures as passing or remove assertions to get a green run. Use synthetic, isolated app data for browser checks unless a real test account and environment are explicitly available.

Always prefer Angular Material components, official theming APIs, existing semantic tokens and built-in Angular capabilities over custom implementations.

Prioritize intelligent simplicity, mobile-first responsiveness, accessibility, Material 3 Expressive, consistent interactions and minimum user effort.

Do not introduce a separate design system, duplicate theme definitions, unnecessary CSS, custom component frameworks or speculative abstractions.

Reuse before creating. Keep business logic server-authoritative.

Every UI modification must satisfy the design acceptance criteria defined in `DESIGN.md`. Verify actual browser behavior in light mode, dark mode, mobile, desktop and RTL where applicable.

Use the Ocean & Coral color roles documented in `DESIGN.md` section 3 and defined in `src/styles/_theme.scss`. Keep feature colors on centralized semantic tokens; preserve green only for positive/live status, aqua for spoken-language context, coral for social emphasis and lavender for learning/creative context.
