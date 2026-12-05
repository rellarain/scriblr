# App shell: header, band, sidebar and sky toggle

The frame around the Writer. The **header** across the top, the **band** under it while a side interface is on, the **page** (WUI, or RUI or LUI) in the middle, and the **sidebar** at one side. The preview runs the whole app, with the pretend project in it.

Code: `frontend/src/App.tsx`, `Header.tsx`, `HeaderUserCard.tsx`, `NavSwitcher.tsx`, `HeaderActivityRibbon.tsx`, `ShellBand.tsx`, `HuiMini.tsx`, `Sidebar.tsx`, `theme/SkyToggle.tsx`; `App.scss`.

## Header

A fixed **50px** across the whole width: a 40px row and a 10px activity ribbon. Nothing beside it moves it, so the toggles stay put however wide AUI is.

- **User card** (left): a photo square (the account's picture, else its **initials** in bold on a recess, `--ov-sink-2`), the name the account goes by in bold (its **pen name, else its name**: UUI U2) and their organisation (an icon and a code) beneath; after them, the **unread notifications** as a pill in the alert colour with its ink (`.headerUserCardBadge`; the button's name says how many: *Open user panel: 3 unread notifications*; UUI U4); it opens the account drawer, which slides down from under the header. The name, picture and roles are the local account's (UUI U1, `account/accountStore.ts`); until it is read, the seeded user's.
- **The account drawer** (the User panel, `UUI.tsx`): its **Dashboard** console's **Notifications** tile (`user/UserNotifications.tsx`, U4; the store in `notifications/notificationStore.ts`, read as the app starts and every minute) lists the notices of the kinds that are on, newest first: a row each on a recess (`.uNote`: a dot, the kind and when, the text; unread on the deeper recess, in bold, with the dot in the alert colour and *unread* read out), with three icon buttons: **open** what it is about (marking it read: a page of the app, closing the drawer, or the feedback card below, scrolled to), **mark read** or unread, and **dismiss** for good. Above them, chips (**All** and each kind that is on; the chosen one in the accent with its ink) and **Mark all read** (of what is shown). Under them, as before, the questions staff asked about your feedback and where the rest stands. **Settings › Dashboard** starts with the kinds (Feedback replies, Schedule reminders, Requests and answers, Goals and streaks) as tick boxes (`user/NotificationKinds.tsx`). Its **Account** console has, as tiles, **Profile** (`user/ProfileConsole.tsx`: the picture (Choose a picture, Remove; cut to its middle square and made a 256px WebP, `account/picture.ts`), **Account** (name and email, Save), **Sign-in** (the password: set, or changed with the current one, in a form that opens under its row; the passkeys, each a row with a trash icon, and **Add a passkey**, which names it and asks the device (`account/passkey.ts`); a window that can't make one says why and the button is off) and **Plan and roles** (read-only chips)), **Subscription** (`user/SubscriptionConsole.tsx`, U3; the plan arithmetic in `lib/plans.ts`, as the backend's: a line that plans aren't charged in this version; the **four plans** as cards in a radio group (`.uSubPlan`: the name, what it opens as chips, a line; yours with a **Your plan** badge, the accent with its ink; the chosen one ringed in the accent); for a plan with a Writer or a Reader, the **Writer step** and **Reader step** tables (a radio in each row's first cell, a dot ringed in the ink and filled with the accent when chosen; your step's row on a recess in bold, the chosen one ruled above and below in the accent; four rows to begin with and **More steps**); **What you use** (meters, `role="progressbar"`, the accent on a recess, the alert colour past a limit: the project shelves, the project that uses the most maps, characters and items, and the borrowing credits against what is kept); and **Change it** (the chosen plan's name and what it holds, what it opens and hides in the header, and, when it holds less than is kept, why (a note on the alert's tint) with **Change to this plan** off; **Keep mine** goes back to yours)) and **Author profile** (`user/AuthorProfile.tsx`: the **pen name**, the **bio**, the **links** (a name and an address each, up to ten, with a cross to remove), Save, and **Where it shows**: the header card, HUI's Chat › User and the exports' About the author page, previewed as typed). Styles: `user/profile.scss` (the ink on the panel and its recesses, the accent on Save).
- **Interface container** and the **sky toggle** (right): one group of 30px icon buttons for every interface (`NavSwitcher.tsx`), then the 120 x 30 [sky toggle](../SkyToggle/README.md). An interface the account's plan does not open is **hidden** (UUI U1: the Writer without Writer or Both, the Reader without Reader or Both), and its address goes to the first page that is open; **Admin** shows for an admin and **Helper** for a person with helper time on the Office's roster.
  - **Side interfaces**: **Admin** (AUI, administrators only; pressed, it is the admin accent) and **Helper** (HUI). Each turns on and off on its own. While HUI is off, its button carries the number of chats waiting (the alert colour, top right).
  - A hairline, then the **pages**: **Writer, Reader, Learning** (WUI, RUI, LUI). One is the page; it is the accent. Pressing the page you are on shows the base layer (VUI).
- **Activity ribbon**: a 10px strip across the header, **144 slots of ten minutes** for today, drawn from the account's real activity (every project added together) and its scheduled shifts (`HeaderActivityRibbon.tsx`, `lib/ribbon.ts`). A slot with activity is the **accent hue**, shaded by how today compares with the usual in that slot (the average of the last 28 days): in the light zones (**Dawn, Day**) more is **darker**, in the dark ones (**Dusk, Night**) more is **lighter**, three steps (lower, about the same, higher). A slot a shift still has to fill is a little **brighter** than the ground and one it did not fill (nothing logged in it, judged slot by slot) a little **darker**. The slot the clock is in is the ink colour. A slot with nothing collapses to no height, so it never covers the user card beneath. It looks again when something is saved, every minute, at midnight and when the zone changes. It is decorative (its `aria-label` is the summary); the shades are not held to a contrast ratio, only the ink of the current slot.

## Band

A 40px row under the header, across the whole width, shown while a side interface is on (`ShellBand.tsx`). It holds each side interface's **mini form**, right-aligned under the interface container, on the sidebar's surface (`surface-sidebar-1`). The page and the sidebar start below it; an open account drawer covers it.

- **HUI** (`HuiMini.tsx`): the **queue meter** (150 x 30, no icon: one segment per slice of chats, escalated and first-tier, in progress and waiting; below 30 chats each is a 5px block from the left edge, from 30 on they share the width), the **chat heads**, **New chat**, the **Outbox** (with the count to send) and **Settings**. (The Inbox is a tab of AUI's Office > Desk.) A button opens HUI's panel on that console; pressing the open one again folds the panel back into the band.

- **AUI** (`AuiMini.tsx`, administrators): today's **work** meter (done against what remains of the helper time scheduled) and **break** meter (used against earned; past it, the fill is the alert), each 150px with its words above it, and **Start a break** / **End the break** (`PauseIcon` / `PlayIcon`, pressed while on one; off shift there is no break). With no helper time today it says so. The fills are the fitted tone marks (`--tone-yes-mark`, `--tone-no-mark`), audited at 3:1 on the sidebar surface.

## AUI's modes

AUI is resized like tiles and consoles: dragging its inner edge (an 8px handle beside the sidebar, kept on the screen at both ends) snaps through four modes (`lib/auiSize.ts`). The arrow keys step a column; a double-click goes back to small.

| Mode | Panel | Shows |
|---|---|---|
| **Mini** | none | only its part of the band (the meters) |
| **Small** | one 400px column | one console, one tile (the one opened last, else the one last used, else the first) |
| **Medium** | two columns or more | one console with all its tiles, or, once several consoles are open, each with one tile |
| **Max** | all the width HUI leaves | every console and tile as laid out |

## Sidebar

On the left or the right, as the user prefers (handedness), below the header and the band: HUI's 400px panel, opened from the band, and for administrators AUI's panel, outermost, at its mode's width (above). When a panel opens the page narrows; nothing covers the header. There is no divider: the side interfaces' buttons are in the header and the band.

## Tokens

`surface-sidebar-1`, `surface-sidebar-2`, `surface-raised-*`, `ink`, `accent`, `accent2` (the admin panel). The shell keeps rounded **buttons** (the user card, the nav switcher, the zone toggle); its surfaces and fields, like the Writer's, are flat and square ([known-drift](../../known-drift.md)).

## Don't

- Don't put page content in the header; it is the user, the interfaces and the clock.
- Don't put a side interface's buttons beside its panel; they go in its part of the band.
- Don't let the sidebar overlap the page; the page's width is the screen less the sidebar.
