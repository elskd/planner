# It Girl Planner — UI Kit / Buttons
Approved 2026-12-20. Stable IDs; never renumber or reuse rejected IDs.
Use these components rather than inventing local styles. Only label and appropriate icon may change; changes to appearance require explicit approval.
## Shared proposed implementation tokens
Current app sans-serif font, 13px medium, 36px height, 8px gap, 16px icon, 8px radius, 12px horizontal padding. Theme-aware equivalents of preview colors. Exact pixel tokens below are implementation defaults inferred from approved previews, not independently measured screenshots.
| ID | Width | Fill (light preview) | Border | Text | Shape |
|---|---|---|---|---|---|
| 02 | fit-content | transparent | 1px #e5e5e5 | #444 | rounded |
| 03 | 100% | transparent | 1px #e5e5e5 | #444 | rounded |
| 04 | fit-content | #f9edf2 | none | #a45e80 | rounded |
| 07 | fit-content | #242424 | none | #fff | rounded |
| 11 | 36px | #f5f5f5 | none | #555 | square rounded, icon only |
| 12 | fit-content | transparent | 1px #eee | #777, active #c77ca0 | 40px height, grouped icons, 16px gap |
| 13 | 100% | #242424 | none | #fff | rounded, primary text |
| 14 | 100% | #f4f4f4 | none | #444 | rounded, secondary text |
| 15 | fit-content | transparent | none | #c34b4b | trash icon + text |
| 16 | 36px | transparent | none | #555 | icon only |
All labels centered with icon on left. Icon-only controls require accessible names. Use visible keyboard focus and disabled states. IDs 01,05,06,08,09,10 rejected; do not reuse.
## Approved placement of 03
- Planner > Tasks: bottom Add task.
- Inbox and task lists: Add task.
- Planner > Habits: Add habit only, not statistics.
- Character: Add trait.
No global add-link replacement. Other placements require approval.
## Implementation status
Catalog approved. ID 03 implemented as AddActionButton in src/ui.tsx at the four approved existing call sites. ActionButton wraps existing primary/secondary classes; it does not implement every catalog variant. Shared form, card, menu and navigation primitives also live in src/ui.tsx; shared dimensions use --ui-* in src/styles.css. Build and deployment of the migrated controls succeeded at commit 5120c9c6e949795f5fbcf34e66240f2b94e5add8. Remaining catalog variants and visual acceptance are pending; do not treat wrappers as proof of consistent styling. See AGENTS.md for mandatory reuse and acceptance rules.

## 23.12.2026 visual refinement
CompactActionButton preserves the legacy add-link class and marks the approved compact ID 02 styling for the checked Digital Editorial actions (routine, habit statistics, new challenge/cycle/rule). Existing ID 03 placements are unchanged. Shared subsection styles live in styles.css with isolated theme overrides and adapt to the available planner column width. See [UI_VISUAL_AUDIT.md](UI_VISUAL_AUDIT.md) for coverage, confirmed fixes and verification limits.

## Optional date fields
Use controlled `FormDateInput` in goal creation/editing. It preserves the native date picker and empty string value, displays a theme-aware “Выбрать дату” hint only when empty and unfocused, and keeps the existing visible label. Do not initialize optional dates just to display a placeholder.

Development-only component composition example: run `npm run dev` and open `/planner/tests/ui-kit-preview.html?appearance=classic&mode=light`. Appearance options are classic, editorial, digital; mode options are light and dark. This sample has isolated in-memory test data and is not included in the production entry point.
