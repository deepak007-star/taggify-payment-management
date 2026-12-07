# Taggify Payment Management System — Design Spec

Companion to `Taggify_Payment_Management_System_PRD_v1.3.docx`. The PRD says what the product does; this file says how it looks and behaves. Where the two disagree, the PRD wins on behaviour and this file wins on presentation.

Status: draft for approval. Version 0.2, 04-12-2026. Changes from 0.1: brand palette, confirmed stack, MUI X confirmed, light and dark themes.

---

## 1. Design principles

1. **The phone is the primary screen.** Every screen is designed at 375px first and widened afterwards. Nothing is desktop-only.
2. **Three steps or fewer.** Every task in section 5 finishes in at most three steps. A step is one screen or sheet the user has to act on. If a new feature needs a fourth step, redesign it.
3. **Numbers are the interface.** This is a ledger. Amounts, balances and IDs get the visual weight; decoration gets none.
4. **One way to do each thing.** One create button, one list pattern, one form pattern, one confirm pattern. Users learn it once.
5. **Nothing is hidden behind hover.** Every action is reachable by tap and by keyboard.

---

## 2. Stack and component sources

Confirmed stack: Next.js (frontend), Node.js (API), PostgreSQL (database), shadcn/ui for components, MUI X for desktop grids and charts.

Frontend libraries that follow from that: TypeScript, Tailwind CSS, lucide-react icons, React Hook Form + Zod for forms, `next-themes` for the light/dark switch.

### 2.1 Who supplies what

| Need | Source | Notes |
|---|---|---|
| Buttons, inputs, selects, checkboxes, switches | **shadcn/ui** | All primitives. No MUI buttons or inputs anywhere. |
| Sheets, dialogs, drawers, popovers, toasts | **shadcn/ui** (`Sheet`, `Drawer`, `Dialog`, `AlertDialog`, `Sonner`) | |
| Searchable pickers (agency, page) | **shadcn/ui** `Combobox` (`Command` + `Popover`) | Includes inline "Create new". |
| Date and date-range picking | **shadcn/ui** `Calendar` (range mode) | Free. MUI X's date range picker sits in a paid tier as far as we could tell; confirm on mui.com/pricing before considering it. |
| Mobile lists (below 1024px) | **shadcn/ui** custom `ListRow` (section 6.1) | Cards, not tables. |
| Desktop register tables (1024px and up) | **MUI X Data Grid, Community (MIT)** | Sorting, filtering, pagination, column visibility and CSV export are in the free tier. |
| Dashboard charts | **MUI X Charts, Community** | Bar chart only in v1. Confirm the tier of any feature beyond basic bar/line before relying on it. |
| Page layouts for dashboard, list and detail screens | **MUI Store template as reference** | See 2.2. |

### 2.2 Using the MUI Store

The store (mui.com/store) sells full admin templates built on Material UI, priced roughly $39 to $69 each, with free editions of several (Devias Kit, Mantis Free, Berry Free, Minimal Free, Modernize Free, SaasAble Free, Aurora Free). None targets payments specifically.

Rule: **borrow layout, not code.** Pick one free template (Devias Kit or Mantis Free are the plainest) and use it as the reference for sidebar structure, list/detail page skeletons and settings pages. Rebuild those layouts in shadcn. Do not import the template's theme or components, because that would put two competing visual systems in one app.

### 2.3 Constraints that follow from mixing shadcn and MUI

- MUI brings its own styling engine (Emotion) next to Tailwind. Keep every MUI import inside `components/data/` behind our own wrappers (`RegisterGrid`, `BarChart`). No screen imports from `@mui/*` directly.
- Theme MUI from the same CSS variables in section 3 so the grid and charts share fonts, colours, borders and radius with everything else.
- **Excel export and row grouping in the Data Grid are Premium features** ($599 per developer per year at time of writing). Do not use them. Generate `.xlsx`, PDF and CSV exports on the server instead. The PRD already requires exports to respect permissions, which is a server concern anyway. Agency grouping on screen is done with our own grouped list, not grid row grouping.
- MUI components must follow the app's theme switch. Configure the MUI theme with both colour schemes and bind it to the same `.dark` class that `next-themes` sets, so the grid and charts never show a light surface inside a dark page.
- MUI X is the confirmed choice. The wrappers still mean a later swap to shadcn `DataTable` and `Chart` would be a contained change.

---

## 3. Visual identity

A clean white ledger with one teal accent. It should look like a tool an accountant trusts, not like a startup landing page.

### 3.1 Brand palette (given)

| Name | Hex | Used for |
|---|---|---|
| Primary teal | `#07899A` | Buttons, active navigation, links, primary actions |
| Light icy blue | `#EFF8FA` | Dashboard sections, highlighted panels, banners |
| Pure white | `#FFFFFF` | Main background, tables, content cards |
| Charcoal | `#202A2D` | Headings, primary text, sidebar typography |
| Soft teal border | `#C9E3E7` | Card borders, separators, subtle outlines |

The five brand colours are fixed. Everything else below (muted text, status colours, the whole dark theme) is derived to sit beside them and is open to adjustment.

### 3.2 Colour tokens

Light and dark themes both ship in v1. Tokens are named by role; components never know which theme is active.

```css
:root {
  --background: #FFFFFF;        /* brand: pure white */
  --surface: #FFFFFF;           /* cards, tables, sheets, inputs */
  --panel: #EFF8FA;             /* brand: icy blue. Dashboard sections, banners */
  --foreground: #202A2D;        /* brand: charcoal */
  --muted-foreground: #56676B;
  --border: #C9E3E7;            /* brand: soft teal border */
  --border-strong: #6B979F;     /* input outlines: 3.2:1 on white */

  --primary: #07899A;           /* brand: primary teal. Fills, active nav, icons */
  --primary-foreground: #FFFFFF;
  --primary-text: #06707E;      /* teal used as text on white: links, small labels */
  --primary-subtle: #EFF8FA;

  --success: #1B7A43;           /* Paid */
  --success-subtle: #E6F4EC;
  --warning: #8A5A00;           /* Partially Paid, unallocated */
  --warning-subtle: #FBF1DC;
  --destructive: #B42318;       /* Overdue, reversals, errors */
  --destructive-subtle: #FCE9E7;
  --neutral-subtle: #EEF2F3;    /* Unpaid, inactive */

  --ring: #07899A;
  --radius: 6px;
}

.dark {
  --background: #0F1719;
  --surface: #172124;
  --panel: #13272C;
  --foreground: #E6EEF0;
  --muted-foreground: #9DB0B4;
  --border: #2A3C40;
  --border-strong: #5E7D83;     /* input outlines: 3.7:1 on surface */

  --primary: #2BB3C4;           /* teal lightened to stay visible on dark */
  --primary-foreground: #06262B;
  --primary-text: #5CCAD8;
  --primary-subtle: #12313A;

  --success: #5CC98A;
  --success-subtle: #143524;
  --warning: #E5B35A;
  --warning-subtle: #3A2C10;
  --destructive: #F0857A;
  --destructive-subtle: #3F1A16;
  --neutral-subtle: #222E31;

  --ring: #2BB3C4;
}
```

Rules:

- One accent. Teal is the only brand colour used for actions. Green, amber and red appear only as payment statuses and messages.
- Colour never carries meaning alone. Every status has a text label (section 6.3).
- Components use tokens only. No raw hex values in component code.
- Charts take their colours from tokens: teal for the main series, `--muted-foreground` for comparison series, status colours only when the chart is about status.

Contrast (WCAG ratios, calculated from the hex values):

| Pair | Ratio | Needed | Result |
|---|---|---|---|
| Charcoal on white | 14.7 | 4.5 | Pass |
| Charcoal on icy blue | 13.6 | 4.5 | Pass |
| Muted text on white | 5.9 | 4.5 | Pass |
| **White on brand teal `#07899A`** | **4.16** | 4.5 | **Fails for normal text**; passes 3:1 for large text and icons |
| `--primary-text` `#06707E` on white | 5.8 | 4.5 | Pass |
| `--primary-text` on icy blue | 5.4 | 4.5 | Pass |
| Status text on its badge (Paid, Partial, Overdue) | 4.7 / 5.3 / 5.6 | 4.5 | Pass |
| Input outline `--border-strong` on white | 3.2 | 3.0 | Pass |
| Soft teal border `#C9E3E7` on white | 1.34 | — | Separators only, never an input outline |
| Dark theme: text, muted text, teal text, statuses | 6.1 to 15.4 | 4.5 | Pass |
| Dark theme: input outline on surface | 3.7 | 3.0 | Pass |
| Dark theme: label on teal button | 6.3 | 4.5 | Pass |

- Wherever teal is text on a light background (links, small labels), use `--primary-text`, not the brand teal.
- Button labels on the brand teal are the one failing pair. See open question 1.

### 3.3 Themes

- The app follows the device setting by default. A Light / Dark / System control sits in the user menu (in More on mobile) and the choice is remembered per user.
- The theme is applied before first paint so there is no flash of the wrong theme on load.
- Dark is not an inverted light theme: surfaces get lighter as they come forward (page, then card, then sheet), and borders, not shadows, still separate things.
- Payment proof images and exported PDFs are always shown and generated on white, regardless of theme.
- Every screen and state is reviewed in both themes before sign-off.

### 3.4 Typography

| Role | Font | Size / line height | Weight |
|---|---|---|---|
| Screen title | Google Sans | 20 / 28 | 600 |
| Section heading | Google Sans | 16 / 24 | 600 |
| Body, form labels | Google Sans | 16 / 24 | 400 (labels 500) |
| Secondary text | Google Sans | 14 / 20 | 400 |
| Amounts, IDs, UTRs, dates | Google Sans (tabular figures) | same size as surrounding text | 500 |
| Headline balance (one per screen at most) | Google Sans (tabular figures) | 32 / 40 | 600 |

- Google Sans is a variable font (weights 400–700), used for all text including amounts, loaded through `next/font` so no request goes to Google at runtime.
- Minimum text size is 14px. Inputs are 16px so iOS does not zoom on focus.
- Amounts use tabular figures and are right-aligned in any column so digits line up.
- Check that the chosen font files render the rupee sign (₹) before shipping; fall back to the system font for that glyph if not.

### 3.5 Shape, spacing, depth (workspace style, approved 06-12-2026)

The app follows the Taggify workspace reference (the invoice-taggify client) in everything but colour.

- **Canvas and cards:** an off-white canvas (`#F3F7F8` light, `#0E1416` dark) with flat white cards: 1px border, 16px corners, a very soft shadow. No glass, blur or background animation inside the app; the animated backdrop lives on the sign-in page only.
- **Shell:** 240px sidebar (collapses to a 72px icon rail with the « button), 44px nav rows with 10px corners, the active row tinted teal with teal text; a 70px top bar with the soft grey search field (⌘ K hint), the theme switch and the account chip (initial circle, name, role).
- **Type scale:** display 32/38 bold (-0.03em) for page titles; section 20/28; card title 16/24 semibold; body 14/21; small 13/18; caption 12/16; table headers 11/16 uppercase (+0.04em); KPI numbers 28–32 bold. Amounts, IDs and UTRs use the same sans face with tabular figures (the `font-mono` class maps to it).
- **Controls:** buttons 38px (44px large, 32px small), 10px corners, 13–14px semibold; solid buttons use `--cta` teal, outline buttons are white with a border. Inputs 38px, 10px corners, white fill, teal border and soft halo on focus.
- **Status pills:** 24px, 7px corners, 12px semibold, soft tint with a dot in front.
- **Registers:** one card per register: a tab shelf with counts on a muted band, a filter bar underneath (search, Filters, sort), then 64px rows with hairline dividers or the data grid with 11px uppercase headers.
- **Home:** intro card with a greeting eyebrow, display heading and quick actions; "Needs your decision" tiles; four tinted metric tiles; the Finance pulse panel with the trend chart; status, agency and page panels.
- **Floating "+":** bottom-right on desktop, centre of the bottom bar on phones.
- **Spacing:** 24px inside cards, 24px between sections, 32px page padding on desktop.

### 3.6 Formatting

- Currency: Indian grouping with two decimals, e.g. `₹1,00,000.00`. Use `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`.
- Dates: `DD-MM-YYYY`. Timezone Asia/Kolkata.
- IDs are shown in full and can be copied with one tap. Never truncate an ID or a UTR.

---

## 4. Layout and navigation

### 4.1 Breakpoints

| Width | Layout |
|---|---|
| 375 to 767 | Single column. Bottom tab bar. Lists as rows. Forms open as full-height sheets. |
| 768 to 1023 | Single column, wider padding. Bottom tab bar stays. Forms open as right-side sheets (480px). |
| 1024 and up | Left sidebar (232px). Registers switch to the data grid. Detail opens in a right-side sheet so the list stays visible. |

No horizontal page scroll at any width. Test at 375, 768, 1024 and 1440.

### 4.2 Mobile bottom bar (five slots)

| Slot | Admin | Super Admin |
|---|---|---|
| 1 | Home | Home |
| 2 | Campaigns | Users |
| 3 | **Add** (centre, primary) | **Add** |
| 4 | Payments | Audit |
| 5 | More | More |

- **Add** opens a short menu: New payment, New campaign, New agency, New page (Super Admin also sees New user). Items the user lacks permission for are not shown.
- **More** holds everything else: Agencies, Pages, Reports, Business Settings for Admin; plus Access & Permissions and the business modules for Super Admin oversight.
- The bar respects the device safe area, and page content has bottom padding equal to the bar height so nothing sits underneath it.

### 4.3 Desktop sidebar

Same items as the PRD navigation table, in that order, with labels always visible. A single "New" button sits at the top of the sidebar and opens the same Add menu.

### 4.4 Role-based visibility

Navigation shows only what the signed-in user can open. If a user reaches a URL they cannot access, show the permission-denied state (section 7.4), not a blank page or a redirect loop. The backend still enforces every permission; the UI only reflects it.

---

## 5. User flows (maximum three steps)

Each row is the complete task from any screen.

| Task | Step 1 | Step 2 | Step 3 |
|---|---|---|---|
| Record a payment | Add → New payment | Fill agency, date, amount. Save unallocated, or continue. | Allocate to campaigns → Save |
| Allocate a saved payment | Open the payment | Tap Allocate, set amounts | Save |
| Create a campaign | Add → New campaign | Fill agency, page, date, amount | Save |
| Create an agency or page | Add → New agency / page | Fill name | Save |
| Reverse an allocation | Open the payment or campaign | Tap the allocation → Reverse | Enter reason → Confirm |
| Find a campaign | Campaigns | Search or filter | Tap the row |
| Export a report | More → Reports | Choose report and filters | Export → choose format |
| Add a user (Super Admin) | Add → New user | Fill name, login, pick a permission preset | Save |
| Change permissions (Super Admin) | Users → tap user | Toggle permissions | Save |

How the forms stay short:

- **Only mandatory fields are shown at first.** Optional fields sit under a "More details" disclosure that remembers whether the user last left it open.
- **Create while picking.** If the agency or page does not exist, the picker offers "Create 'name'" and adds it without leaving the form.
- **Sensible defaults.** Dates default to today. A payment opened from an agency screen has that agency filled in. A campaign opened from a page has that page filled in.
- **Allocation fills itself.** On the allocation step, "Fill oldest first" spreads the payment across that agency's outstanding campaigns by campaign date. The user adjusts amounts rather than typing all of them.

---

## 6. Core components

### 6.1 List row (mobile registers)

Used for campaigns, payments, agencies, pages and users. One row is one tap target, at least 64px tall.

```
┌──────────────────────────────────────────────┐
│ Acme Media                       ₹50,000.00  │  primary label        amount (tabular)
│ CMP-0142 · @foodiesdaily · 12-11-2026        │  ID · page · date (secondary)
│ [Partially Paid] [Overdue]   Due ₹20,000.00  │  status badges        outstanding
└──────────────────────────────────────────────┘
```

- Rows are separated by a 1px border, not placed in individual floating cards.
- The whole row opens the detail view. There are no per-row menus or swipe actions.
- Payment rows show Amount Received on the right and "Unallocated ₹x" on the third line when it is above zero.

### 6.2 Register toolbar

Sits above every list: a search field, a Filter button showing the count of active filters, and a Sort control. Filters open in a bottom sheet on mobile and a popover on desktop. Active filters appear as removable chips under the toolbar so the user can always see why the list is short.

### 6.3 Status badges

| Status | Label | Style |
|---|---|---|
| Unpaid | Unpaid | Neutral background, ink text |
| Partially Paid | Partially Paid | Warning-subtle background, warning text |
| Paid | Paid | Success-subtle background, success text, check icon |
| Overdue | Overdue | Destructive-subtle background, destructive text, clock icon |
| Inactive | Inactive | Neutral background, muted text |

Overdue is shown **next to** Unpaid or Partially Paid, never in place of it, and only when a due date exists and has passed.

### 6.4 Forms

- Label above every field. Placeholders are examples only, never the label.
- Amount fields: `inputmode="decimal"`, a fixed ₹ prefix, right-aligned tabular digits, formatted on blur.
- Validate on blur and again on submit. The error message sits directly under its field, and focus moves to the first invalid field.
- The primary button is pinned to the bottom of the sheet above the keyboard, full width on mobile. It shows a spinner and is disabled while saving.
- Closing a sheet with unsaved changes asks for confirmation.

### 6.5 Allocation panel

The most important screen in the product.

```
Payment PAY-0031 · Acme Media
Received        ₹1,00,000.00
Allocated         ₹70,000.00
Unallocated       ₹30,000.00     ← updates as the user types

[ Fill oldest first ]

CMP-0142 · 12-11-2026    Outstanding ₹20,000.00    [ ₹ 20,000.00 ]
CMP-0150 · 20-11-2026    Outstanding ₹50,000.00    [ ₹ 50,000.00 ]
CMP-0158 · 28-11-2026    Outstanding ₹40,000.00    [ ₹       0.00 ]

[ Save allocation ]
```

- The three-line summary stays pinned at the top while the campaign list scrolls.
- Only campaigns of the payment's agency with an outstanding balance are listed.
- An amount field cannot go above the campaign's outstanding or the payment's remaining unallocated amount. The limit is stated in the error, e.g. "Maximum ₹20,000.00, the outstanding on this campaign".
- Leaving money unallocated is allowed. The button label then reads "Save, ₹30,000.00 unallocated" so the result is clear before the tap.

### 6.6 Detail view

One layout for campaign, payment, agency and page: a header with ID, name and status; the key figures; then a chronological history (allocations for campaigns and payments, campaigns and payments for agencies). Actions sit in the header: one primary button plus an overflow menu for Edit, Reverse and Cancel.

### 6.7 Confirmations

- Anything that changes money after the fact (reverse, cancel, UTR duplicate override) uses `AlertDialog` with a required reason field. The confirm button names the action, e.g. "Reverse ₹20,000.00".
- Ordinary saves show a toast, e.g. "Payment PAY-0031 saved". No confirmation dialog for routine creation.

---

## 7. Screens

### 7.1 Dashboard

Not a grid of identical KPI cards.

- **Top:** the date filter and its basis label, e.g. "This month · by campaign date". Agency and page filters sit behind the Filter button.
- **Headline:** Outstanding, as the single large number on the screen, on an icy-blue `--panel` band.
- **Ledger strip:** a plain five-line list directly below it: Total Campaign Value, Received / Allocated, Outstanding, Unallocated Payments, Overdue. Each line is tappable and opens the matching filtered register or report. Lines that use payment date instead of campaign date say so.
- **Campaigns by status:** four counts in a row (Unpaid, Partially Paid, Paid, Overdue), each a link to the filtered Campaign Register.
- **Charts (MUI X Charts, on every screen size):** Booked vs received trend for the last 12 months (area lines: booked by campaign date in muted grey, received by payment date in teal); Campaigns by status donut with a text legend beside it and Overdue as a separate line; Agency-wise outstanding bars (top 10); Top agencies by campaign value bars; Page-wise value bars (campaign value in teal, outstanding in amber). Every chart card has a one-sentence empty state and respects reduced motion.
- **Payments received:** this month and this financial year, two figures.

Super Admin's dashboard adds a system line: active users, suspended users, and last five access-related audit events.

### 7.2 Registers (Campaigns, Payments, Agencies, Pages)

Toolbar (6.2), then list rows on mobile or the data grid on desktop. The Campaign Register has an "Group by agency" toggle which shows an agency header row with campaign count, total value, allocated and outstanding, followed by that agency's campaigns.

Columns follow the PRD list views exactly (sections 7.1 and 8.3 of the PRD).

### 7.3 Reports

A list of the seven reports. Tapping one opens its filter form with a live preview underneath and an Export button offering Excel, PDF and CSV. Every export carries the report title, date basis, generation date and currency, as the PRD requires.

### 7.4 Screen states

Every list and detail screen defines all four:

| State | Design |
|---|---|
| Loading | Skeleton rows in the shape of real rows. No full-screen spinner. |
| Empty | One sentence and the create action, e.g. "No payments recorded yet." with a New payment button. No illustrations. |
| Error | What failed and a Retry button. Keep any data already on screen. |
| Permission denied | "You do not have access to this. Ask a Super Admin if you need it." with a link back to Home. |

### 7.5 Users and permissions (Super Admin)

- User list uses the standard list row with a status badge (Active, Suspended, Deactivated).
- The permission editor is a list of the PRD's eight permission areas. Each area is a row with View, Create, Edit and Delete switches (or the area's own actions, such as Reverse and Export). Presets ("Full operations", "Read only", "Payments only") set the switches in one tap and can then be adjusted.
- Deleting a user explains the consequence in the confirmation: "Their past entries and audit history are kept."

### 7.6 Audit log

A read-only register: actor, action, record ID, time. Tapping a row shows before and after values side by side on desktop, stacked on mobile, with changed fields marked.

---

## 8. Content and tone

- Buttons are verbs describing the result: "Save payment", "Allocate", "Reverse allocation". Never "Submit" or "OK".
- Error messages say what happened and what to do: "This UTR is already on PAY-0018. Enter a reason to save it anyway."
- Use the PRD's terms consistently: Agency, Page, Campaign, Payment, Allocation, Unallocated, Outstanding. Do not introduce synonyms such as "client", "invoice" or "balance due".
- Sentence case everywhere. No exclamation marks.

---

## 9. What to avoid

- Purple or indigo, and colour per action: teal is the only action colour.
- Cards inside cards. Emoji as icons or in copy. Greeting banners.
- Charts added to fill space; every chart answers a question a list cannot.
- Centre-aligned body text and marketing words in the interface.
- Placeholder data such as "John Doe" or "Lorem ipsum" in any mockup.
- (Glass, blur, glow shadows and the animated backdrop were added at the user's request on 04-12-2026 and are now part of the style.)

## 10. Motion

- Sign-in backdrop drifts slowly (20–40s loops); the app itself has no background animation. Pages fade and rise in (260ms); list rows stagger in; dashboard panels pop in.
- Buttons press to 98%; tiles and rows change border or background on hover; the floating "+" spins into an × and its options pop out one by one.
- Sheets and dialogs slide and fade in 200ms.
- Everything stops under `prefers-reduced-motion`, charts included.

## 11. Accessibility and touch

- Touch targets are at least 44×44px with 8px between adjacent targets.
- Every interactive element has a visible focus ring (2px, `--ring`).
- Full keyboard operation on desktop: Tab order follows visual order, Esc closes sheets and dialogs, Enter submits forms.
- Form fields have programmatic labels. Errors are announced through `aria-live`.
- Tables and grids use proper header cells. Status badges are text, so screen readers read them.
- Zoom is never disabled. Layouts hold at 200% text size.

---

## 12. Design sign-off checklist

- [ ] Every flow in section 5 completes in three steps or fewer on a 375px screen.
- [ ] No horizontal scroll at 375, 768, 1024 or 1440.
- [ ] All amounts show ₹ with Indian grouping and two decimals; all dates show DD-MM-YYYY.
- [ ] Each list and detail screen has loading, empty, error and permission-denied states.
- [ ] Overdue appears alongside the payment status, never replacing it.
- [ ] The allocation panel blocks over-allocation and states the limit in the message.
- [ ] Navigation shows only what the signed-in role can open.
- [ ] No `@mui/*` import outside `components/data/`; no Premium or Pro MUI X feature in use.
- [ ] Contrast checked in both themes: body text 4.5:1, large text and icons 3:1.
- [ ] Every screen and state reviewed in light and dark, including the MUI grid and charts.
- [ ] No flash of the wrong theme on load.
- [ ] Nothing from section 9 is present.

---

## 13. Open questions

1. Button contrast: white labels on the brand teal `#07899A` are about 4.2:1, slightly under the AA threshold. Keep the brand teal on buttons as is, or use the darker `#06707E` for button fills so labels pass?
2. Are the derived colours acceptable: the status green, amber and red, and the dark theme palette in section 3.2?
3. Is there a Taggify logo, and does it have a version for dark backgrounds?
4. Which permission presets should exist for Admin users (section 7.5)?
