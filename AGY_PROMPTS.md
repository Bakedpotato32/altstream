# Ready-to-Paste Short Prompts (3x Less Quota Because GEMINI.md Handles Rules)

## 1. Liquid Water-Drop Video Player Overhaul
Overhaul @src/screens/Player.tsx and all Player*.tsx overlays/drawers into our Liquid Water-Drop Glass HUD:
- Reusable `WaterDropButton` with spring squish (`scale: 0.86`) and expanding white-cyan water-ripple ring on tap.
- Floating top-left back droplet + title/episode glass capsule; floating top-right clock/battery + spaced lock/PiP/fit/settings droplets.
- Glowing liquid ring spinner + `76x76` center water-drop play/pause orb flanked by tilting `-10s`/`+10s` droplets.
- Remove heavy dark bottom box: add expanding liquid scrubber (`4px`->`10px`) with floating time bubble + scrollable water-drop pills (`Speed`, `Audio`, `Subtitles`, `Skip Intro`, `Source`, `Next Ep`, `External`) + `Made with ❤️ by Karan` badge.
- Fix bloated subtitle outlines with precision 8-direction `textShadowRadius: 0` layers, plus radial double-tap ripples, vertical brightness/volume glass meters, and `2.0x` hold-speed pill.

## 2. Fluid Interactive Sources Overhaul + Customization Studio
Overhaul AvailableSourcesSheet, provider verification prompt handling, ProviderDrawer, and ProviderSourceManager:
- Suppress blocking `"Open provider website?"` popups during multi-provider search (skip silently with a small `Verify ↗` badge) and fix `"Allo"` button clipping to `"Allow"`.
- Replace starred text bar with animated filter pills (`All`, `Best Match`, `Hindi / Dual`, `1080p / 4K`, plus per-provider counts).
- Remove stacked `External Player` & `Copy Stream URL` buttons from cards; use sleek glass cards with poster, match/dub/quality badges, primary Play droplet, `•••` action popover, and inline spring-expanding dub/quality pills.
- Add a `Customize (⚙️)` sub-sheet persisted in storage: Preferred Audio (`Any/Hindi/English/Sub`), Preferred Quality (`Auto/4K/1080p/720p`), Sort Order, Card Density (`Rich/Compact/Auto-Expand`), and Silent Verification toggle.
- Upgrade ProviderDrawer & ProviderSourceManager with live latency badges, `Ping All`, and 1-tap priority reordering.

## 3. Zero-Config Auto Discovery + Built-In `vega-org` Bootstrapper
Make AltStream work out-of-the-box with zero manual setup:
- Set `"auto"` as default discovery mode: combine keyless Cinemeta (`https://v3-cinemeta.strem.io`) for Movies/Series + AniList/Jikan for Anime catalogs and episode thumbnails/titles (keep TMDB & AIOMetadata in Settings).
- Auto-register and sync the `"vega-org"` source shortcode silently on first boot so priority providers are ready immediately, with a subtle PrismToast and a `Restore Default Sources` button in ProviderSourceManager.
