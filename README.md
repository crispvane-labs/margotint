# MargoTint — YouTube Captions

A local-first, zero-PII Chrome Manifest V3 extension for customizing YouTube captions with high-contrast accessibility.

## Features

- **Caption Font Outline Thickness & Colour:** Adjust caption outline thickness (`0.0 px`–`6.0 px`, `0.5 px` steps) and choose any custom hex colour or high-contrast quick preset (`-webkit-text-stroke` + `paint-order: stroke fill`).
- **Rounded-Corner Background Rectangle Toggle:** Switch a translucent dark rounded-corner background pill behind caption text On or Off with one click.
- **Dynamic Frame-Clamped Font Size (`−` / `+`):** Increase captions up to the live maximum supported by the current YouTube video window frame (`ResizeObserver` across Normal, Theater, Fullscreen, Miniplayer, and Shorts) and decrease down to a strict `14 px` readability floor.
- **Optional On-Player Quick-Control Strip:** Isolated closed Shadow DOM toolbar in the top-right corner of the YouTube player for fullscreen adjustments, toggleable in **Settings**.
- **Accessible Monochrome UI:** Pure `#000000` / `#FFFFFF` Light, Dark, and Auto (OS-following) modes, unassigned-by-default keyboard shortcuts (`Shortcut Mapping`), and Boolean-operator Help search (`AND`, `OR`, `NOT`, `"phrase"`, `*`, `?`).

## Privacy & Permissions

- **Zero-PII Local-First Design:** No user accounts, no telemetry, no remote scripts, and no external network requests. All settings are stored strictly on-device via `chrome.storage.local`.
- **Minimum Permissions:** Requires only `"storage"` and content-script access limited to `https://www.youtube.com/*` and `https://m.youtube.com/*`.

## Development & Testing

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
