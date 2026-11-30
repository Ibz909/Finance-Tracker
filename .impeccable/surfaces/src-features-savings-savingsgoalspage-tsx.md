---
version: 1
slug: "src-features-savings-savingsgoalspage-tsx"
primary_target: "src/features/savings/SavingsGoalsPage.tsx"
related_targets: ["src/features/savings/GoalRow.tsx"]
---

## Scope
Savings Goals page, Operate mode. Audience: an everyday user putting money aside for goals; a recruiter with Demo data. Job: see each goal's progress and what it takes to finish, add or withdraw money, and edit, delete or review history. Constraints: presentation only; progress maths, forms, dialogs and storage unchanged.

## Direction contract
THESIS: Goals as a ledger of open rows: how far along each one is, what's left, and the next action, in one line on desktop. Refused: the boxed, shadowed card grid with an icon circle, a "Demo" pill, per-card icon buttons and a shaded timeline box.
OWN-WORLD: The Quiet Ledger (DESIGN.md): near-black grounds, hairline rules, turquoise for the page's single primary, progress, positive amounts and focus; Geist with tabular figures; status in words.
STORY: The visitor reads the total saved line, scans each goal's saved amount against its target with the bar and percentage, reads what's left and the monthly amount needed by the target date, adds money or withdraws in one click, opens History in place, and reaches Edit or Delete from the row's ⋯ menu.
FIRST VIEWPORT: The total line ("£x saved across n goals.") with a filled "Add savings goal". Goals as open rows between hairlines: name with status in words (and "· Demo"), then "£600.00 saved of £1,500.00" and the percentage over the bar, then "£900.00 to go · Save £100.00 a month to reach it by July 2027.", then outlined Add money and Withdraw and the ⋯ menu. One line from 1024px; stacked on phones.
FORM: seed: none (pinned) — owner, 2026-11-26 ("Plan remaining pages"): "Savings: keep existing total line (not promoted to hero)", open rows. Owner, 2026-11-29: the savings page keeps its filled add button now that the top bar's Add transaction is gone from it; then "Approve, build it" to the posted plan (Add money and Withdraw visible, Edit and Delete in the row menu).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review and its verdict.
