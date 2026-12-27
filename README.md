# Sampul

Personal diary for books, manga, comics and albums: log what you read or listened to, rate it 1.0–10.0 and write a review. A sibling of Cinescope: static PWA, no server, data stays in the browser.

App: https://postfoxes.github.io/sampul/

Requires Node.js 20+ for tests and the local server only.

```powershell
npm test
npm run dev
```

Then open http://localhost:5174/.

- `app/`: the app (static files, no build step)
- `tests/`: unit tests
- `docs/`: design and implementation plan (Indonesian)

After adding or removing a file under `app/`, or changing `app/version.js`, run `npm run manifest`: the service worker caches the files listed in `app/sw-manifest.js` (a test fails when it is out of date). Every release needs a new version number, or installed apps keep the old files.

The service worker is off on localhost. Open `http://localhost:5174/?sw=1` to test offline mode and `?sw=0` to remove it again.

Every push to `main` runs the tests and then publishes `app/` to GitHub Pages (`.github/workflows/deploy.yml`).
