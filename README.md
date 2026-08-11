# AZURA Writer — Arabic Handwriting Studio

Client-side Next.js app that turns typed Arabic into realistic handwritten pages via:

- HarfBuzz WASM shaping + OpenType.js outlines
- Writing Motion Engine (deterministic transform layer)
- Immutable Effect Graph (Nib + Material + effects)
- Document Scene Graph (geometry ≠ appearance)
- SVG Renderer (Renderer interface) + vector SVG/PDF export
- Canvas-first writing studio UI with themeable chrome
- Rule-based AssistantProvider (swappable)
- Versioned `.wrdoc` format

## Develop

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm test
npm run build
```

## Deploy (Hostinger / Node)

**Do not merge builds.** A new deploy must replace the whole `.next` folder. Mixing an old HTML shell with new chunks (or uploading only `public/`) causes `ChunkLoadError` / `404` on `/_next/static/chunks/*.js` and features like signature photo upload disappear.

### Preferred (build on the server)

```bash
npm ci
npm run build
npm start
```

### Or pack locally then upload

```bash
npm run pack:hostinger
```

Uploads `azurawriter-hostinger.zip` (includes `.next` + `src` + `public`). On Hostinger:

1. Stop the Node app.
2. **Delete** the old app files — especially `.next` (and any copied `_next` static tree).
3. Extract the new zip / pull the new code.
4. Run `npm ci && npm run build && npm start` (safest) **or** `npm ci --omit=dev && npm start` if the packed `.next` matches the server Node version.
5. **Purge Hostinger CDN / cache**.
6. Open Incognito: `https://your-host/?_cb=1` and confirm status bar **Build: v0.1.3** (or newer).

The app ships with `force-dynamic` HTML, middleware/`next.config` `no-store` headers, and a unique `generateBuildId` so Hostinger/CDN should not pin a stale HTML↔chunk map. Always purge CDN after upload anyway.

`postinstall` / `build` sync HarfBuzz into `public/vendor/harfbuzz`, FFmpeg core into `public/vendor/ffmpeg` (same-origin MP4 encode — no jsDelivr), and discover fonts from `public/fonts/`. Favicon: `public/favicon.svg` (also `src/app/icon.svg`).

### If you see ChunkLoadError 404

The browser (or CDN) is using HTML that points at JS files that are not on the server.

1. Purge Hostinger CDN.
2. Incognito + `?_cb=1` hard load.
3. If still broken: delete `.next` on the server and run a clean `npm ci && npm run build`.
4. Confirm these URLs return **200** (not 404), using hashes from View Source:
   - `/_next/static/chunks/webpack-*.js`
   - `/_next/static/chunks/app/page-*.js`
5. Confirm the document `Cache-Control` is `no-store` / `no-cache` (not `s-maxage=31536000`).

## Architecture

Scene Graph → Writing Motion → Material/Effect Graph → Paper Engine → Renderer → Exporters.
UI talks only to `RenderBridge` (main-thread today, worker-ready).

See [ROADMAP.md](ROADMAP.md) for phase status and planned tracks (Arabic marks, video export, social presets).
