# Pilani Eats

Food ordering for the BITS Pilani campus: students order, restaurants accept, riders deliver, and the student follows the rider on a live map.

Live demo: https://pilani-eats.vercel.app

## Run it

1. Install [Node.js](https://nodejs.org).
2. Copy `.env.example` to `.env.local` and fill in both values (Supabase > Project Settings > API). Use the publishable key, never the secret one.
3. Run:

```bash
npm install
npm run dev
```

4. Open http://localhost:3000.

## Where things are

- `src/app`: the pages (`/` student, `/owner` restaurant, `/rider` deliveries, `/admin` admin)
- `src/components`, `src/lib`: shared parts, including the live map (`LiveMap.tsx`, `track.ts`)
- `supabase/migrations`: database tables and rules, run in number order, then `supabase/seed.sql` for sample shops
- `docs`: the build plan and notes on the videos that inspired it

## Check it

```bash
npx vitest run
npx tsc --noEmit
npx eslint .
```
