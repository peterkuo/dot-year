# Dot Year (`dot-year`)

**[Open Dot Year](https://peterkuo.github.io/dot-year/)** · [All TaiOne Web Apps](https://peterkuo.github.io/webApps/)

A calm, 100% offline 365-day dot matrix journal for phones, tablets, and desktop browsers. Tap one intensity dot (`1–5`) in 3 seconds, optionally add a short one-line note, track 1–3 quiet habits in parallel, back up locally as JSON, and export a clean annual PNG poster.

> Status: **`v001 · Beta`** (working first release ready for daily use; awaiting final real-device polish before removing the Beta label).

## Key Features

- **3-second daily micro-log:** Choose an ink intensity (`1–5`) from the bottom thumb-zone dock and tap the same level again to clear.
- **365/366-day dot wall:** Architectural 12 × 31 strip layout on desktop and compact 3 × 4 month blocks on mobile—all days visible above the fold with zero horizontal overflow.
- **1–3 habit tracks:** Keep up to 3 parallel habits with instant renaming and undoable deletion.
- **Private short notes:** Optional 120-character note per day. Private note text is never included in share links or exported PNG posters.
- **Paper-calm palettes:** Switch between **Sumi (Grayscale)**, **Earth (Clay)**, and **Moss (Forest)** inside Help (`?`).
- **Annual PNG poster export:** Locally rendered portrait or landscape poster via Canvas 2D with optional summary stats.
- **JSON backup & restore:** Export, validate, preview, merge, or replace backups entirely on-device.
- **18 languages:** Automatic detection from the browser’s primary language (English fallback) or manual override.

## Privacy & Page Views

All dots, notes, tracks, and preferences stay 100% in your browser’s `localStorage`. There are no accounts, no servers, and zero uploads.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/dot-year/` with a fixed title and random cache buster. It excludes URL parameters, fragments, notes, entries, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates & Offline Use

Browser tabs check for a new release when opened or reloaded. Installed apps keep a separate copy; open **? → Check for updates and install** inside the installed app to upgrade it.

Save a fixed offline copy anytime with `Ctrl+S`, `⌘S`, or **? → Download offline HTML**. The saved HTML file stays on its downloaded version even when online.

- **iPhone / iPad:** In Safari, tap **Share → Add to Home Screen → Add**.
- **Android:** In Chrome, open **⋮ → Install** or **Add to Home screen**.

## Version History

Open **?** and expand **Version history** while online to open or download earlier fixed releases. Each release isolates its own local preferences and never overwrites your current app.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). Static & smoke verification also live in `tools/smoke.mjs`. After release authorization, publish from a clean `main` branch via `webapp-kit/tools/publish-app.mjs dot-year --publish --queue`.

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md) · [Rights](docs/RIGHTS.md)
