# NCPBA league site
## Deploy
1. Push these files to the root of a GitHub repo.
2. Create a PostgreSQL database (Supabase or Render) and copy its connection string. On Supabase use the "Session pooler" string.
3. In Render choose New > Blueprint, pick the repo, then set DATABASE_URL and ADMIN_CODE (long and private).
Tables are created on first start. Change ADMIN_CODE or SESSION_SECRET to revoke admin sessions.

Local: `npm install`, set the three variables, `npm start`. Set PGSSL=off for a local database.

## Not in this version
User accounts/following, multiple admin accounts, playoffs/brackets, championships, awards, records,
calendar views, image uploads (use image URLs), site customization, separate divisions management, rollback.
