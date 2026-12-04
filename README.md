# Intern Task Portal

A desktop-first task management portal for managing interns, designed to grow into a company-wide tool.

## Tech Stack
- **Backend**: Node.js + Express + SQLite (via `sqlite`/`sqlite3`)
- **Frontend**: React 18 + Vite + Tailwind CSS
- **Auth**: JWT (bcryptjs)

## Quick Start

### 1. Install & Run Backend
```
cd server
npm install
npm start
```
API runs at **http://localhost:5000**

### 2. Install & Run Frontend (new terminal)
```
cd client
npm install
npm run dev
```
App runs at **http://localhost:3000**

### Default Login
| Email | Password | Role |
|-------|----------|------|
| admin@internportal.com | Admin@123 | Admin |

## Roles
| Role | Permissions |
|------|------------|
| **Admin** | Full access — manage all users, tasks, batches, reports |
| **Mentor** | Manage & review tasks of their assigned interns |
| **Member** | View & submit their own tasks, submit weekly reports |

## Task Workflow
```
Assigned → In Progress → Submitted → Approved
                                   ↘ Sent Back (with feedback)
```

## Features (MVP)
- ✅ Login with Admin / Mentor / Member roles
- ✅ Intern management with batch/cohort grouping
- ✅ Task creation — assign to individual or whole batch
- ✅ Intern task list with submission (file, link, or note)
- ✅ Mentor/Admin review: approve or send back with rating & feedback
- ✅ Automatic overdue tracking
- ✅ Weekly progress reports + missed-report tracking
- ✅ Intern performance summary (on-time rate, avg rating, task breakdown)
- ✅ Audit log
- ✅ Soft delete — data preserved when users are deactivated
