# Done by Day

A stationery-inspired full-stack to-do list built with React, Express (Node.js), Supabase Auth, and Supabase Postgres with Row-Level Security (RLS).

## Features

- **Quick-add workflow**: Wide quick-add bar with a pastel lilac Add button (`Enter` or click to save, autofocus preserved, blank titles rejected).
- **Compact checklist panel**: Open, Completed, and All filter tabs, slim task-count footer, and an empty state (`"Add your first task above."`).
- **Task details via menu**: Edit notes, due date (displayed as weekday and full date), and `Low`, `Medium`, or `High` priority.
- **Strike-through completion**: Checking a task draws a strike-through across both the title and due weekday/date before moving it to Completed, where a separate uncrossed `"Completed on <Weekday, Day Month Year>"` line is shown in the user's local timezone. Respects `prefers-reduced-motion`.
- **Undo soft delete**: Deleting a task soft-deletes the row (`deleted_at`) and shows a toast with an **Undo** action (`POST /api/tasks/:id/restore`) that restores the exact row.
- **Multi-user isolation**: Supabase Auth email/password sign-in; every `/api/tasks*` request verifies the bearer token and runs in the authenticated user's Postgres RLS context.

## Environment Variables

Set these in AI Studio **Secrets** (or in a local `.env` file):

- `SUPABASE_URL` — Your Supabase Project URL (e.g. `https://your-project-ref.supabase.co`)
- `SUPABASE_PUBLISHABLE_KEY` — Your Supabase Publishable key (or legacy `anon` public key)

> No Supabase service-role key, Firebase, or Gemini API key is required.

## Database Setup (Supabase SQL Editor)

Run the SQL migration file in your Supabase project's **SQL Editor**:

- `supabase/migrations/001_create_tasks.sql`

This creates `public.tasks` (`id`, `user_id`, `title`, `notes`, `due_date`, `priority`, `completed_at`, `created_at`, `updated_at`, `deleted_at`), sets up the `updated_at` trigger, enables Row-Level Security, and restricts all reads/writes to the authenticated owner (`auth.uid() = user_id`).

## API Routes

- `GET /api/config` — Returns Supabase client configuration status.
- `GET /api/tasks` — Lists non-deleted tasks for the signed-in user.
- `POST /api/tasks` — Creates a new task owned by the signed-in user.
- `PATCH /api/tasks/:id` — Updates title, notes, due date, priority, or completion state (sets/clears `completed_at` on the server).
- `DELETE /api/tasks/:id` — Soft-deletes a task (`deleted_at`).
- `POST /api/tasks/:id/restore` — Restores a soft-deleted task (`deleted_at = null`).

## Local Development

```bash
npm install
npm run dev
```
