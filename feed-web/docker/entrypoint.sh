#!/bin/sh
set -e

echo "[feed-web] Applying database schema…"
until npx prisma db push; do
  echo "[feed-web] Waiting for Postgres…"
  sleep 2
done

echo "[feed-web] Seeding demo users, keys, and feed history…"
npm run db:seed

echo "[feed-web] Starting Next.js on :3001"
exec npm start
