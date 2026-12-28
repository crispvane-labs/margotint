# MargoTint

A local-first, zero-PII Chrome Manifest V3 extension for customizing YouTube captions with high-contrast accessibility.

## Features

- **Background & Box:** Rounded caption box with `0%`–`100%` background & window opacity, hover-only alternating black/white dotted borders (auto-hidden and non-interactive in fullscreen), drag borders to resize, drag corners with a hand cursor to reposition, plus 8 keyboard-accessible Move/Resize nudge buttons in the popup (WCAG 2.2 AA).
- **Font & Size:** Nine alphabetically sorted font families including **Dyslexie** and **OpenDyslexic** (not bundled; used when installed on your device), custom font colour/opacity, and a digits-only **`Enter px`** fixed font-size input (strict `14 px` readability floor and live box/frame ceiling) with top-left page-turning when words fill the box.
- **Outline & Edge:** Outline thickness (`0.0 px`–`18.0 px`, `0.5 px` steps), **Outline None** + custom hex colour/presets (`-webkit-text-stroke` + `paint-order: stroke fill`), and em-scaled Character Edge Styles (`None`, `Drop shadow`, `Raised`, `Depressed`).
- **Accessible Monochrome UI:** Pure `#000000` / `#FFFFFF` Light, Dark, and Auto (OS-following) modes, unassigned-by-default keyboard shortcuts (`Shortcut Mapping`), and linear-time Boolean-operator Help search (`AND`, `OR`, `NOT`, `"phrase"`, `*`, `?`).

## Privacy & Permissions

- **Zero-PII Local-First Design:** No user accounts, no telemetry, no remote scripts, and no external network requests. All settings are stored strictly on-device via `chrome.storage.local`.
- **Minimum Permissions:** Requires only `"storage"` and content-script access limited to `https://www.youtube.com/*` and `https://m.youtube.com/*`.

## Development & Testing

Requires **Google Chrome 123+** (`paint-order` support on HTML text).

```bash
npm test
```

## Dual-Target Packaging

Build a clean untracked Chrome Web Store `.zip` archive and CycloneDX SBOM:

```bash
node scripts/build.mjs
```

Optional store-only publisher attribution can be supplied exclusively at build time via `--cws-publisher` and `--cws-email` (kept strictly outside Git-tracked files).

## Documentation & Governance

- [Privacy Policy](docs/PRIVACY.md)
- [Security Policy](SECURITY.md)
- [Trademark & Non-Affiliation Notice](docs/TRADEMARK_NOTICE.md)
- [Third-Party Notices](docs/THIRD_PARTY_NOTICES.md)
- [License](LICENSE)
- Public documentation & support portal: https://crispvanelabs.com
