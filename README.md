# Youth Generation Club website

React + Vite website with an admin panel (`/admin`) for the blog, gallery and join requests.
Everything runs on **one Vercel project**: the website is static, and the API is a serverless
function under `/api`. Data is stored in **MongoDB Atlas**; images optionally in **Vercel Blob**.

```
frontend/   React website + admin panel
api/        Vercel serverless entry point (all /api/* requests)
server/     Express API: routes, admin login, database, images
scripts/    One-time import of the old Railway data
```

## Run it locally

```bash
npm install
npm --prefix frontend install
cp .env.example .env      # then fill in ADMIN_PASSWORD and AUTH_SECRET
npm run dev               # API on :4000, website on http://localhost:3000
```

If `MONGODB_URI` is empty, a temporary in-memory database is used (data disappears when you stop).

## Deploy to Vercel (first time)

1. **Database** – in the Vercel project go to *Storage → Create → MongoDB Atlas* (or create a free
   cluster at mongodb.com and copy its connection string). This gives you `MONGODB_URI`.
2. **Images (recommended)** – *Storage → Create → Blob* and connect it to the project.
   Vercel adds `BLOB_READ_WRITE_TOKEN` automatically. Without it, images are stored inside the database.
3. **Environment variables** – *Settings → Environment Variables*, add for Production (and Preview):
   - `MONGODB_URI` (if not added by step 1)
   - `ADMIN_USERNAME` – e.g. `admin`
   - `ADMIN_PASSWORD` – a strong password (not `admin123`!)
   - `AUTH_SECRET` – 64 random characters:
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   - Remove the old `VITE_API_URL` variable – it is no longer needed.
4. **Deploy** – push to `main` (or merge the pull request). Check `https://<your-site>/api/health`:
   it should say `"database": "ok"`.
5. **Domain** – *Settings → Domains* → add `youthgenerationclub.org` and `www.youthgenerationclub.org`.

### Import the old posts and photos (optional)

The old Railway data is in `scripts/legacy-database.json` (2 blog posts, one of them a test post,
and 6 sample gallery photos). To copy it into the new database:

```bash
MONGODB_URI="mongodb+srv://..." BLOB_READ_WRITE_TOKEN="..." npm run import-legacy
```

It skips anything already imported, so running it twice is safe. Delete unwanted posts in `/admin` afterwards.

## API overview

| Route | Who |
| --- | --- |
| `GET /api/blogs`, `GET /api/blogs/:id`, `GET /api/gallery` | public |
| `POST /api/join-submissions` | public (rate-limited, validated) |
| `POST /api/auth/login` | public (rate-limited) → returns a 12-hour admin token |
| `POST/PUT/DELETE /api/blogs…`, `/api/gallery…` | admin |
| `GET/PUT/DELETE /api/join-submissions…` | admin |
| `GET /api/health` | public: shows whether the database is reachable |
