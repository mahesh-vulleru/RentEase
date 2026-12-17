# RentEase

RentEase is a full-stack property rental platform supporting four user roles (**Tenant**, **Owner**, **Agent**, and **Admin**) with role-based dashboards, property listings, visit scheduling, rental applications, leases, payments, maintenance requests, and verification workflows.

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript
- **Database:** MongoDB with Mongoose
- **Authentication:** JWT (`jsonwebtoken`) + `bcryptjs`

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB instance (local or Atlas)

### Installation

```bash
npm --prefix backend install
npm --prefix frontend install
```

### Environment Variables

Create `backend/.env`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/rentease
JWT_SECRET=replace-with-a-strong-secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173

# Optional Cloudinary image upload configuration
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Create `frontend/.env` (optional, defaults to `http://localhost:5000`):

```env
VITE_API_URL=http://localhost:5000
```

### Running Locally

Start the backend and frontend development servers in separate terminals:

```bash
npm --prefix backend run dev
npm --prefix frontend run dev
```

## Authentication Flow

1. Users register (`POST /api/auth/register`) or log in (`POST /api/auth/login`).
2. The backend returns a signed JWT (`token`) containing `id`, `role`, and `tokenVersion`.
3. Protected endpoints require `Authorization: Bearer <token>`.
4. `protect` middleware verifies the JWT, checks `user.isActive`, validates `tokenVersion`, and rejects tokens issued before a password change.
5. Role-based middleware (`authorize(...)` / `requirePermission(...)`) enforces access for `tenant`, `owner`, `agent`, and `admin`.

## API Endpoints

### Health
- `GET /api/health` — Service health check

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register a new user (`tenant`, `owner`, or `agent`)
- `POST /api/auth/login` — Authenticate and receive JWT
- `POST /api/auth/logout` — Invalidate current session
- `GET /api/auth/me` — Get authenticated user profile
- `GET /api/auth/permissions` — Get role-permission matrix

Example login request:

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"tenant@example.com","password":"Password123"}'
```

### Properties (`/api/properties`)
- `GET /api/properties` — List public properties (supports search/filtering)
- `GET /api/properties/:id` — Get property details
- `POST /api/properties` — Create property (`owner`, `agent`, `admin`)
- `PUT /api/properties/:id` — Update property (`owner`, `agent`, `admin`)
- `PATCH /api/properties/:id/archive` — Archive property
- `DELETE /api/properties/:id` — Delete property

### Leases, Payments & Maintenance
- `GET /api/leases` / `POST /api/leases` — List or create leases (`owner`, `agent`, `admin` for creation)
- `GET /api/payments` / `POST /api/payments` — List or record payments
- `GET /api/maintenance` / `POST /api/maintenance` / `PATCH /api/maintenance/:id` — Manage maintenance requests

### Role-Specific Routes
- **Tenant:** `/api/tenant/*` (dashboard, saved properties, applications, visits, leases, payments, maintenance, preferences, settings)
- **Owner:** `/api/v1/owner/*` (dashboard, income, properties, verification)
- **Agent:** `/api/v1/agent/*` (dashboard, properties, leads, visits, agreements, payments, verification)
- **Admin:** `/api/admin/*` and `/api/dashboard/admin/*` (users, roles, tenant support, bookings, property directory/verification, owner/agent verifications)

## Testing & Builds

Run backend tests:

```bash
npm --prefix backend test
```

Build backend and frontend:

```bash
npm --prefix backend run build
npm --prefix frontend run build
```
