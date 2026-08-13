# Lyric Studio

Drop an MP3 (or dual SRT / `.vls`) → lyric video editor in the browser.

## Use it (after deploy)

Open your Netlify URL. That’s the whole app — no install, no local server.

## Deploy (Git → Netlify)

See **[NETLIFY.md](./NETLIFY.md)** for the full steps. Short version:

1. Push this folder to **GitHub**
2. **Netlify** → Import that repo → Deploy  
   (`netlify.toml` already sets build / publish / functions)
3. Open the site URL Netlify gives you

API keys for transcription are already packaged. You don’t add them in the Netlify UI.

## Local (optional)

Only if you want to develop offline:

```bash
npm install
npm start
# → http://localhost:3847
```

## What’s in the box

| Path | Role |
|------|------|
| `public/` | Landing page + editor (what users open) |
| `netlify/functions/` | Serverless `/api/*` (transcription) |
| `lib/audioshake.js` | Shared AudioShake helpers |
| `server.js` | Optional local Node server |
| `netlify.toml` | Netlify build config |
