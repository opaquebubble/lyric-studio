# Deploy Lyric Studio (Git → Netlify)

Once this is live, you only open the website. No app to run on your computer.

AudioShake is already packaged — **no API keys to add in Netlify**.

---

## One-time setup

### 1. Put the project on GitHub

**Option A — GitHub website**
1. Go to [github.com/new](https://github.com/new)
2. Name it e.g. `lyric-studio` (Private is fine)
3. **Don’t** add a README
4. Create repository
5. On your Mac, open **Terminal** and run (swap in your GitHub username/repo):

```bash
cd "/Users/trevorvenerable/Documents/Grok Sandbox/lyric-studio 2.5"
git remote add origin https://github.com/YOUR_USERNAME/lyric-studio.git
git branch -M main
git push -u origin main
```

**Option B — GitHub Desktop**  
File → Add Local Repository → pick the `lyric-studio 2.5` folder → Publish repository.

---

### 2. Connect Netlify to that repo

1. Open [app.netlify.com](https://app.netlify.com) → sign in (GitHub login is easiest)
2. **Add new site** → **Import an existing project**
3. Choose **GitHub** → authorize → pick `lyric-studio`
4. Build settings should auto-fill from `netlify.toml`:

   | Field | Value |
   |-------|--------|
   | Build command | `npm install` |
   | Publish directory | `public` |
   | Functions directory | `netlify/functions` |

5. **Deploy site** — wait until it says published
6. Open the URL Netlify gives you (e.g. `https://random-name.netlify.app`)

That’s it. No env vars. No local server after this.

---

### 3. Check it works

| Check | URL |
|--------|-----|
| App | `https://YOUR-SITE.netlify.app/` |
| API | `https://YOUR-SITE.netlify.app/api/health` → should show `"ok": true` |

Use **Demo mode**, drop a `.vls`, or drop a **small** MP3.

---

## Day-to-day (updates)

Change files on your Mac, then:

```bash
cd "/Users/trevorvenerable/Documents/Grok Sandbox/lyric-studio 2.5"
git add -A
git commit -m "Update lyric studio"
git push
```

Netlify redeploys automatically. When it’s done, refresh the website.

---

## What you use on your device

| | |
|--|--|
| **After deploy** | Just the webpage (Safari/Chrome) |
| **To edit & ship changes** | Edit files + `git push` (or GitHub Desktop) |
| **Local Node server** | Not required for the live site |

---

## Limits (Netlify free)

- Large MP3 uploads can fail (~6MB body limit on free tier). Use shorter clips, **Demo**, or **SRT / .vls** import.
- Transcription runs as short serverless steps (already wired).

Optional later: Site settings → Environment variables if you want to rotate the AudioShake key without editing code.
