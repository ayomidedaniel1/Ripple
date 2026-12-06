# Ripple design specification

### Prompt 10 implementation note

The desktop workbook/margin design is preserved. At widths up to 1000px, explicit Sheet, Inspect and Canvas buttons switch visible surfaces without unmounting the editor. Tablet uses the same panel controls instead of an overlay drawer: this keeps focus and live SDK dimensions simpler and avoids a second modal interaction model. Inspect retains text references, coverage, paths and changed-value rows. Native modal confirmations protect discard and unsaved navigation, with initial cancel focus, Tab containment, Escape and trigger focus restoration. Existing reduced-motion behavior remains; no global shortcuts were added. Error-like formula outputs are qualified rather than asserted to be typed engine errors.

**Direction: a workbook with margin notes.** Keep the sheet wide and familiar. Give each investigation a narrow, dark margin where the reader can follow a reference, inspect a changed value or pin an outcome. A single orange line connects the edited address to its observed consequences. The most important piece of type in that margin is the cell address: it lets someone verify the explanation in the workbook.

This is a proposed interface for the milestones in [PROMPTS](../PROMPTS.md). Its primary reader is someone reviewing a financial model who knows how to edit a cell and wants to establish why profit moved. Scope, snapshot ownership and freshness follow the [architecture](ARCHITECTURE.md) and [SDK feasibility gates](FEASIBILITY.md).

## What the references taught us

Inspected live on 2026-11-19 with Playwright at 1440 × 900 and 390 × 844 CSS pixels. Fonts and heading sizes below come from computed styles. Screenshots are reference evidence for this specification.

| Reference | Observed | Decision for Ripple |
| --- | --- | --- |
| Knotch | Inter Display drops from 70px to 45px in the hero. White type, gray supporting text and a small blue accent sit on near-black. A tall, centered introduction gives way to a left-aligned heading and three dark workflow cards. Each card pairs a miniature interface with its explanation. Scrolling into this group showed cards arriving at different times. On the phone the heading wraps to three lines, navigation collapses and the two hero actions still fit side by side. [Desktop](evidence/prompt-02/knotch-desktop.jpg) · [Cards](evidence/prompt-02/knotch-cards.jpg) · [Phone](evidence/prompt-02/knotch-phone.jpg) · [Live](https://knotch.framer.ai/) | Give one edit enough space to read as a sequence. Use the actual seed's source, formula and outcome as the demonstration. Keep their captions visible throughout. The reference's small, dim simulated controls lose legibility in a dense editor. |
| Reflex Services | Satoshi hero type steps from 64px to 38px. Violet light behind the heading gives way to a flat, darker list. The service rows have a common left edge, illustration, short description, right-aligned result and an arrow. They repeat at roughly 180px intervals on desktop. The phone stacks the hero actions and reveals the next section below. The page reported running animations, and clicking the first FAQ disclosed its answer inline. [Desktop](evidence/prompt-02/reflex-desktop.jpg) · [Service rows](evidence/prompt-02/reflex-services.jpg) · [Phone](evidence/prompt-02/reflex-phone.jpg) · [Live](https://reflex-template.framer.ai/services) | Align metric labels, units and figures down a common edge. Let a row expand to show its formula and provenance only when requested. Use generous vertical pacing on Home and short rows in the inspector. Reserve emphasis for the selected path and keep numeric text on opaque surfaces. |

**Univer changes the layout decision.** In its public editable comparison, the grid was a canvas with native row and column headers. The showcase intentionally hides much of the editor chrome. Clicking E4, pressing F2, Ctrl+A, typing 7 and pressing Enter changed bookings from 18 to 7, availability from 6 to 17, and selection to E5. Ctrl+Z restored 18 and 6. Those observations apply to that showcase. Ripple's installed preset, formula bar, clipboard, shortcut scope and focus return need their own browser checks in Prompt 04. [Before](evidence/prompt-02/univer-edit.jpg) · [Commit](evidence/prompt-02/univer-commit.jpg) · [Undo](evidence/prompt-02/univer-undo.jpg) · [Official playground](https://office.univer.ai/playground/sheets/read-only) · [Selection guide](https://docs.univer.ai/guides/sheets/features/core/range-selection)

## Visual language

Use a plain **Ripple** wordmark in Instrument Sans with a single short orange rule underneath on Home. Carry that rule into the workspace as the active tab underline and into the graph as the selected path. Keep the sheet's native selection treatment. The product's visual signature is the recurring relationship between a source address and its outcome.

| Token | Light surface | Dark surface | Use |
| --- | --- | --- | --- |
| page | #F5F3EE | #151715 | Surrounding field |
| surface | #FFFFFF | #202320 | Lists, inspector and dialogs |
| inset | #EBE9E2 | #2B2E2B | Read-only fields, selected neutral row |
| text | #1C201D | #F6F4ED | Headings, values and button labels |
| secondary | #515A52 | #B6BDB5 | Addresses, units and metadata |
| divider | #D3D6CF | #424842 | Decorative rules |
| control border | #737D73 | #869086 | Required control boundaries |
| accent / focus | #A63A0C | #FF995F | Active link, chosen path, focus ring |
| accent fill / label | #A63A0C / #FFFFFF | #FF995F / #201810 | Primary action |
| error | #94352D | #FFADA6 | Error icon and explanatory text |

Use dark for Home's opening and the workspace margin, light for the project index and native sheet. Limit any gradient to the opening background, from dark page to dark inset. Metric direction has a sign, a unit and “increase” or “decrease” in accessible text. Orange shows investigation focus regardless of financial direction.

| Type role | Family and weight | Size / leading, px |
| --- | --- | --- |
| Home headline | Instrument Serif 400, Georgia fallback | 76/78 desktop, 56/60 tablet, 42/46 phone |
| Section / project heading | Instrument Sans 600, system sans fallback | 32/38, 28/34 on phone |
| Panel heading / metric | Instrument Sans 600, tabular digits for figures | 18/24 and 28/32 |
| Body / control / metadata | Instrument Sans 400 / 550 / 500 | 16/24, 14/20, 13/18 |
| Address / formula | IBM Plex Mono 400, monospace fallback | 13/20, selectable text |

Use spacing steps of 4, 8, 12, 16, 24, 32, 48, 64 and 96px. Home and Projects share a 1200px maximum width and 12 columns with 24px gutters. At 768–1199px use eight columns and 20px gutters. Below 768px use four columns and 16px gutters. Page insets run 48/24/16px. Use 96/64/48px between marketing sections. The full-width workspace has 16px panel insets, 12px between related controls, 8px between label and value. Use 1px dividers, 6px control corners, 10px panel corners and a 2px focus ring offset by 2px. Reserve shadows for overlays.

## Surface map and wireframes

| Surface | Wide composition and first action | At phone width |
| --- | --- | --- |
| **Home** | Top band with wordmark and Projects link. In the first six columns, a two-line question (“What changes when CAC rises?”), one sentence and **Open demo**. In the other six, a crop of the real seed showing the input and one linked profit result. Below, one full-width worked example pairs formula, observed change and a source link. Open demo enters the seed workspace at CAC. | Question, action, then the same source/result pair in reading order. Keep the action above the preview. When the live preview is unavailable, show an explicitly captioned recording or still with its capture state. |
| **Projects / demo entry** | On a paper field, place “Projects” above one featured demo row with its model name, sheet summary and **Open demo**. Follow with a semantic list of saved project names, head revision and last saved time. Clicking the name opens its saved head. Order by recent save. | Stack demo then saved rows. Put revision and date beneath each name. The whole name link gets a generous target. Long names wrap and push metadata down. |
| **Investigation workspace** | A 56px top bar contains Projects, model name, active baseline or scenario, save status and scenario actions. Below, a flexible sheet occupies the left (minimum 640px); the 360–400px right margin contains selection context, investigation tabs and a compact pinned summary. See panel anatomy below. | Show model and scenario on two lines. Sheet, Inspect and Canvas become mutually exclusive views. Default to Inspect for an opened result link. Keep scope, selected address and **Show in sheet** within reach. Display the workbook in a dedicated sized viewport. Tab switches preserve its live instance and selection. |

**Margin anatomy.** At the top, show the selected sheet/address, formatted value and selectable formula with a full-text disclosure for long expressions. Below, **Dependencies** opens a bounded upstream/downstream neighborhood, with arrows from input to consumer and a list of the same links. **Changes** opens the impact inspector. Its header names the comparison base and the edit origin. Each row shows metric, baseline, scenario, signed change and unit. Clicking it selects the associated cell and exposes the supported path. At the foot, a pinned profit/runway summary links to **Impact Canvas**, a dedicated view with source addresses, before/after figures and optional charts. The demo starts with those two outcomes pinned as seed configuration. The general empty canvas offers **Pin selected cell**.

**Tablet and short screens.** From 768–1199px, keep the native editor full width. Inspect opens a 360px end drawer with a close button and Return to sheet. Dismiss the drawer before sending focus to a target cell. At short heights give the panel one internal scroll region and move its pinned summary into the content flow. On phones switch relationship browsing to a linear path list by default. Long formulas wrap in the expanded reader. Confine two-dimensional scrolling to the workbook or graph viewport. Never scale the native canvas with CSS transforms.

## Investigation flows

| Trigger | Visible result | Focus and recovery |
| --- | --- | --- |
| Select a cell or follow an address | Updates context. A literal input shows its downstream consumers. A formula shows inputs and consumers. Distinguish “No dependents found in checked scope” from “Reference could not be resolved.” | Preserve grid focus on pointer/arrow-key selection. An explicit **Show in sheet** activates the sheet, scrolls to the cell and returns focus there. Keep a back action to the investigation. |
| Start scenario | Named draft opens from an immutable saved revision. Header and Changes both identify the base revision. | Focus returns to the selected cell. Save status distinguishes editing, unsaved, saving and saved revision. |
| Commit an input edit | Changes retains the edited address while selection may advance. Show “Calculating…” until the latest generation settles. Then emphasize its verified path and publish observed rows and pins together. | A later edit cancels stale presentation. Undo/redo uses native workbook history. A zero delta reads “Unchanged”; a zero baseline omits percent and gives the reason. |
| Inspect or pin a result | A click on profit expands baseline, current, unit, formula and source. **Pin** adds its address to Canvas. Pin controls support remove and move up/down. | Keyboard users can perform the same operations through buttons. A deleted source leaves an unavailable pin with remove/reselect actions. |
| Discard or apply | Discard dialog names the draft and base. **Keep scenario** is initially focused. Confirm returns to the captured base and its pinned values. **Apply as new revision** shows the new revision only after server acknowledgement. | Restore focus to the scenario switcher and announce the outcome. A 409 keeps the draft and offers review of the current head. |

### Thirty seconds with the demo workbook

| Elapsed | Person operating the demo | What a viewer should be able to verify |
| --- | --- | --- |
| 0–5s | Open the demo, start a scenario on the seed baseline. | CAC is selected, baseline revision is named, and the two pinned outcomes show the starting profit and runway. |
| 5–10s | Edit CAC to a higher valid amount and press Enter. | Native selection advances. The inspector keeps CAC as the origin and identifies the pending comparison. |
| 10–16s | Follow the highlighted downstream branch. | The source address and intermediate formula are legible. Edges use actual workbook references. |
| 16–22s | Read profit and runway changes, then open Impact Canvas. | Both rows show old and new values with currency/month units. Pins match the same settled comparison. No scripted target number or assumed sign. |
| 22–30s | Discard the scenario and confirm. | The original revision, CAC and both pinned baseline figures return. The draft label disappears and the return to baseline is announced. |

Timing is a rehearsal target. A slow calculation keeps its pending state. The seed and guided selection should make the flow repeatable without timers, forced scroll or synthetic edits.

## Components and behavior

| Priority / milestone | Build as a reusable component | Contract |
| --- | --- | --- |
| P0 · 03–04 | Route shell, project navigation, status line, workbook host, selection context | Stable host dimensions and identity. Status has text. Formula and address can be selected/copied. |
| P0 · 05–07 | Project row, revision/save receipt, investigation tabs, dependency node/list, comparison row | Common sheet-address button. Nodes distinguish input/formula, selected outline and partial coverage. Values align by unit and decimal precision. |
| P0 · 08–09 | Scenario switcher, discard dialog, pin control, canvas metric and chart | Named comparison baseline. Pin stores source. Charts include labeled baseline/scenario series and equivalent numeric table. |
| P1 · 10–12 | Scoped command menu, responsive disclosures, Home proof panel | Offer actions valid for the selection. Context menus have an ordinary button equivalent. Marketing links and previews use the released demo. |

**Controls and accessibility.** Primary actions use accent fill. Secondary actions have a visible border. Destructive confirmation names the operation. Hover adds inset fill, pressed darkens the fill, focus adds the ring, disabled actions have adjacent reason text where needed. Aim for 44px touch targets and at least 32px desktop controls. Meet 4.5:1 text and 3:1 meaningful graphic/control contrast. Use headings, landmarks, skip links, semantic comparison tables and native button names. A scoped toolbar gives keyboard paths to Sheet, Inspect and Canvas. Tab arrows move within a focused tablist only. Escape dismisses the top Ripple overlay and returns focus to its opener. Inside Univer let the SDK handle editing, Escape, arrows, Tab, Enter, clipboard and undo/redo. Keep Ripple shortcuts inactive during composition or cell editing. Provide readable selected-cell details and relationship lists outside canvas rendering. Announce one settled summary politely without interrupting typing.

| State | Presentation and action |
| --- | --- |
| No projects / no selection | Keep the demo entry usable. Say “No saved projects yet.” In the inspector prompt “Select a cell to inspect its formula and inputs.” |
| Loading / calculating | Reserve final panel dimensions. Use static skeleton rows for project metadata. During recalculation label previously settled figures with their prior scope or withhold them. |
| Partial / error / no change | Show partial coverage with a dashed edge and text reason, e.g. dynamic reference. Show the actual spreadsheet error and source address. A successful comparison with no changes has its own state. |
| Unavailable API / failed save | Keep the dirty workbook open, show the failed operation, last saved revision and Retry. An unavailable project list has an error state distinct from an empty list. |
| Calculation timeout / stale head | Mark current comparison unavailable, preserve the source edit and offer retry. On save conflict show expected and current revisions and retain the draft for review. |

**Motion.** Use a single 160ms ease-out opacity transition to emphasize the verified edge, followed by a 120ms emphasis on updated inspector and pin values. Publish numbers atomically before styling them. Avoid counting through invented intermediate values. Render unchanged values in place. Under reduced motion use instantaneous outlines, signed deltas and text status. Disable animated edges, skeleton shimmer, auto-pan and smooth scrolling. The native grid stays outside Ripple animation.

## Visual acceptance checklist

- [ ] At 1440×900, Home shows the question, Open demo and a legible source/outcome pair. Projects shows demo and saved work with distinct actions.
- [ ] At 1024×768, the inspector drawer can open, close and return to the same cell. At 390×844 and 320px width, each surface reflows without horizontal page scroll. Test long project names, quoted sheet names and wrapped formulas at 200% zoom.
- [ ] Desktop workspace shows scenario/base identity, native sheet, selected address, relevant investigation tab and access to pins. Native formula bar, sheet tabs and scrollbar remain reachable.
- [ ] A keyboard-only pass covers entry → scenario → edit → graph/list → result → pin → discard. Verify F2, text selection, Enter, Escape, arrows, copy/paste and undo/redo inside the actual installed editor. Check visible focus and return from every overlay.
- [ ] Across a cross-sheet edit and two rapid edits, selection and edit origin remain distinguishable. Only settled values reach rows and pins. Coverage limits, timeouts, errors and zero denominators have readable states.
- [ ] Test the thirty-second sequence using real seed values. Compare the pinned numbers against the corresponding cells before editing, after recalculation and after discard.
- [ ] Capture empty, loading, unsaved, failed save and conflict states. Verify Retry retains edits and a conflict never claims success.
- [ ] Measure rendered text/control contrast, inspect a chart through its table, and check a screen reader's settled summary. Repeat with reduced motion and confirm that every change remains identifiable.

## Prompt 09 implemented canvas

The canvas is a named section below the investigation workspace, reached from the Impact Canvas anchor. A paper surface separates outcomes from the dense dark inspector. At desktop widths metric/chart panels form a two-column grid; on phones they stack with 44px controls and bounded table scrolling. Source sheet/address, named baseline/current context and a visible comparison table remain adjacent to every visualization. The empty state leads with selecting and pinning an actual outcome. Layout save state is distinct from workbook save state.

Move earlier/later buttons provide reorder without requiring drag gestures. Metric, bar and line views share one source contract. No visual value interpolation runs; charts render settled numbers immediately and new pins use a short opacity entrance, disabled for reduced motion. Existing application fonts and palette remain unchanged. The native workbook retains its own keyboard and scrolling behavior. The implementation does not seed placeholder charts or a prepopulated saved layout.
