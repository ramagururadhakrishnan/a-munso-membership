# A-MUNSO Member & Event Tracker

A web app for A-MUNSO to track members, events and attendance. Execs can mark attendance on a phone at the venue, and the core team can review performance and export year-end records.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4 and Supabase.

## Features

- **Performance dashboard:** attendance KPIs (members, events, average %, below 50%), a trend chart across events, a department comparison and a sortable member table. Click a member to see their full history.
- **Search and filters:** Club/Core, department, active status and date range (last 30 days, this year, all time or custom). Filters are kept in the URL, so filtered views can be shared as links.
- **Members:** add, edit, deactivate and reactivate. Bulk CSV import with a preview and row-level error checks.
- **Events:** create, edit and delete (with confirmation). Events are grouped into upcoming and past.
- **Mark attendance:** built for phones, with large Present / Absent / Excused buttons, instant save, search, a department filter, live counts, "mark the rest present" with Undo, and a save-status bar.
- **Export:** CSV export and print-friendly PDF output for the dashboard, members, member history and attendance pages.
- **UI:** light and dark mode, a sidebar on desktop and a bottom tab bar on phones, keyboard accessible, and WCAG AA contrast.

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root (never commit it):

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=your-project-url
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

3. Run the app:

   ```bash
   npm run dev                    # development
   npm run build && npm start     # production build
   npm run lint                   # lint
   ```

4. Open the app and sign in with a Supabase Auth user. After login you land on the dashboard.

## Database (Supabase)

The app expects these objects, which already exist in the project's Supabase database:

| Object | Purpose |
| --- | --- |
| `members` | name, roll_no (unique), email, member_type (`club` / `core`), department, is_active |
| `events` | title, event_date, category, mandatory |
| `attendance` | event_id, member_id, status (`present` / `absent` / `excused`); one row per member per event, deleted with its event |
| `member_attendance_summary` | view with each member's attendance % |

Row-level security allows signed-in users to read and write. Attendance % = events present ÷ total events × 100, the same formula as `member_attendance_summary`.

## Pages

| Route | Page |
| --- | --- |
| `/login` | Sign in |
| `/dashboard` | Performance dashboard |
| `/members` | Member list, add and edit |
| `/members/import` | Bulk CSV import |
| `/members/[id]` | A member's attendance history |
| `/events` | Event list |
| `/events/[id]` | Mark attendance for an event |

Signed-out visitors are redirected to `/login`; signed-in visits to `/` or `/login` go to `/dashboard`.

## Project structure

```
app/
  components/   shared UI (app shell, buttons, drawers, menus, filters, toasts, icons)
  dashboard/    dashboard page and charts
  events/       events list, event form, attendance sheet
  members/      member list, form, history, CSV import
  login/        sign-in page
  globals.css   design tokens (light, dark, print)
lib/            data loading, CSV helpers, attendance stats, date and theme helpers
utils/          Supabase clients
proxy.ts        auth redirects
```

## CSV import format

Columns: `name` (required), `roll_no`, `email`, `member_type` (`club` or `core`; blank means club), `department`. A template can be downloaded from the import page. Rows whose roll no or email already exists are skipped.

## Contributing

- Work on a feature branch (e.g. `feat/...`, `fix/...`) and open a PR to `main`. Don't push directly to `main`.
- Keep all routes and links relative; don't hardcode `localhost`.
- Never commit `.env` or other secrets.
- This project uses Next.js 16, which differs from older versions. Check `node_modules/next/dist/docs/` before using a Next.js API.
