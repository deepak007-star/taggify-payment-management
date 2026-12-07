# Taggify Payments — UI/UX redesign brief

Everything a designer needs to redesign the app from scratch: what the product does, who uses it, every screen and what is on it, the rules the design must respect, and what is weak today.

This describes the app as it is built now. Sections 1 to 5 are fixed product behaviour. Sections 6 to 9 list what exists on each screen (content you must carry over; the layout is yours to change). Section 12 lists the current problems worth solving.

---

## 1. The product in one page

Taggify Payments is an internal ledger for a business that runs paid campaigns on social media pages. It answers one question: **who owes us money, for which campaign, and what have they paid?**

- An **agency** books a **campaign** on one of its **pages** for a fixed agreed amount.
- The agency later sends a **payment**. One payment can cover several campaigns, and one campaign can be paid in several payments.
- Staff **allocate** each payment across that agency's campaigns. Whatever is not allocated stays on the payment as **unallocated** money.
- The app derives everything else: what each campaign has received, what is outstanding, what is overdue.

It is a web app used on phones and desktops. Money is in Indian rupees. There are few users (a small internal team), and the data is dense: IDs, amounts, dates.

### Users

| Role | What they do | What they see |
|---|---|---|
| **Admin** | Day-to-day work: add agencies, pages and campaigns, record payments, allocate, run reports | Only the modules and actions a Super Admin has switched on for them |
| **Super Admin** | Everything an Admin does, plus creating users, setting permissions and reading the audit log | Everything |

There is no customer-facing side. Agencies never sign in.

---

## 2. Vocabulary

Use these words exactly. Do not introduce "client", "invoice", "balance due" or other synonyms.

| Term | Meaning |
|---|---|
| Agency | The customer that books campaigns and pays. ID like `AGY-0001`. |
| Page | A social media page (Instagram, YouTube, Facebook, Other). Belongs to exactly one agency. |
| Campaign | One booking on one or more of the agency's pages for a single fixed **agreed amount**. ID like `CMP-0142`. Page-wise figures split a shared campaign evenly between its pages. |
| Payment | Money received from an agency. ID like `PAY-0031`. |
| Allocation | The part of one payment assigned to one campaign. Has its own ID. |
| Received / Allocated | For a campaign: the total allocated to it. For a payment: how much of it has been allocated. |
| Outstanding | Agreed amount minus what has been allocated to the campaign. |
| Unallocated | Payment amount minus what has been allocated from it. |
| UTR | The bank's transaction reference for a payment. |
| Reverse | Undo an allocation. The record stays in history, marked reversed. |
| Cancel | Retire a campaign or payment. It stays in history, marked cancelled. |
| Merge | Fold one agency into another; its pages, campaigns and payments move across. |

---

## 3. Rules the design must respect

These are enforced by the system. A design that contradicts them cannot be built.

**Statuses**

- Every campaign has exactly one payment status, worked out automatically:
  - **Unpaid**: nothing allocated.
  - **Partially Paid**: something allocated, less than the agreed amount.
  - **Paid**: allocated in full.
- **Overdue** is a flag shown *beside* the payment status, never instead of it. It appears only when the campaign has a due date, that date has passed, and money is still outstanding. A campaign with no due date is never overdue.
- Agencies and pages are **Active** or **Inactive**.
- Campaigns and payments are **Active** or **Cancelled**.
- Allocations are **Active** or **Reversed**.
- Users are **Active**, **Suspended** or **Deactivated**.

**Money**

- A payment can only be allocated to campaigns of the same agency.
- An allocation can never exceed the campaign's outstanding amount, or what is left of the payment.
- Leaving part of a payment unallocated is allowed and normal.
- Nothing involving money is ever deleted. Allocations are reversed, campaigns and payments are cancelled, and each needs a written reason.
- A campaign with allocated payments cannot be cancelled until those allocations are reversed. The same holds for a payment with active allocations.
- A duplicate UTR is blocked unless the user gives a reason to save it anyway.

**Ownership**

- A campaign can only use a page belonging to its own agency.
- A page that already has campaigns cannot move to another agency.
- A campaign's agency is locked once payments are allocated to it. A payment's agency can never change after saving.
- A possible duplicate agency name triggers a warning; the user can save anyway.

**Access**

- Navigation and buttons show only what the signed-in user is allowed to do.
- Every screen needs a "you do not have access" state for users who reach it by link.
- The audit log, user management and the permissions overview are Super Admin only.

**Formats**

- Currency: `₹1,00,000.00` (Indian digit grouping, always two decimals).
- Dates: `DD-MM-YYYY`. Date and time: `DD-MM-YYYY HH:mm`, 24-hour, India time.
- Financial year: 1 April to 31 March.
- IDs and UTRs are always shown in full, never truncated.
- Digits should be equal-width so amounts line up in columns; amounts are right-aligned.

---

## 4. Permissions

A Super Admin switches these on or off per Admin. Each one controls whether a button or screen appears, so designs need to hold up with any combination.

| Area | Actions |
|---|---|
| Agencies | View, Create, Edit, Delete (used for Merge) |
| Pages | View, Create, Edit, Delete |
| Campaigns | View, Create, Edit, Cancel |
| Payments | View, Create, Edit, Cancel |
| Allocations | View, Create, Edit, Reverse |
| Reports | View, Export |
| Attachments (payment proof) | View, Upload, Delete |

Three presets fill the switches in one tap:

- **Full operations**: everything above.
- **Read only**: View on every area, nothing else.
- **Payments only**: record and allocate payments, upload proof; agencies, pages and campaigns are view only; no reports.

---

## 5. Navigation and structure

**Menu items, in order**

1. Home (dashboard)
2. Campaigns
3. Payments
4. Agencies
5. Pages
6. Reports
7. Users (Super Admin)
8. Access & Permissions (Super Admin)
9. Audit Logs (Super Admin)
10. Business Settings

**Global elements today**

- **Desktop (1024px and up):** left sidebar that collapses to an icon rail; a top bar with a search field, light/dark switch and account menu (name, email, Business Settings, Sign out); a floating "+" button bottom-right.
- **Phone and tablet:** bottom bar with five slots. Admin: Home, Campaigns, +, Payments, More. Super Admin: Home, Users, +, Audit Logs, More. A hamburger opens the full menu. "More" is a page listing every other module, the theme choice and Sign out.
- **The "+" menu (same everywhere):** New payment, New campaign, New agency, New page, New user (Super Admin). Items the user cannot do are hidden.
- **Search in the top bar** only searches campaigns (by ID, name, agency or page) and sends the user to the Campaigns list. It is hidden on phones.

**Screen map**

```
Sign in
Home (dashboard)
Campaigns ── list ── campaign detail ── edit / cancel / reverse allocation
Payments ─── list ── payment detail ─── edit / cancel / allocate / proof files
Agencies ─── list ── agency detail ──── edit / add pages / merge / mark inactive
Pages ────── list ── page detail ────── edit / mark inactive
Reports ──── list of 7 ── report screen (filters, preview, export)
Users ────── list ── user detail ────── edit / reset password / role / status / permissions
Access & Permissions (overview matrix)
Audit Logs
Business Settings
More (phone only)
```

Create and edit forms open as a panel over the current screen (full screen on phones, a side panel on larger screens), not as separate pages.

---

## 6. Screens: the money side

### 6.1 Sign in

- Fields: Email, Password (with show/hide).
- Button: "Sign in".
- Note under the form: accounts are created by a Super Admin, who also resets forgotten passwords.
- Errors to design: wrong email or password; account suspended; account deactivated; too many attempts (try again in 15 minutes).
- No sign-up, no forgot-password flow, no "remember me", no two-step sign-in.
- Today it is always dark with an animated background, regardless of the user's theme.

### 6.2 Home (dashboard)

Shown in full only to users who can view both campaigns and payments. Others see a short message pointing them to the menu.

Content, in today's order:

1. **Greeting and quick actions:** Record payment, New campaign, Reports.
2. **Filters:** date range (Today, This week, This month *(default)*, Previous month, Financial year, Custom range, All time), plus Agency and Page.
3. **"Needs your decision"** — four counts, each opening the matching filtered list:
   - Overdue campaigns
   - Payments with unallocated money (shown as an amount)
   - Unpaid campaigns
   - Partially paid campaigns
4. **Four headline figures**, each a link:
   - Total campaign value (by campaign date)
   - Received / allocated (by payment date)
   - Outstanding, with the number of campaigns
   - Overdue, with the number of campaigns past due
5. **Payment activity:**
   - Received this month, Received this financial year, Unallocated right now
   - A 12-month trend chart: Booked (campaign value by month) against Received (payments by month)
6. **Four charts:**
   - Campaigns by status (Unpaid / Partially Paid / Paid, with Overdue called out separately), each status linking to the list
   - Agency-wise outstanding, top 10
   - Top agencies by campaign value, top 10
   - Page-wise value: campaign value and outstanding per page, top 10

Every chart needs an empty state. Large amounts on chart axes are abbreviated the Indian way (k, L for lakh, Cr for crore).

### 6.3 Campaigns list

- **Purpose:** every campaign, what has been received and what is still due.
- **Quick tabs with counts:** All, Unpaid, Partially Paid, Paid, Overdue.
- **Search:** by ID, agency, campaign name or page.
- **Filters:** Payment status, Overdue only, Campaign date range, Record status (Active / Cancelled). Lists can also arrive pre-filtered to one agency or page from other screens.
- **Sort:** Newest first *(default)*, Oldest first, Amount high–low, Amount low–high, Outstanding high–low, Due date, Status, Campaign ID.
- **Group by agency** toggle: shows each agency as a header (campaign count, total value, allocated, outstanding) with its campaigns beneath.
- **Columns (desktop):** Campaign ID, Agency, Campaign name, Page, Date, Agreed, Received, Outstanding, Status (+ Overdue).
- **Row (phone):** agency and agreed amount; ID, name, page, date; status badges and amount due.
- **Create:** "New campaign".
- **Empty states:** no campaigns yet (with a create button); no campaigns match these filters.

### 6.4 Campaign detail

- **Header:** campaign ID, name, Cancelled marker if cancelled.
- **Actions:** Record payment (when money is outstanding); Edit campaign; Cancel campaign (asks for a reason).
- **Summary:** payment status, Overdue flag, due date; Agreed, Received, **Outstanding** (the key number). If cancelled, the reason.
- **Details:** Agency (link), Page (link), Campaign date, Due date, Post URL, Description, Remarks, Created.
- **Payment allocations:** each payment that paid toward this campaign: payment ID (link), amount, allocation ID, dates, who allocated it, and a Reverse action. Reversed allocations stay visible, visibly struck out, with who reversed them, when and why.

### 6.5 Campaign form

| Field | Required | Notes |
|---|---|---|
| Agency | Yes | Searchable picker. Can create a new agency by typing its name. Locked once payments are allocated. |
| Social media pages | Yes, at least one | One or more of the agency's pages (up to 20), shown as removable chips. Disabled until an agency is chosen; can create a new page by typing. One agreed amount covers all of them. |
| Campaign date | Yes | Defaults to today. |
| Agreed amount | Yes | ₹ amount, greater than zero. |
| Campaign name | No | |
| Due date | No | Cannot be before the campaign date. Without it the campaign is never overdue. |
| Post URL | No | Full web address. |
| Description | No | Long text. |
| Remarks | No | Long text. |

Optional fields currently sit behind a "More details" expander.

### 6.6 Payments list

- **Purpose:** money received and how each payment was allocated.
- **Quick tabs:** All payments, With unallocated balance, Cancelled.
- **Search:** by ID, agency or UTR.
- **Filters:** Unallocated balance only, Payment date range, Record status.
- **Sort:** Newest first *(default)*, Oldest first, Amount high–low, Unallocated high–low, Payment ID.
- **Columns (desktop):** Payment ID, Agency, Date, Received, Allocated, Unallocated, Mode, UTR / Txn ID.
- **Row (phone):** agency and amount received; ID, date, mode, UTR; then "Unallocated ₹x", "Fully allocated" or "Cancelled".
- **Create:** "New payment".

### 6.7 Payment detail

- **Header:** payment ID, Cancelled marker if cancelled.
- **Actions:** Allocate (when money is unallocated); Edit payment; Cancel payment (asks for a reason).
- **Summary:** agency (link), payment date; Received, Allocated, **Unallocated** (the key number, highlighted when above zero).
- **Details:** Payment mode, UTR / transaction ID, Bank / account, Remarks, Recorded date.
- **Allocations:** each campaign this payment went to, with the same reverse behaviour as on the campaign.
- **Payment proof:** uploaded files (see 6.10).

### 6.8 Payment form

| Field | Required | Notes |
|---|---|---|
| Agency | Yes | Searchable picker. Cannot be changed after saving. |
| Payment date | Yes | Defaults to today. |
| Amount received | Yes | ₹ amount, greater than zero. |
| UTR / transaction ID | No | If it matches an existing payment, the form shows which one and asks for a "Reason to save anyway". |
| Payment mode | No | NEFT, RTGS, IMPS, UPI, Bank Transfer, Cheque, Cash, Other. |
| Bank / account | No | |
| Remarks | No | |

Two ways to save a new payment: **Save and allocate** (goes straight to allocation) or **Save unallocated**.

### 6.9 Allocation panel — the most important screen

Where a payment is split across campaigns.

- **Pinned summary** that updates as the user types: Received, Allocated, Unallocated.
- **"Fill oldest first"** button: spreads the payment across the agency's campaigns from oldest to newest until the money runs out. The user then adjusts.
- **Campaign lines:** every campaign of that agency with money outstanding, oldest first. Each shows ID and name, page, campaign date, due date, outstanding amount, and an amount field.
- **Limits shown as messages on the line:** "Maximum ₹20,000.00, the outstanding on this campaign" and "Maximum ₹x, what is left of this payment".
- **The save button states its result:** "Save allocation" when fully used, "Save, ₹30,000.00 unallocated" when money is left over, disabled until an amount is entered.
- **Empty state:** the agency has no campaigns with money outstanding; the payment stays unallocated.
- Existing allocations are not edited here. They are reversed from the payment or campaign screen.

### 6.10 Payment proof (attachments)

- Files: JPG, PNG, WebP or PDF, up to 10 MB each, one at a time.
- Each file shows its name, size, upload time and who uploaded it. Tapping opens it in a new tab.
- Removing a file asks for an optional reason.
- Upload is only possible while the payment is active.
- Today there are no thumbnails, no in-app viewer, no drag and drop and no multi-file upload.

---

## 7. Screens: agencies and pages

### 7.1 Agencies list

- **Search:** by name, ID or contact.
- **Filter:** Status (All, Active, Inactive).
- **Sort:** Name A–Z *(default)*, Name Z–A, Newest first, Agency ID.
- **Columns:** Agency ID, Agency, Contact, Phone, Status.
- No money figures on this list today.

### 7.2 Agency detail

- **Header:** name, Inactive marker.
- **Actions:** New payment; Edit details; New campaign; Mark inactive / Reactivate; Merge into another agency.
- **Figures:** Campaign value, Allocated, **Outstanding**, Unallocated payments; then counts of campaigns in total, unpaid, partially paid, paid and overdue.
- **Details:** Agency ID, Contact person, Email, Phone, Notes, Created.
- **Pages:** this agency's pages (name, ID, platform, handle), "Add pages", "View all".
- **Campaigns:** the latest 10 with status and amount due, "View all".
- **Payments:** the latest 10 with unallocated amount, "View all".
- **Merged banner:** when the agency has been merged, a notice linking to the agency that now holds its records.

### 7.3 Agency form

- Agency name (required). A warning appears if a similar agency exists; the user may save anyway.
- Pages: when creating, the user can add the agency's pages in the same step (name and platform per row).
- Optional: Contact person, Email, Phone, Address / notes.

### 7.4 Add pages (bulk)

- A list of rows, each with a page name and platform. Up to 50 at a time.
- Pressing Enter adds a row. Pasting a list of names fills one row per line.
- All rows save together.

### 7.5 Merge agency

- Choose the agency that stays, give a reason, confirm.
- Result: every page, campaign and payment moves across with its IDs and history; the merged agency becomes inactive.
- This cannot be undone in the app, so it needs a design that makes the consequence unmistakable.

### 7.6 Pages list

- **Search:** by page, agency, ID or handle.
- **Filters:** Agency, Platform (Instagram, YouTube, Facebook, Other), Status.
- **Sort:** Name A–Z *(default)*, Name Z–A, Agency, Platform, Newest first.
- **Columns:** Page ID, Page, Agency, Platform, URL / handle, Status.

### 7.7 Page detail

- **Header:** name, Inactive marker.
- **Actions:** New campaign; Edit details; Mark inactive / Reactivate.
- **Figures:** number of campaigns, Campaign value, **Outstanding**.
- **Details:** Agency (link), Page ID, Platform, URL / handle, Notes, Created.
- **Campaigns:** the latest 10 on this page, "View all".
- **Warning:** a page with no agency cannot be used on campaigns until one is assigned.

### 7.8 Page form

- Agency (required; locked once the page has campaigns), Page name (required), Platform.
- Optional: Page URL / handle, Description / notes.

---

## 8. Screens: reports

### 8.1 Reports list

Seven reports:

| Report | Shows |
|---|---|
| Agency-wise | Campaigns, allocations, payments and outstanding per agency |
| Campaign-wise | Agreed, allocated and outstanding per campaign |
| Payment | Each payment and where it was allocated |
| Outstanding | Campaigns with money still due |
| Unallocated Payments | Payments not fully allocated |
| Date-wise | Campaigns booked and payments received, day by day |
| Page-wise | Campaign value and outstanding per page |

### 8.2 Report screen

- **Filters:** date range, Agency, Page, Payment status, Overdue only. Page and status filters do not apply to the two payment reports.
- **A line stating the date basis:** campaign date, payment date, or both.
- **Preview table** with a Total row and a footer showing row count, generation time and currency.
- **Export** to Excel, PDF or CSV (only for users allowed to export). The file carries the title, date basis, filters used, generation time and currency.
- **Empty state:** no records match the selected filters.

Columns per report:

| Report | Columns |
|---|---|
| Agency-wise | Agency ID, Agency, Campaigns, Campaign value, Allocated, Outstanding, Payments received, Unallocated |
| Campaign-wise and Outstanding | Campaign ID, Agency, Campaign, Page, Campaign date, Due date, Agreed, Allocated, Outstanding, Status |
| Payment | Payment ID, Agency, Payment date, Received, Allocated, Unallocated, Mode, UTR / Txn ID, Allocated to |
| Unallocated Payments | Payment ID, Agency, Payment date, Received, Allocated, Unallocated, UTR / Txn ID |
| Date-wise | Date, Campaigns booked, Campaign value, Payments received, Amount received |
| Page-wise | Page ID, Page, Agency, Platform, Campaigns, Campaign value, Allocated, Outstanding |

---

## 9. Screens: administration

### 9.1 Users list (Super Admin)

- **Search:** by name or email.
- **Filters:** Role, Status.
- **Sort:** Name A–Z, Email, Newest first.
- **Columns:** Name, Email, Role, Status, Last sign-in.

### 9.2 New user

- Name, Email (the login), Temporary password (at least 10 characters), Role.
- For Admins: a permission preset.
- The Super Admin shares the password with the person themselves. No invitation email is sent.

### 9.3 User detail

- **Header:** name, status, email.
- **Actions:** Edit profile; Reset password; Make Super Admin / Make Admin; Suspend; Deactivate; Activate; Delete user.
- **Access:** role, sign-in status and password, each with a one-line explanation and its action.
- **Account:** Name, Email, Last sign-in, Created.
- **Permissions (Admins only):** preset buttons, then one row per area with a switch for each action (section 4). Save and Discard.
- **Reset password:** type or generate a password, copy it, confirm. The user is signed out everywhere.
- **Guard rails to show:** a Super Admin cannot change their own role, suspend or delete themselves, and at least one active Super Admin must remain.
- **Confirmation wording that must survive:** deleting a user removes their login, but their past entries and audit history are kept.

### 9.4 Access & Permissions (Super Admin)

A read-only overview: every Admin down the side, every permission area across the top, each cell showing all, none or the list of actions held. Tapping an Admin opens their user screen.

### 9.5 Audit Logs (Super Admin)

- A read-only history, newest first: who, what action, which record, when, from which network address.
- **Search:** by record ID (for example `PAY-0031`).
- **Filters:** Record type (User, Permissions, Agency, Page, Campaign, Payment, Allocation, Attachment, Sign-in / export), Date range.
- **Opening an entry** shows the reason given and the values before and after, with changed fields marked.
- Recorded: every create, edit, status change, merge, cancel, allocation, reversal, file upload and removal, sign-in, password change and report export.

### 9.6 Business Settings (everyone)

- **Appearance:** Light, Dark or System.
- **Change password:** current password, new password (at least 10 characters). Signs out other devices.
- **Formats (read-only):** currency, date format, timezone, financial year.

Despite the name, there are no business settings here today.

---

## 10. Building blocks to design

A complete redesign needs each of these, in light and dark, at phone and desktop sizes.

**Navigation:** sidebar (expanded and collapsed), top bar, phone bottom bar, "+" create menu, account menu, More page.

**Lists:** search field; filter panel; active-filter chips; sort control; quick tabs with counts; table row; phone row; grouped list with subtotal headers; pagination.

**Detail screens:** header with ID, name and status; action bar with one main action and a menu of others; figures block with one emphasised number; label/value details block; history list; linked-records list with "View all".

**Forms:** text, long text, date, ₹ amount field (prefix, right-aligned, formatted as the user leaves it); dropdown; searchable picker with "create new" inside it; on/off switch; multi-row editor (bulk pages); optional-fields disclosure; error and hint text; pinned save bar.

**Status markers:**

| Marker | Used on |
|---|---|
| Unpaid, Partially Paid, Paid | Campaigns |
| Overdue (shown beside the above) | Campaigns |
| Inactive | Agencies, pages |
| Cancelled | Campaigns, payments |
| Reversed | Allocations |
| Active, Suspended, Deactivated | Users |

Colour must never be the only signal; every status needs its word.

**Dialogs:** confirmation with a required reason (cancel, reverse, merge); confirmation with an optional reason (suspend, deactivate, delete user, remove file); plain confirmation (change role); discard unsaved changes.

**Feedback:** success and error messages after each action; inline warnings (duplicate agency, duplicate UTR, merged agency, page without agency).

**States for every list and detail screen:** loading, empty with a create action, empty because of filters, error with retry, no access, record not found.

**Charts:** area trend (two series), donut with legend, horizontal bars, grouped horizontal bars.

**Other:** file upload and file list; before/after comparison (audit log); permission switch grid; permission overview matrix; report preview table with totals.

---

## 11. Key journeys to prototype

1. **Record a payment and allocate it** — Add → New payment → fill agency, date, amount → Save and allocate → Fill oldest first → adjust → Save.
2. **Allocate a payment saved earlier** — open the payment → Allocate → Save.
3. **Book a campaign for a new agency and a new page** — New campaign → type a new agency name, create it → type a new page name, create it → date, amount → Save.
4. **Chase what is overdue** — Home → Overdue → filtered campaign list → campaign → agency contact.
5. **Fix a mistake** — open the payment or campaign → Reverse an allocation with a reason → allocate again correctly.
6. **Handle a duplicate UTR** — save a payment, see which payment already has that UTR, give a reason or correct it.
7. **Onboard an agency with its pages** — New agency → paste a list of pages → Save.
8. **Merge two agencies that turned out to be the same.**
9. **Month-end reporting** — Reports → Outstanding report → filter → export to Excel.
10. **Add a team member with limited access** — New user → preset → adjust switches → Save.
11. **Investigate a change** — Audit Logs → search the record ID → compare before and after.

The current design holds every routine task to three steps. Keep that as the target.

---

## 12. What is weak today

Problems in the current app worth solving in the redesign:

**Finding things**

- The top-bar search looks global but only searches campaigns, and it shows a keyboard shortcut hint that does nothing. There is no search on phones.
- Filter chips say "Agency filter" or "Page filter" without naming which agency or page.
- The audit log cannot be filtered by person, and its search cannot find user, permission or sign-in entries.

**Inconsistency**

- Campaigns and Payments lists have quick tabs; Agencies and Pages do not. Only Campaigns tabs show counts.
- Quick tabs and the filter panel repeat the same options in two places.
- Cancelled campaigns and payments are marked on phones but not in the desktop tables.
- Active/Inactive is plain text on desktop and a badge on phones.
- The same field has different names in the form and on the detail screen ("Address / notes" vs "Notes", "Social media page" vs "Page", "Page URL / handle" vs "URL / handle").
- Two different theme controls: a light/dark flip in the top bar, a three-way choice in settings.
- The sign-in screen has its own dark, animated look, unlike the rest of the app.

**Missing safeguards and cues**

- Required fields have no visible marker.
- "Mark inactive" happens instantly with no confirmation. Merge, which cannot be undone, has no final confirmation.
- The "discard changes?" prompt is the browser's plain default box.
- Dropdowns for payment mode and platform cannot be cleared once set.
- The permission editor does not show which preset is active, has no "all" switch per area, and lets Create be on while View is off.
- Changing your own password signs you out too, but the message says only other devices were signed out.

**Thin screens**

- "Business Settings" contains no business settings.
- The Agencies list shows no money, although outstanding per agency is the main reason to open it.
- Payment proof has no preview or thumbnails and takes one file at a time.
- Report previews cannot be sorted and their rows do not link to the records.
- Reports show raw codes (`neft`, `instagram`) instead of proper labels.
- Agency and page screens show only the latest 10 campaigns and payments.
- Dashboard charts cannot be clicked through, and the "Needs your decision" tiles look the same at zero as when something needs attention.
- "Unallocated right now" on the dashboard actually follows the chosen date range.
- No notifications, reminders or help anywhere in the app.

**Phone navigation**

- The bottom bar shows Campaigns and Payments to every Admin, including those without access to them.
- An Admin who cannot create anything gets an empty middle slot.

---

## 13. Current look (for reference only)

You are replacing this, but it shows what the team has approved so far.

- **Brand colours:** teal `#07899A`, icy blue `#EFF8FA`, white `#FFFFFF`, charcoal `#202A2D`, soft teal border `#C9E3E7`. Teal is the only action colour; green, amber and red are reserved for statuses.
- **Typeface:** Google Sans throughout, with equal-width digits for amounts and IDs.
- **Style:** off-white canvas, flat white cards with a hairline border and 16px corners, 10px corners on controls, 24px pill-shaped status markers with a dot.
- **Themes:** light and dark both ship; exported PDFs and proof images always appear on white.
- **Logo:** a Taggify wordmark in light and dark versions, plus a compact "TA" mark.
- **Motion:** short fades and slides (around 200ms), all switched off for people who ask for reduced motion.
- **Known contrast issue:** white text on the brand teal is slightly below the accessibility threshold for small text; buttons currently use the darker `#06707E`.

---

## 14. Constraints

- **Phone first.** Every screen must work at 375px wide with no sideways scrolling, and be checked at 768, 1024 and 1440.
- **Light and dark** for every screen and state.
- **Accessibility:** text contrast 4.5:1 (3:1 for large text and icons); touch targets at least 44×44px; visible focus on everything interactive; nothing reachable only by hover; text sizes of 14px and up, 16px inside form fields on phones; layouts that hold at 200% text size.
- **Tone:** sentence case, no exclamation marks, buttons that name the result ("Save payment", "Reverse ₹20,000.00"), errors that say what happened and what to do.
- **Realistic content in mockups:** real-looking agency names, IDs, rupee amounts and dates. No "John Doe" or lorem ipsum.
- **Built with** a standard web component library (shadcn/ui) plus a data-table and chart library. Free-tier features only: no spreadsheet-style in-table export or row grouping from the table library.

---

## 15. What to deliver

1. Navigation and structure for phone and desktop.
2. A component library covering section 10, in light and dark.
3. Every screen in sections 6 to 9 at phone and desktop widths.
4. All states for each screen: loading, empty, filtered-empty, error, no access.
5. Clickable prototypes of the journeys in section 11, with the allocation flow first.
6. Colour, type, spacing and corner values in a form developers can copy.
7. Notes on any behaviour change you propose, since section 3 is fixed and anything else is open.

## 16. Questions to settle before starting

1. Are the five brand colours and Google Sans fixed, or is the identity open too?
2. Is there a final logo file, including a version for dark backgrounds?
3. Is the redesign visual only, or may it add features from section 12 (global search, notifications, real business settings, file previews)?
4. Should the sign-in screen match the app or keep its own look?
5. Which screen sizes matter most in practice: do the team mainly work on phones or laptops?
