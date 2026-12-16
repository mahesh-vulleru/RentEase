# RentEase Architecture

## Backend (`backend/src`)
- **Config**: `config/env.ts` and `config/db.ts` manage environment variables and MongoDB connectivity.
- **Models**: Mongoose schemas for `User`, `Property`, `Lease`, `Payment`, `MaintenanceRequest`, and `Application`.
- **Middleware**: `auth.ts` provides JWT verification (`protect`) and role-based access control (`authorize`). `errorHandler.ts` handles 404 and unhandled errors.
- **Routes**: REST endpoints under `/api/auth`, `/api/properties`, `/api/leases`, `/api/payments`, `/api/maintenance`, and `/api/dashboard`.

## Frontend (`frontend/src`)
- **Layouts**: `PublicLayout` (Navbar + Footer) and `DashboardLayout` (role-aware Sidebar).
- **Routing**: Role-protected routes in `App.tsx` for `/dashboard/tenant`, `/dashboard/owner`, `/dashboard/agent`, and `/dashboard/admin`.
- **State**: `AuthContext` manages JWT persistence, user session, and quick demo role switching.
