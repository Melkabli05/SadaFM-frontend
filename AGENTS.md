## Design system and user experience

Before implementing or modifying any user interface, read `DESIGN.md` and inspect the existing theme, components and feature implementation.

Before adding or changing application-generated user-facing text, read `UX_WRITING.md`. Keep approved terms consistent, preserve user-generated text, and do not claim a locale is supported unless the Angular interface is translated through the repository's localization setup.

Treat `DESIGN.md` as the project's design and UX standard.

Always prefer Angular Material components, official theming APIs, existing semantic tokens and built-in Angular capabilities over custom implementations.

Prioritize intelligent simplicity, mobile-first responsiveness, accessibility, Material 3 Expressive, consistent interactions and minimum user effort.

Do not introduce a separate design system, duplicate theme definitions, unnecessary CSS, custom component frameworks or speculative abstractions.

Reuse before creating. Keep business logic server-authoritative.

Every UI modification must satisfy the design acceptance criteria defined in `DESIGN.md`. Verify actual browser behavior in light mode, dark mode, mobile, desktop and RTL where applicable.

Use the Ocean & Coral color roles documented in `DESIGN.md` section 3 and defined in `src/styles/_theme.scss`. Keep feature colors on centralized semantic tokens; preserve green only for positive/live status, aqua for spoken-language context, coral for social emphasis and lavender for learning/creative context.
