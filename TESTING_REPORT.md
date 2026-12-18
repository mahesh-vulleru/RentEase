# RentEase Testing Report

## Test Infrastructure
- **Backend**: `node:test` + `tsx --test` (`npm --prefix backend test`)
- **Frontend**: `Vitest` + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom` (`npm --prefix frontend test`)

## Test Results Summary
- **Backend Security & Validation (`backend/src/tests/securityValidation.test.ts`)**: 6/6 passed
  - ObjectId, string, positive number, and bounded integer validation helpers
  - Centralized `errorHandler` mapping (`CastError` -> 400, `11000` -> 409, `500` production message/stack hiding)
  - Missing, malformed, and expired JWT rejection (`401`)
  - Role-based authorization on `POST /api/leases` (`403` for tenant, `400` for invalid payload)
  - ObjectId parameter validation on `PATCH /api/maintenance/:id` and payload validation on `POST /api/payments`
- **Frontend Auth & Routing (`frontend/src/test/authAndRouting.test.tsx`)**:
  - `apiFetch` attaches `Authorization: Bearer <token>` and clears `localStorage` on `401`
  - `AuthContext` clears user/token state on `rentease:unauthorized`
  - `ProtectedRoute` redirects unauthenticated users to `/login`
- **Known Pre-Existing Backend Test Failures**:
  - `agentDashboard.test.ts` (empty dashboard state assertion)
  - `ownerOccupancy.test.ts` (`GET /api/v1/owner/dashboard/occupancy` 404)
  - `ownerVerification.test.ts` (filter/status mismatch)
  - `verification.test.ts` (pending listing update status)
