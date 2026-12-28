# TimTV Stremio Add-on + Magnet Vault

Self-contained Next.js (App Router) + TypeScript + Tailwind + Supabase app that provides:
- A Stremio add-on (`manifest`, `catalog`, `meta`, `stream`)
- A dark-mode admin dashboard to manage categories and magnet links

## Stremio Identity
- Add-on ID: `com.timothylha.timtv`
- Name: `TimTV Vault`
- Version: `1.0.0`
- Resources: `catalog`, `meta`, `stream`
- Types: `movie`, `series`

## Project Location / Vercel Root Directory
- If this repo is used as a standalone web app repo, deploy from the **repo root**.
- If this code is placed inside an existing repo as a subfolder named `stremio-addon/`, set Vercel **Root Directory** to `stremio-addon`.

## 1) Supabase Setup
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. Copy project URL and keys.

The schema creates:
- `categories`
- `saved_magnets`
- indexes on `category_id`, `imdb_id`, `info_hash`
- starter seed categories (`4k-dolby-vision`, `imax-favorites`, `watch-later`, `series-vault`)

## 2) Environment Variables
Create `.env.local` (or configure in Vercel):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
ADMIN_SECRET=change-me-to-a-long-random-secret
```

Notes:
- Stremio read endpoints are public.
- Write endpoints (`/api/categories`, `/api/magnets`) require `x-admin-secret: <ADMIN_SECRET>`.
- The dashboard asks for the admin secret in the UI and sends it as a header for write actions.

## 3) Local Development
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## 4) Vercel Deployment
1. Import the GitHub repo into Vercel.
2. Framework preset: **Next.js**.
3. Root Directory:
   - `.` (root) if app is at repo root
   - `stremio-addon` if app is inside that subfolder
4. Add env vars from `.env.example`.
5. Deploy.

## 5) Stremio Installation
After deploy, your manifest URL is:
- `https://<your-vercel-domain>/manifest.json`

Stremio install URL (copy button in dashboard):
- `stremio://<your-vercel-domain>/manifest.json`

You can also paste the HTTPS manifest URL directly into Stremio's add-on install dialog.

## API Routes (Stremio)
- `GET /manifest.json` (rewrites to `/api/manifest.json`)
- `GET /catalog/:type/:id.json`
- `GET /meta/:type/:id.json`
- `GET /stream/:type/:id.json`

All Stremio routes return CORS headers and handle `OPTIONS`.

## Admin API (Protected Writes)
- `GET/POST/PUT/DELETE /api/categories`
- `GET/POST/PUT/DELETE /api/magnets`

`POST/PUT/DELETE` require `x-admin-secret`.
