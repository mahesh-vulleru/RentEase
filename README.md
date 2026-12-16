# RentEase

RentEase is a full-stack property rental and management platform connecting tenants, property owners, leasing agents, and administrators.

## Project Structure

- `frontend/` — React, TypeScript, Vite, Tailwind CSS, React Router
- `backend/` — Node.js, Express, TypeScript, MongoDB (Mongoose), JWT Auth
- `docs/` — Architecture and API documentation

## Getting Started

1. Copy `.env.example` to `backend/.env` and `frontend/.env` as needed.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Run development servers:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
4. Build both applications:
   ```bash
   npm run build
   ```
