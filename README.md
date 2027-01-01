# pureIINA

> **Precision Video Trimming, Interactive Visual Cropping, and FFmpeg Automation Plugin for IINA (macOS)**

`pureIINA` is a media processing plugin designed specifically for the macOS open-source media player [IINA](https://iina.io) (inspired by the `purempv` script). It bridges interactive playback inspection with the power of FFmpeg, allowing you to visually cut, crop, tone-map, and export video clips directly from the player interface without opening a heavy non-linear video editor.

![Crop Mode in IINA: a crop box drawn on the video, with the pureIINA sidebar showing crop values and offset sliders](./img/screenshot_crop.webp "Crop Mode")

_Video in screenshots: [Cosmos Laundromat](https://studio.blender.org/films/cosmos-laundromat/) © Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)._

---

## High-Level Summary

`pureIINA` follows a **non-destructive, visual-first authoring philosophy**:

1. **Scrub & Mark**: Use IINA's playback controls to find exact scenes and set millisecond-accurate start and end points.
2. **Visual Framing**: Turn on Crop Mode (from the sidebar or `Plugins > pureIINA > Toggle Crop Mode`) to draw a crop box directly on the video canvas by clicking and dragging, or adjust framing with presets, aspect ratios, and offset sliders.
3. **Smart Tone-Mapping**: Automatically detect High Dynamic Range (HDR10/PQ or HLG) content and apply filmic Hable tonemapping to standard BT.709 SDR during export.
4. **Export Your Way**: Execute transcodes directly inside IINA with a real-time progress bar, or generate copy-pasteable, shell-escaped `ffmpeg` CLI commands for your terminal workflows.

---

## Key Features

- ✂️ **Sub-Millisecond Trimming**: Capture precise cut boundaries (`HH:MM:SS.mmm`) from the current playback position, step frame-by-frame (`-5s`, `-1s`, `-1f`, `+1f`, `+1s`, `+5s`), and verify cuts with **Preview Loop**.
- 📐 **Interactive Overlay HUD**: Real-time visual bounding box overlaid directly on the video canvas, automatically scaled to window geometry and constrained to even dimensions for YUV420p encoding compliance.
- 🎞️ **Multi-Format & Preset Exports**:
  - **Containers**: `MP4`, `MKV`, `MOV`, `WebM` (2-pass VP9 + Opus with target file size), and `GIF` (Lanczos scaling, FPS/speed controls, and `palettegen`/`paletteuse`).
  - **Quality & Scale**: `High`, `Balanced`, and `Compact` quality presets paired with `Original`, `1080p`, `720p`, `480p`, or `50%` scaling.
  - **Codecs**: Software (`x264`, `x265`) and Apple Silicon hardware (`h264_videotoolbox`, `hevc_videotoolbox`) or stream `Copy`, plus `AAC`, `Copy`, `ALAC`, `Opus`, `MP3`, or `None` audio.
- 🌐 **Online Media Stream Support**: Automatically resolves underlying playback stream URLs (e.g., `yt-dlp` / `stream-open-filename`) and merges split external DASH audio tracks (`-map 0:v:0 -map 1:a:0`), with an optional TLS verification toggle.
- 🌈 **Automated HDR-to-SDR Tonemapping**: Seamlessly converts wide-gamut HDR10/PQ and HLG streams to crisp BT.709 SDR using `zscale`, Hable curve tonemapping, and HDR side-data stripping (`sidedata=mode=delete`).
- ⚡ **Dual Execution Modes**:
  - **In-App Transcode**: Headless background execution with live percentage progress tracking (including 2-pass WebM `Pass 1/2` & `Pass 2/2` reporting) and a **Reveal in Finder** button on completion.
  - **CLI Command Generation**: Toggleable **Show Command / Hide Command** drawer with shell-escaped `ffmpeg` commands (including separate **PASS 1** / **PASS 2** cards for WebM) and one-click copy.
- 🔍 **PGP-Verified FFmpeg Setup**: Fast direct-disk and shell `PATH` discovery for Homebrew, MacPorts, and local binaries, plus one-click downloading of static macOS builds from `evermeet.cx` with OpenPGP signature verification.

---

## Prerequisites

- **macOS**: 10.13 (High Sierra) or later.
- **IINA Media Player**: [v1.3.0](https://iina.io) or later with plugin support enabled.
- **Node.js & pnpm**: Node.js $\ge 18$ and `pnpm` (e.g., via `corepack enable` or `npm install -g pnpm`) to build the plugin assets.
- **FFmpeg**: System binary (e.g., via Homebrew: `brew install ffmpeg`) or downloaded automatically via the plugin.

---

## Installation & Setup

### Install the Release Package

Download the latest `pureIINA-<version>.iinaplgz` from this repository's **Releases** page and open it with IINA. You don't need Node.js or pnpm. Follow the steps below only if you want to build the plugin from source.

### 1. Clone into IINA's Plugin Directory

Clone the repository directly into IINA's local plugins directory:

```bash
mkdir -p "$HOME/Library/Application Support/com.colliderli.iina/plugins"
cd "$HOME/Library/Application Support/com.colliderli.iina/plugins"
git clone https://github.com/samliburd/pureIINA.git
cd pureIINA
```

### 2. Install Dependencies

Install required dependencies using `pnpm`:

```bash
pnpm install
```

_(Note: [`pnpm-workspace.yaml`](./pnpm-workspace.yaml) configures `nodeLinker: hoisted` for Parcel v2 compatibility and `allowBuilds` for native dependencies)._

### 3. Build the Plugin

Compile the background controller and React webview targets:

```bash
pnpm build
```

This compiles:

- `dist/index.js` (background lifecycle & event script)
- `dist/ui/sidebar/` (sidebar control panel)
- `dist/ui/overlay/` (transparent video canvas HUD)

### 4. Enable in IINA

1. Launch **IINA**.
2. Open **Preferences** (`Cmd + ,`) and navigate to the **Plugins** tab.
3. Ensure **pureIINA** is checked and enabled.
4. Open any video file and toggle the sidebar (`Cmd + Shift + S` or click the sidebar icon) to access the **pureIINA** tab.

---

## How-To Guide & Core Workflows

### Workflow 1: Precision Video Trimming

![Sidebar with start and end times, playback step buttons and the format menu open](./img/screenshot_options.webp "Trim controls and export formats")

1. Play, pause, or step `-5s` / `-1s` / `-1f` and `+1f` / `+1s` / `+5s` to find the desired beginning of your clip.
2. Click **Set Start** in the sidebar. The start timestamp updates to the current playback time (`HH:MM:SS.mmm`).
3. Scrub or step to the end of the scene and click **Set End**.
4. Click **Preview Loop: OFF** to toggle **Preview Loop: ON** and continuously loop playback between your chosen start and end timestamps. Use **Skip to Start** and **Skip to End** below it to jump to either point.
5. Enter your desired output filename in the **Output Filename** field (e.g., `clip.mp4`). If you omit the extension, the selected format extension is automatically appended.
6. Choose your **Format** (`MP4`, `MKV`, `MOV`, `WebM`, or `GIF`), **Quality** (`High`, `Balanced`, or `Compact`), **Video Codec** (`x264`, `x265`, `h264_videotoolbox`, `hevc_videotoolbox`, or `Copy`), **Audio Codec** (`AAC`, `Copy`, `ALAC`, `Opus`, `MP3`, or `None`), and **Resolution / Scale** (`Original`, `1080p`, `720p`, `480p`, or `50%`).
   - Selecting **GIF** reveals **Framerate (FPS)**, **Speed**, and **Max Dimension** controls and uses two-step palette generation (`palettegen`/`paletteuse`) with Lanczos scaling.
   - Selecting **WebM** configures a 2-pass `libvpx-vp9` + `libopus` (`64k`) export with a configurable **Target Size** (`KB` / `MB`).

#### Keeping Several Segments

1. Set the start and end of the first part, then move to where the next part starts and click **Add Segment**.
2. Adjust it with **Set Start** and **Set End**. They always change the selected segment.
3. Click a segment in the list to select it and go to its start. `⌘`-click or `⇧`-click goes to its end. Click **×** to remove it.

**Preview Loop** plays every segment in turn, and the export joins them into one file in video order. Segments that overlap play once. Joining re-encodes, so the **Copy** codecs aren't available with more than one segment.

### Workflow 2: Visual Framing with Live Crop Mode

1. Click **Crop Mode: OFF** in the sidebar (or choose **Plugins > pureIINA > Toggle Crop Mode** from IINA's menu bar) to toggle it **ON**.
2. Click and drag directly over the video canvas to draw a highlighted crop box, or adjust it using the sidebar controls:
   - **X / Y Offset Sliders**: Move the crop box horizontally or vertically across the video frame.
   - **Direct Input**: Type custom dimensions in the `W:H:X:Y` field (e.g., `1280:720:100:50`).
   - **Square / Orig Ratio / Reset**: Snap the box to a `1:1` square (using the largest dimension) or the video's original aspect ratio while keeping the top-left corner fixed, or reset the crop.
   - **Aspect Ratio Dropdown**: Apply common aspect ratios matching IINA's `Video > Crop` menu (`4:3`, `5:4`, `16:9`, `16:10`, `1:1`, `3:2`, `2.21:1`, `2.35:1`, `2.39:1`).
   - **Preview Crop**: Toggle black masking bars around the crop box to preview the final framing.
3. All crop values are automatically validated against the source resolution and rounded to even integers to prevent chroma subsampling errors during encoding.

### Using the Standalone Window

The sidebar covers part of the video, which can make cropping harder. Click **Open standalone window** at the top of the sidebar (or choose **Plugins > pureIINA > Toggle pureIINA Window**) to move the same controls into their own window beside the player. Click **Open sidebar** to move them back. Your settings carry over, and the window closes with the player.

<img src="./img/screenshot_standalone.webp" width="393" alt="Standalone window with the trim, export and crop controls, and an Open sidebar button at the top">

### Keyboard Shortcuts

| Action | Shortcut |
| :-- | :-- |
| Open or close sidebar / window | `⌥⌘P` / `⌥⇧⌘P` |
| Set start / end | `⌥⌘S` / `⌥⌘E` |
| Skip to start / end | `⌥⇧⌘S` / `⌥⇧⌘E` |
| Toggle crop mode | `⌥⌘C` |
| Toggle preview loop | `⌥⌘L` |
| Set output folder | `⌥⌘F` |
| Show keybinds | `⌥⌘K` |

**Show Keybinds** lists these over the video. Click anywhere to close the list. The same actions are in IINA's **Plugins** menu. If your IINA key bindings already use one of these shortcuts, IINA keeps your binding.

### Workflow 3: Exporting Your Video

You have two choices for encoding:

#### Option A: Direct In-App Export

1. Click **Set Output Dir** to select a target export folder on your Mac (defaults to the source video's folder, or your home folder for online streams; both defaults can be changed in the plugin's preferences).
2. Click **Run FFmpeg**.
3. A live progress bar and percentage indicator track encoding progress in real time (showing `Pass 1/2` and `Pass 2/2` for 2-pass WebM).
4. When finished, a confirmation notification displays the saved file path along with a **Reveal in Finder** button.

#### Option B: Clipboard / Terminal Command

![Sidebar showing the generated FFmpeg command with a Copy button](./img/screenshot_command.webp "FFmpeg command")

1. Click **Show Command** (toggles to **Hide Command** while open).
2. A drawer reveals the complete, production-ready FFmpeg command with all trimming, cropping, colorimetry, and encoding flags applied (or separate **PASS 1** and **PASS 2** cards for 2-pass WebM):

```bash
ffmpeg -ss 00:01:24.500 -to 00:01:48.200 \
-i /Volumes/Media/Sample.mkv \
-vf "crop=1280:720:320:180" \
-c:v libx264 -crf 17 -preset fast -c:a aac -ac 2 \
-map_metadata -1 -map_chapters -1 -movflags +faststart \
/Volumes/Media/clip.mp4 && echo /Volumes/Media/clip.mp4
```

3. Click **Copy** (or copy manually) and run it in any terminal window.

---

## Plugin Settings

Open IINA's **Settings > Plugins** and select **pureIINA** to set the FFmpeg path, default codecs, crop mode, and default output folders. Local files and online streams have separate output folders.

![pureIINA settings: FFmpeg path, default codecs, crop mode and output directories](./img/settings_plugins.webp "Plugin settings")

---

## FFmpeg Configuration & Provisioning

`pureIINA` requires an accessible `ffmpeg` executable.

![First-run FFmpeg Setup card with Search Mac and Download FFmpeg buttons](./img/screenshot_ffmpeg_setup.webp "FFmpeg setup")

1. Open the collapsible **FFmpeg Settings** section in the sidebar.
2. If FFmpeg is already installed on your Mac, click **Find ffmpeg**. The plugin checks common direct locations (`/opt/homebrew/bin/ffmpeg`, `/usr/local/bin/ffmpeg`, `~/.local/bin/ffmpeg`, `~/bin/ffmpeg`, `/opt/local/bin/ffmpeg`, `@data/bin/ffmpeg`) and falls back to searching your login shell `PATH`.
3. If no installation is detected, click **Download ffmpeg**. The plugin downloads the official static macOS build and detached `.sig` from `evermeet.cx`, verifies the OpenPGP signature against Evermeet's public key (`0x476C4B611A660874`), extracts it to `@data/bin/ffmpeg`, clears macOS quarantine (`xattr -cr`), sets executable permissions, and persists it automatically.
4. To update it later, click **Check for updates** in FFmpeg Settings. If Evermeet has a newer release, click **Update** to download and verify it the same way. FFmpeg from elsewhere, such as Homebrew, is updated where you got it.

---

## Development

To modify or extend `pureIINA`:

```bash
# Clean and build all distribution assets
pnpm build

# Lint HTML templates and type-check TypeScript
pnpm lint
pnpm exec tsc --noEmit

# Run Parcel development servers for live webview inspection
pnpm serve-sidebar
pnpm serve-overlay
```
