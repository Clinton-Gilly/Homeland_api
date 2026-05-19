# Homeland Ecosystem Hub — Backend API

**Day 4 Assessment | Q16–Q20**
Node.js · Express · SQLite (better-sqlite3) · JWT · bcrypt

---

## AI Tool Declaration
This project was built with assistance from Claude (Anthropic) as an AI pair-programming tool, declared per assessment instructions.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy and configure environment
cp .env.example .env
# Edit .env: set JWT secrets

# 3. Run development server
npm run dev

# 4. Run tests
npm test
```

---

## Folder Structure (Q16 Answer)

```
homeland-api/
├── src/
│   ├── app.js                     # Express app bootstrap & route mounting
│   ├── config/
│   │   └── database.js            # SQLite connection + schema init
│   ├── controllers/
│   │   ├── authController.js      # register, login, refresh, me
│   │   ├── jobsController.js      # listJobs, createJob, getJob, submitProposal, acceptProposal
│   │   └── escrowController.js    # fund, deliver, approve, dispute, approveContractById
│   ├── middleware/
│   │   ├── auth.js                # authenticate() + authorize(...roles)
│   │   └── validate.js            # express-validator error formatter
│   ├── routes/
│   │   ├── auth.js                # /api/auth/*
│   │   ├── jobs.js                # /api/jobs/*
│   │   └── contracts.js           # /api/contracts/*
│   └── utils/
│       └── autoReleaseEscrow.js   # Standalone auto-release utility (Q19)
├── tests/
│   └── auth.test.js               # Q20 automated tests
├── postman_collection.json        # Postman collection (Q20)
├── .env.example
├── package.json
└── README.md
```

**Why this structure?**
- `config/` isolates infrastructure concerns (DB init, env).
- `controllers/` hold all business logic — one file per domain, easy to test.
- `middleware/` is reusable across any route file.
- `routes/` are thin: they only wire HTTP verbs to controller functions and attach middleware chains.
- `utils/` hosts standalone functions that are not HTTP-coupled (e.g. `autoReleaseEscrow`).

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default 3000) |
| `JWT_ACCESS_SECRET` | Yes | Secret for signing access tokens |
| `JWT_REFRESH_SECRET` | Yes | Secret for signing refresh tokens |
| `DB_PATH` | No | Path to SQLite file (default `./homeland.db`) |

---

## Endpoint Reference (Q16 Contract)

### Auth Routes — `/api/auth`

#### `POST /api/auth/register`
- **Auth:** None
- **Role:** Public
- **Request body:**
```json
{
  "name": "Alice Wanjiru",
  "email": "alice@example.com",
  "phone": "0712345678",
  "password": "Password1",
  "role": "employer"
}
```
- **Validation:**
  - `name` — required
  - `email` — valid email format
  - `phone` — Kenyan format: `07XXXXXXXX` or `254XXXXXXXXX`
  - `password` — min 8 chars, 1 uppercase, 1 number
  - `role` — must be `freelancer` or `employer`
- **Success `201`:**
```json
{
  "success": true,
  "data": {
    "user": { "id": "uuid", "name": "...", "email": "...", "phone": "...", "role": "employer", "created_at": "..." }
  }
}
```
- **Errors:** `422` field-level validation errors | `409` email already registered

---

#### `POST /api/auth/login`
- **Auth:** None
- **Request body:** `{ "email": "...", "password": "..." }`
- **Success `200`:**
```json
{ "success": true, "data": { "accessToken": "...", "refreshToken": "..." } }
```
- **Errors:** `401` invalid credentials | `422` validation errors

---

#### `POST /api/auth/refresh`
- **Auth:** None
- **Request body:** `{ "refreshToken": "..." }`
- **Success `200`:** `{ "success": true, "data": { "accessToken": "..." } }`
- **Errors:** `401` invalid/expired token

---

#### `GET /api/auth/me`
- **Auth:** Bearer access token
- **Role:** Any authenticated user
- **Success `200`:** Returns current user object (no password)
- **Errors:** `401` missing/invalid token

---

### Jobs Routes — `/api/jobs`

#### `GET /api/jobs`
- **Auth:** None (public)
- **Query params:**
  - `search` — searches title and description
  - `category`, `location`
  - `budget_min`, `budget_max`
  - `sort` — `newest` | `budget_high` | `budget_low`
  - `page`, `limit` (default 1, 10)
- **Success `200`:** `{ "success": true, "data": { "jobs": [...], "total": 42, "page": 1, "limit": 10 } }`

---

#### `POST /api/jobs`
- **Auth:** Bearer token
- **Role:** `employer` only
- **Request body:**
```json
{
  "title": "Build a React Dashboard",
  "description": "Need an experienced React dev",
  "category": "Web Development",
  "location": "Nairobi",
  "budget": 75000
}
```
- **Success `201`:** `{ "success": true, "data": { "job": { ... } } }`
- **Errors:** `403` not an employer | `422` validation errors

---

#### `GET /api/jobs/:id`
- **Auth:** None (public)
- **Success `200`:** Full job object + `proposal_count`
- **Errors:** `404` job not found

---

#### `POST /api/jobs/:id/proposals`
- **Auth:** Bearer token
- **Role:** `freelancer` only
- **Request body:**
```json
{
  "cover_letter": "I have 5 years of experience in React and ...",
  "proposed_budget": 65000,
  "timeline_days": 14
}
```
- **Validation:** `cover_letter` min 50 chars
- **Success `201`:** Proposal object
- **Errors:** `403` not a freelancer | `404` job not found | `409` duplicate proposal | `422` validation

---

#### `PUT /api/jobs/:id/proposals/:proposalId/accept`
- **Auth:** Bearer token
- **Role:** `employer` who owns the job
- **Success `200`:** Created contract object; all other proposals set to `rejected`
- **Errors:** `403` not employer / doesn't own job | `404` job or proposal not found

---

### Contract / Escrow Routes — `/api/contracts`

#### `POST /api/contracts/:id/fund`
- **Auth:** Bearer token
- **Role:** `employer`
- **Success `200`:** `{ mpesa_receipt: "MPE...", amount: 65000, status: "funded" }`
- **Errors:** `403` not employer | `400` wrong status

---

#### `POST /api/contracts/:id/deliver`
- **Auth:** Bearer token
- **Role:** `freelancer`
- **Success `200`:** `{ status: "delivered", delivered_at: "..." }`
- **Errors:** `403` not freelancer | `400` wrong status

---

#### `POST /api/contracts/:id/approve`
- **Auth:** Bearer token
- **Role:** `employer`
- **Success `200`:** `{ status: "released", freelancer_payout: 59800, platform_fee: 5200 }`
- **Errors:** `403` not employer | `400` wrong status

---

#### `POST /api/contracts/:id/dispute`
- **Auth:** Bearer token
- **Role:** Either party (employer or freelancer)
- **Request body:** `{ "reason": "Work was not delivered as per specifications ..." }`
- **Validation:** `reason` min 20 chars
- **Success `200`:** `{ status: "disputed" }`
- **Errors:** `403` not a party | `400` already released/disputed | `422` validation

---

## autoReleaseEscrow Utility (Q19)

Located at `src/utils/autoReleaseEscrow.js`. Finds all `delivered` contracts where `delivered_at` is more than 3 days ago and runs the approve/release logic for each.

```bash
# Run manually
node src/utils/autoReleaseEscrow.js
```

No cron is included; plug this into any scheduler (node-cron, AWS EventBridge, GitHub Actions schedule, etc.).

---

## Running Tests (Q20)

```bash
npm test
```

Three automated tests:
1. ✅ Successful registration returns `201` with correct user fields (no password)
2. ✅ Login with wrong password returns `401`
3. ✅ Freelancer cannot POST a job — returns `403`

---

## Payment Split Logic

On `approve`, the contract amount is split:
- **Freelancer:** 92%
- **Platform fee:** 8%

Both transactions are recorded in the `payments` table.
