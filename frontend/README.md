# Astrix Relay Frontend

React + TypeScript + Vite web interface for the Astrix Relay clinic appointment booking API.

## Local Development

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The dev server starts at `http://localhost:5173` and proxies `/api` requests to `http://localhost:8000`.

### Environment Variables

- `VITE_API_URL`: Backend API v1 base URL (default: `http://localhost:8000/api/v1`).
- `VITE_RAZORPAY_DEMO_SECRET`: Sandbox Razorpay secret used for local checkout signature verification when `key_id` starts with `rzp_test_astrixdemo`.

## Production Build

```bash
cd frontend
npm run build
npm run preview
```

## Docker Compose

From the repository root:

```bash
docker compose up --build
```

The Nginx container serves the built SPA on `http://localhost:3000`.
