---
version: 1
slug: "src-features-settings-settingspage-tsx"
primary_target: "src/features/settings/SettingsPage.tsx"
related_targets: ["src/features/settings/SettingsLayout.tsx", "src/features/importExport/DataSettings.tsx"]
---

## Scope
Settings page, Operate mode. Audience: an everyday user changing the theme, backing up or importing data, trying or clearing demo data, or starting over; a recruiter checking what the app is. Job: find a setting fast and change it safely. Constraints: presentation only; export, import, demo data and reset behave exactly as before. Two owner-approved additions: a stored-data summary and an About section.

## Direction contract
THESIS: One readable column of settings rows: what each setting is on the left, its control on the right, grouped under plain headings, with the only irreversible action fenced in a red-outlined danger zone. Refused: four full-width boxed cards with stretched paragraphs, three large theme tiles, and a filled red button sitting on the page.
OWN-WORLD: The Quiet Ledger (DESIGN.md): hairline rules, no shadows, Geist, turquoise only for the selected theme and focus, red reserved for the danger zone, status in words.
STORY: The visitor picks Light, Dark or System; reads what's stored in this browser; exports or imports a CSV (the import columns shown as a hint); sees whether demo data is on and refreshes or clears it; finds "Reset all data" as an outlined red button in the danger zone, confirmed by the existing dialog; and ends on About: name, version, privacy line and a link to the source.
FIRST VIEWPORT: Appearance (Theme, Light / Dark / System segmented), then Your data with "116 transactions, 5 budgets, 7 recurring items and 2 savings goals are stored in this browser." and two rows (Export transactions, Import transactions), then Demo data. Max width 3xl; rows stack on phones with controls under the text.
FORM: seed: none (pinned) — owner, 2026-11-26 ("Plan remaining pages"): "Settings: single column settings rows, danger zone". Owner, 2026-11-30: "do settings changes first", then "add the 2 options too" (the stored-data summary and the About row).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review and its verdict.
