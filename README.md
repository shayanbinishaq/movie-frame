# FRAME — Cross-Platform Entertainment Library (Open Source)

A self-hosted, open-source entertainment tracker (Anime, TV Shows, Movies) built with **React + Vite + Node.js Express**, featuring **user accounts** so you can sync your watchlist across your phone, tablet, and laptop.

## Zero-Config Storage
* **On Netlify**: Uses **Netlify Blobs** automatically—no external database signup, no database URL, and no tokens required.
* **Locally**: Automatically saves data to a local `.local-data/` folder so it works out of the box on your laptop.

## Quick Deploy to Netlify
1. Push this folder to a public or private GitHub repository.
2. Import the repository into **Netlify** (`Build command: npm run build`, `Publish directory: dist`).
3. Click **Deploy**! (Optionally set `JWT_SECRET` in Netlify Environment Variables for custom token signing).

## Local Development
```bash
npm install
# Terminal 1: Start Node.js API
npm run server
# Terminal 2: Start React + Vite frontend
npm run dev
```

## License
MIT License — free to use, modify, and self-host.
