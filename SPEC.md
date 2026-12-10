# Container Intake — v1 Spec

## Problem
Encoding a container (~850 rows / ~800 SKUs) into the POS takes 1–2+ weeks because the
work runs off one printed list. Only one person can effectively work at a time, and an
item that arrives from the warehouse is often not on the page the encoder is holding.

## Goal
A shared web app: upload the costing Excel once, then several encoders search, claim,
price, and record item codes at the same time. Prices are computed and copied to the
clipboard in one click, then pasted into the POS by hand (the POS has no import).

## Decisions (from grilling session, 2026-12-09)
| Topic | Decision |
|---|---|
| POS integration | None. Manual entry; app provides per-field copy buttons. |
| Encoding PCs | Windows + Chrome/Edge. Mini window stays on top of the POS (see screen 5b). |
| Hosting | Cloud, free tier (Next.js on Vercel + Supabase Postgres/Realtime). |
| Users | 2–5 encoders, pick name + PIN login. |
| Warehouse check | Stays outside the app in v1. |
| Cost basis | `COST BOX SLL` is already landed cost per box/case. |
| Unit | Pieces-per-case prefilled from Excel col D (`Pack Description` numeric); encoder can edit after checking the physical item. |
| Margin | Global settings only: retail factor 0.55, wholesale factor 0.65. |
| Rounding | Nearest 5 (half-up), minimum 5. 18.18→20, 21.4→20, 33→35, 22.5→25. |
| Existing items | Always overwrite cost + both prices in POS. |
| Concurrency | Claim on open: shows "In progress – <name>" live to everyone; auto-release after idle timeout (default 15 min). |
| Memory | Remember supplier SKU → our item code across containers; suggest it next time. |
| Duplicate SKU rows | Keep as separate rows. If an item code is already used in this container with a different price, warn and show both so encoder decides. |
| Exceptions | (a) Add an item not found in the list; (b) edit/undo a done item. |
| Output | Excel export: original columns + item code, cost/pc, retail/pc, wholesale/case, encoded by, timestamp. |

## Pricing math (per row)
```
case_cost      = COST BOX SLL                  (landed, per box/case)
pcs            = pieces per case               (prefill col D, editable)
cost_pc        = case_cost / pcs               (shown, copied to POS)
retail_pc      = round5(cost_pc / retail_factor)     # 0.55
wholesale_case = round5(case_cost / wholesale_factor) # 0.65
round5(x)      = max(5, 5 * floor(x/5 + 0.5))
```
Example: case 240, 24 pcs → cost/pc 10.00, retail/pc 20, wholesale/case 370.
UI shows raw (unrounded) values and gross margin % next to the rounded ones.
Cost/pc copy value: 2 decimals.

## Source file format (Bestway invoice, sample: `BESTWAY FINAL INVOICE 2.xls`)
Single sheet, header row 1, 17 columns. Used columns:
- A `SKU Code` (supplier SKU, numeric) — matching key across containers
- B `SKU Description`
- C `Pack Description` text (e.g. "1 x 6", "12 x 1")
- D `Pack Description` numeric = pieces per case
- E `Quantity` (cases)
- M `COST BOX SLL` (landed cost per case)
- N/O retail/wholesale per box (ignored; app recomputes)
Rows with empty SKU are skipped (totals at the bottom). Supports .xls and .xlsx.
Upload screen shows a preview with column mapping (auto-detected by header name) so
future files from other suppliers can be mapped.

## Sequence numbers (warehouse tape labels)
On upload the app sorts rows by description A→Z (ties: original row order) and assigns
`seq` 1..N. Seq is frozen after upload — it is written on tape on the physical items.
- If the uploaded file already has a sequence column (first column numeric, header like
  "No"/"Seq"/"#"), the app keeps those numbers instead of re-sorting.
- Duplicate-SKU rows each get their own seq.
- Items added later ("not in list") get the next number after the current max.
- Search: typing a bare number (e.g. `245`) jumps straight to that seq. Primary lookup.
- "Warehouse list" export (Excel + printable): Seq, Description, Pack, Qty — given to
  the warehouse manager to label items.

## Item states
`pending` → `in_progress` (claimed by user, with timestamp) → `done` (item code saved)
Done items can be reopened (edit/undo), logged in history.

## Screens
1. **Login** — pick name, enter PIN.
2. **Containers** — list + "Upload Excel" (manager), progress bar (done / total).
3. **Work list** — big search box (description or SKU, fuzzy, word-order independent);
   filters: pending / in progress / done / mine; live updates.
4. **Item panel** — description, qty, pcs/case (editable), copy buttons:
   `Description` `Cost/pc` `Retail/pc` `Wholesale/case`; suggested item code from
   history; item-code input + "Done"; duplicate-code warning.
5. **Add missing item** — description, pcs, case cost, qty, note.
5b. **Pop-out mini window (always on top)** — "Pop out" button opens a compact window
   via the Document Picture-in-Picture API (Chrome/Edge 116+, encoding PCs are
   Windows + Chrome/Edge). It floats above the POS while encoders switch apps.
   Contents: search box, current item, 4 copy buttons, item-code input + Done, "Next".
   Must be opened by a click (browser rule); closes with the main tab, so the main tab
   stays open (minimized is fine). Fallback for unsupported browsers: normal small
   window + Windows PowerToys "Always On Top" (Win+Ctrl+T).
6. **Settings** — margin factors, idle timeout, users/PINs.
7. **Export** — download Excel for purchaser.

## Data model (Supabase)
- `users(id, name, pin_hash, role)`
- `settings(retail_factor, wholesale_factor, claim_timeout_min)`
- `containers(id, name, source_filename, uploaded_by, created_at)`
- `items(id, container_id, row_no, supplier_sku, description, pack_text, pcs_per_case,
   qty_cases, case_cost, status, claimed_by, claimed_at, item_code, cost_pc, retail_pc,
   wholesale_case, done_by, done_at, is_added, note)`
- `sku_map(supplier_sku, item_code, last_description, last_retail_pc, last_wholesale_case, updated_at)`
- `item_history(item_id, user_id, action, old, new, at)`
- (optional) `pos_items(item_code, description)` — see open question.

## Implementation notes (v1)
- Next.js 16 (App Router) + shadcn/ui (base-nova) + Supabase Postgres (project `container-intake`, eu-west-2).
- All DB access is server-side with the secret key; RLS on with no policies, so the public key reads nothing.
- Login: name + bcrypt PIN, signed JWT cookie (14h), lockout 5 min after 5 wrong PINs.
- Claim/release/complete/undo/add are atomic Postgres functions (`claim_item` etc.).
- Live updates: polling every 3s for rows changed since last poll (5s overlap). The poll timer
  runs in the pop-out window when open, so a minimized main tab isn't throttled.
- Excel parsed in the browser (SheetJS); file never leaves the PC except as parsed rows.

## Out of scope for v1
Warehouse receiving, per-item/category margins, POS import/API, barcode scanning
(Excel has no barcodes), multi-currency.

## Resolved
- POS cannot export its item list → no `pos_items` table; encoders check existence in
  the POS manually. Memory comes only from `sku_map` built by this app.
