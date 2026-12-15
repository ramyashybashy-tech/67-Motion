# 67 Motion — web rebuild + iPhone wrapper (no auth)

A rebuild of the iOS app **SOUL STUDIO / Soul Motion 5.11.0**
(`C:\Users\yr379\Downloads\SoulMotionV1\Payload\SOUL STUDIO.app`) with no account
system. There is **no sign-in, no sign-up, no username, no Google or Firebase
login, no email code, no device activation, no licence check and no session or
token** in the code. Open the page and edit.

The app is called **67 Motion**. The app icon and the logo in the top-left corner
come from the 67 Motion image supplied by the owner. Files:
`public/assets/img/logo-192.png` (top-left logo), `app-icon-192.png`,
`app-icon-512.png`, `apple-touch-icon-67.png`, `logo.png`, plus the iOS
`ios/SoulMotion/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png`.

Extra assets come from `C:\Users\yr379\Downloads\67 Motion Assets` (pack `Motion`):
282 extra effects from `LIB3/effect_catalogue_full.json`, 5 dark intro videos
(`LIB3/onboarding-video-dark-*.mp4`) and the Space Grotesk font
(`LIB3/SpaceGrotesk.ttf`).

## Run on the computer

```bash
npm start
```

Open http://127.0.0.1:5173. Node.js 20+ is the only requirement. No npm packages.

## Open it on an iPhone (no build needed)

1. Start the server so the phone can reach it:
   ```bash
   HOST=0.0.0.0 npm start
   ```
2. Find the computer IP address (for example `192.168.1.20`). The computer
   firewall must allow Node.js on port 5173.
3. On the iPhone (same Wi-Fi) open `http://192.168.1.20:5173` in Safari.
4. Tap **Share → Add to Home Screen**. It opens full screen as an app (PWA:
   `manifest.webmanifest` + `sw.js` cache the shell).
5. For the AI assistant in the installed app: tap **⚙ → AI server URL** and enter
   `http://192.168.1.20:5173`. Then start the model on the computer (next section).

## First start: name screen

On the first launch the app shows a start screen and asks **"What is your name?"**.
The name is saved on the device only (`localStorage` key `soulmotion.user.name`).
It is not an account, login or session. After that the home screen shows
**"❄ Welcome back, <name>!"**. You can change the name later in **⚙ → Your name**.

## Build the iOS app (.ipa)

The `.ipa` cannot be compiled on Windows: an IPA needs an arm64 iOS binary from
Xcode (macOS). The Xcode project is ready in `ios/` (SwiftUI + WKWebView wrapper
around the same web app).

On a Mac with Xcode:

```bash
brew install xcodegen        # once
cd ios
./build_ipa.sh               # unsigned .ipa -> ios/build/67Motion.ipa
TEAM_ID=ABCDE12345 ./build_ipa.sh   # signed with your Apple Developer team
```

The script copies `../public` into `SoulMotion/web`, generates the Xcode project,
archives it and zips `Payload/` into `67Motion.ipa`. On the iPhone home screen the app shows as **67 Motion** with the new icon (the Xcode target and bundle folder stay named `SoulMotion` so the script paths do not change).
Sign an unsigned `.ipa` with AltStore, Sideloadly or TrollStore.

### Build without a Mac (GitHub Actions)

A cloud Mac can build the `.ipa` for you. The workflow is in
`.github/workflows/ios-unsigned.yml`.

1. Put this project in a GitHub repository.
2. Open the repository on GitHub → **Actions** → **Build 67 Motion IPA (unsigned)** → **Run workflow**.
3. When the run is green, open the run and download the artifact **67Motion-unsigned-ipa**.
4. Unzip the artifact to get **67Motion.ipa**.
5. On Windows, connect the iPhone and use **Sideloadly** (or AltStore) with your Apple ID to sign and install the `.ipa`.

A free Apple ID signs the app for 7 days. A paid Apple Developer account signs it for a year.

The wrapper includes:

- `soulapp://` scheme handler that serves the bundled web app with MIME types
  and Range requests (video/audio seeking), single-page fallback to `index.html`.
- Finder-style file input: Photo & Video Library (PHPicker) and Files app.
- Native JavaScript alert / confirm / prompt dialogs.
- Project and settings storage mirrored to `UserDefaults`, so data survives app
  restarts.
- Allowed local network access (`NSAllowsArbitraryLoads`, local network usage
  text) so the app can call `http://<computer>:5173` for the local AI model.
- Full-screen iPhone layout with safe areas and the generated app icon.

## iPhone UI

- `viewport-fit=cover`, safe-area padding for notch and home bar, no sideways
  scroll at 390 px width.
- Inspector becomes a slide-over sheet. Open it with **✎** in the top bar.
- Drawers become bottom sheets above the toolbar.
- Touch targets: toolbar tools 56×50 px, top-bar buttons 36 px, inputs 16 px.
- Landscape layout and small-phone layout (≤ 380 px) are included.

## Appearance and glow (⚙)

Open **⚙** on the home page or in the editor. Options apply at once and stay on
the device (`localStorage` key `soulmotion.theme.v1`). The panel shows the current
theme colour with its name and hex code, plus a small preview:

- Accent colour: 7 presets (Soul Lime, Violet, Cyan, Pink, Amber, Heat, Ice) or
  any custom colour.
- Glow intensity 0–100 % (drives CSS `--glow`).
- Glow on buttons, glow on cards and panels, animations on/off.
- Background style: Aurora, Grid, Dusk, **🎄 Christmas**, Plain. Christmas
  switches to the winter night scene (`assets/img/christmas-night.png`), frosty
  snow-capped cards, falling snow, icy blue glow and accent `#7cc8ff`. You can
  still change the accent, glow and other options after picking it.
- Interface font: system or bundled Space Grotesk.
- Your name: display name for the welcome line on the home screen.
- AI server URL for phone use.

## Local AI model

`server/assistant.mjs` finds a local OpenAI-compatible model server by itself:

1. `LLM_BASE_URL` if set (env: `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`)
2. Ollama at `http://127.0.0.1:11434/v1`
3. llama.cpp at `http://127.0.0.1:9931/v1` or `:8080/v1`

It lists installed models and picks the uncensored Qwen3-4B first. On this
machine it found `hf.co/IamLucif3r/Qwen3-4B-Instruct-2507-Abliterated:Q4_K_M` in
Ollama and selected it automatically. The AI panel shows a model list so you can
switch models.

Start the model with Ollama:

```bash
ollama run hf.co/IamLucif3r/Qwen3-4B-Instruct-2507-Abliterated:Q4_K_M
```

Or with llama.cpp (from the model card):

```bash
llama serve -hf IamLucif3r/Qwen3-4B-Instruct-2507-Abliterated:Q4_K_M
```

Or run Ollama with an override:

```bash
LLM_BASE_URL=http://127.0.0.1:11434/v1 LLM_MODEL=hf.co/IamLucif3r/Qwen3-4B-Instruct-2507-Abliterated:Q4_K_M npm start
```

The assistant sends the prompt and a small project summary to that local server.
It returns edit commands (add effect, preset, rotate, opacity, scale, position,
mute, speed, add text/overlay/sound, duration, undo/redo) which the editor runs.
If the server is off, a small offline planner handles simple commands and says so.
If a single-layer command arrives with no selected layer, it uses the first video
layer (or the first layer).

## What is in the rebuild

- **Home**: 67 Motion logo and title in the top-left corner, projects in
  `localStorage`, canvas shape (16:9, 9:16, 1:1, 4:5), demo project, project
  file import/export.
- **Editor**: canvas preview, timeline, playhead, tracks, drag/resize clips,
  play/pause/step/loop, undo/redo, keyboard shortcuts.
- **Layers**: images, overlays (PNG), overlay videos (MP4), text, shapes, audio.
  Position, scale, rotation, opacity, keyframes, fit, speed, volume, mute, font
  choice (System, Space Grotesk, Georgia, Mono).
- **Effects**: 926 effects (644 from the app bundle, 282 from the Maki Motion
  pack). Effect cards draw their own preview tile with a **"67"** sample, using
  the real effect engine (no "SOUL" preview images). 533 effects run real canvas
  operations: **3D shapes** (cube, cylinder, sphere, ellipsoid, torus, pyramid,
  octahedron, star polyhedron, hollow box, plus/cross prism, extrude, bevel,
  3D card, tile scatter, 3D environments), **Grid Repeat / Linear / Radial /
  Scatter / Path / Tile / Mirror / Flip / Wipe / Iris / Crop / Round rect /
  Feather / Outline / Drop shadow / 3D rotate / Perspective**, **distortions**
  (wave, flag, bulge, pinch, fisheye, twirl, vortex, ripple, tunnel,
  kaleidoscope, pixelate, RGB split, old TV, bump map, noise warp, polar,
  pixel sort, glass, shatter, paper fold, parallax), **stylize** (halftone, edge
  modes, posterize, threshold, ASCII, matrix, scanlines, CRT, VHS, glitch,
  static, hex mosaic, low poly, crystal, oil/water paint, double expose, grunge)
  and **generated visuals / scenes** (grid, checker, dots, stripes, hex, plasma,
  aurora, clouds, fractal, stars, snow, rain, confetti, bubbles, fire,
  fireworks, lightning, DNA, heart, star, mandala, ribbon, waveform, countdown,
  clapboard, mountains, city, canyon, coast/ocean, forest, desert, sunset,
  space, neon, rays, eclipse, black bars, Z bar, audio spectrum), plus Motion
  pack streak blurs (linear, spin, zoom), shake / swing / pulse / jitter /
  breathe / drift / move along path transforms, blink and fade opacity, and
  dissolve wipes. The other 393 effects are colour, blur, glow, light, key,
  text/time helper and animation effects and run as CSS filters. `anim.*`
  drives timeline motion.
  Each effect has a **⋯ options button** on its card and in the inspector:
  strength, amount, tiles, 3D size/turn speed, blur amount, hue, saturation,
  contrast, brightness, warmth, glow, vignette, speed/intensity. Values are
  stored per effect.
- **Text animations and presets**: the Text panel has a library of 16 text
  presets (style + animation) and 17 animation options: fade in/out, pop in,
  zoom in, slide up/down/left/right, typewriter, blur in, wipe reveal, rotate in,
  bounce, pulse, float, glow pulse and shake. Select a text layer to change its
  animation and animation length in the inspector.
- **Layer control**: click a layer (text, video, image, shape or audio) to see its
  layer options in the inspector: a **"Layer N of M"** number label and
  **⬆ Move up / ⬇ Move down** buttons. Up brings the layer in front of the
  layers above it; down sends it behind the layers below it. Timeline rows also
  show the layer number (#1, #2, ...).
### What still runs as a CSS filter (393 effects)

These effects change colour, light, blur, transparency or are helpers. A CSS
filter does their real job.

| Group | Count | Examples |
| --- | --- | --- |
| Studio 100 colour and glow | 25 | `studio100.color.00–09` (10 colour grades), `studio100.glow.00–14` (15 glow presets) |
| Motion pack | 87 | Colour / LUT / curves / channel maps (35), glow / flare / aura / haze / flicker / shadow (23), blur / sharpen / noise (11), keyers / matte tools (6), text / time / helper tools (12: Count Up/Down, Timecode, Text Spacing/Transform/Randomizer, Echo Keyframes, Parenting Helper, Scale Assist, Time Quantization, Drawing Progress) |
| Core colour | 65 | `color.*` grades, LUT looks, temperature, saturation, monochrome, invert |
| Core blur | 38 | `blur.*` gaussian, box, motion, lens, soft, dreamy |
| Core light and glow | 51 | `light.*`: leaks, flares, bloom, glow, rays, vignette |
| Core keying | 20 | `key.*` chroma key, luma key, matte tools, spill |
| Core stylize colour | 21 | Analog, Burn In, Color Blind, Duotone, Grain, Infrared, Iridescent, Negative, Night Vision, Old Photo, Retro Print, Risograph, Stencil, Thermal, Unsharp Mask, Dissolve, Stroke tools |
| Animation and audio | 65 | `anim.*` (44), `animation.*` (15), `audio.*` (6) — timeline behaviour |
| Misc filters | 21 | `studio.*` (7), `proc.*` colour/light/blur (7), `other.*` colour tools (4), `threeD.rimLight`, `ultra.deepGlow`, `transform.anchor` |

Total: 533 real canvas operations + 393 CSS filter effects = 926 effects.

- **Library**: 1092 assets (500 overlay PNGs, anime FX pack, overlay videos, 5
  Motion intro clips, stills), 34 sounds, 31 3D model entries.
- **Export**: WebM video (real-time canvas capture, video only), PNG frame,
  project JSON.
- **AI Assistant**: local model with automatic provider and uncensored model
  detection, model picker, offline planner fallback.

## REA inspection summary (before rebuild)

Target: `Payload/SOUL STUDIO.app` — iOS 26 arm64 Swift app, 132 MB Mach-O,
331 app source objects, 25 localizations, 2662 files.

| Topic | Finding |
| --- | --- |
| Auth gate | `AuthService`, `AuthView`, `AuthServerConfiguration`, `AuthServerSetupView`, `EmailVerificationView`, `UsernameOnboardingView`, `SoulMotionLicenseService`; root view shows `LicenseGate` / `AuthView` before `HomeShellView` |
| Login payloads | `SoulMotionLoginPayload`, `SoulMotionGoogleLoginPayload`, `SoulMotionVerifyPayload` (`username`, `password`, `deviceId`) |
| Auth backends | Firebase Auth/Firestore, GoogleSignIn, AppAuth/GTMAppAuth, custom licence server (`SOUL_MOTION_API_BASE_URL=https://delicate-liger-549ba1.netlify.app`), email code API, `SOUL_STUDIO_AUTH_SERVER_URL` |
| Auth strings | "Enter the username and password supplied by the Soul Motion owner", "Copy your device ID…", "Securing your session", "Checking your license and this device" |
| REA exposure | `google.api_key` marker in `GoogleService-Info.plist` (high), universal Mach-O notes, no debug companions |
| Editor features | Project library, timeline, keyframes, 644 effects, 500+ overlays, sounds, 3D studio, auto captions, community, cloud AI |

All auth code, screens, servers and sessions are omitted in this rebuild.

## Notes and limits

- No `.ipa` binary was compiled here (Windows, no Xcode). Build it on a Mac with
  `ios/build_ipa.sh`, or on a cloud Mac with the included GitHub Actions workflow
  `.github/workflows/ios-unsigned.yml`.
- The Swift wrapper and Xcode project were not compiled or run here. The web
  app inside it was tested in Chromium.
- WebM export is video-only. Audio layers are not mixed into the recording.
- Video layers are muted; use an audio layer for sound.
- Community, cloud sync and cloud AI are not part of the rebuild.
- 3D models appear as previews/downloads; the 3D Studio editor is not rebuilt.
- iPhone layout was checked at 390×844 in desktop Chromium, not on a real iPhone.
- Assets and catalogs come from the app bundle plus `67 Motion Assets/LIB3`.
