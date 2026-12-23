# Cadence — Task & Notification Management System

Full-stack web application where an Admin assigns tasks to Interns, reviews submissions, tracks cohort progress, and delivers real-time notifications.

## Tech Stack

- **Frontend:** React 19, Tailwind CSS v4, Lucide Icons, Recharts, Socket.io Client
- **Backend:** Node.js, Express, Socket.io, Multer, Zod, Nodemailer
- **Database:** MongoDB via Mongoose (`server/models/*.ts`), with automatic local persistent fallback (`data/cadence-store.json`) when `MONGODB_URI` is unset
- **Authentication:** JWT (`Authorization: Bearer` held in memory) + bcrypt password hashing + server-enforced RBAC (`admin`, `intern`)

## Folder Structure

```
server.ts                     # Express + Socket.io + Vite middleware entry point
server/
  config.ts                   # Env configuration, upload allowlists, SMTP config
  types.ts                    # Shared server types & computed overdue helper
  models/                     # Mongoose schemas (User, Task, Notification, Announcement, EmailLog)
  store.ts                    # Dual-mode repository (MongoDB / local JSON fallback)
  auth.ts                     # JWT signing/verification, bcrypt, RBAC middleware
  validation.ts               # Zod schemas for all request payloads
  uploads.ts                  # Multer storage, extension/MIME allowlist, path guard
  mailer.ts                   # Nodemailer SMTP dispatch + EmailLog recording
  notifier.ts                 # Real-time Socket.io emitter and room broadcasters
  scheduler.ts                # 24-hour deadline reminders & overdue alert job
  seed.ts                     # Sample interns, multi-intern tasks, notifications, announcements
  routes/                     # auth, interns, tasks, files, dashboard, notifications, announcements
src/
  types.ts                    # Frontend TypeScript interfaces
  api.ts                      # Typed fetch client + authenticated file downloads
  context/                    # AuthContext (in-memory JWT) & SocketContext (live notifications)
  components/                 # AppShell, AuthView, DashboardView, TasksView, InternsView,
                              # AnnouncementsView, NotificationsView, NotificationDrawer,
                              # TaskFormModal, TaskDetailModal, InternFormModal
```

## Setup Instructions

1. **Install dependencies:** `npm install` (or `bun install`)
2. **Environment variables:** Copy `.env.example` to `.env` and set values as needed:
   - `MONGODB_URI`: Your MongoDB Atlas or local MongoDB connection string (optional — uses `data/cadence-store.json` if omitted).
   - `ADMIN_INITIAL_PASSWORD`: Optional override for the initial Admin password (when unset, the login screen offers a one-time setup form that locks itself after first Admin creation).
   - `JWT_SECRET`: Optional signing secret (falls back to a CSPRNG secret in memory if unset; recommended for multi-restart production deployments).
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for live email dispatch (logged in **Notifications → Email Dispatch Log** if unset).
3. **Run development server:** `npm run dev` (serves frontend, REST API, and Socket.io on `http://localhost:3000`).
4. **Production build:** `npm run build && npm start`.

## First Run & Sample Data

When no Admin exists yet and `ADMIN_INITIAL_PASSWORD` is empty, the app presents a one-time **Set up administrator account** screen (default admin email: `admin.schoenen@gmail.com`). Leaving the intern checkbox checked adds the primary intern account:

- **Amos** — `amoscarmel7@gmail.com`

Additional interns can be added, edited, deactivated, or removed anytime from **Interns**. All profiles use clean initials without photos.
