# pureIINA

Trim and crop videos with FFmpeg, right inside [IINA](https://iina.io). Inspired by the `purempv` script.

![Crop Mode in IINA: a crop box drawn on the video, with the pureIINA sidebar showing crop values and offset sliders](./img/screenshot_crop.webp "Crop Mode")

_Video in screenshots: [Cosmos Laundromat](https://studio.blender.org/films/cosmos-laundromat/) © Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)._

## Features

- **Trim** to the exact frame, and join several segments into one file
- **Crop** by drawing a box on the video
- **Export** to MP4, MKV, MOV, WebM or GIF
- **Burn in subtitles** from the selected track
- **Convert HDR to SDR** automatically
- **Online videos** work as well as local files
- **Copy the FFmpeg command** to run it yourself

## Requirements

- macOS 10.13 or later
- IINA 1.3.0 or later
- FFmpeg, which the plugin can [download for you](#ffmpeg-configuration)

## Installation

### Install from IINA

1. Open **IINA > Settings > Plugins** and choose to install a plugin from GitHub.
2. Enter `samliburd/pureIINA` and confirm the permissions.

IINA tells you there when a new version is available.

### Install the release package

Or download the latest `.iinaplgz` file from this repository's **Releases** page and open it with IINA.

To build the plugin yourself, see [Development](#development).

## Usage

Open a video, then open the **pureIINA** tab in IINA's sidebar.

### Trim

![Sidebar with start and end times, playback step buttons and the format menu open](./img/screenshot_options.webp "Trim controls and export formats")

1. Go to where the clip should begin and click **Set Start**.
2. Go to where it should finish and click **Set End**.
3. Turn on **Preview Loop** to check it.

To keep more than one part, move to the next part and click **Add Segment**. Click a segment to select it and go to its start, or `⌘`-click to go to its end. **Set Start** and **Set End** change the selected segment.

### Crop

1. Turn on **Crop Mode** and drag on the video to draw a box.
2. Adjust it in the sidebar with the offset sliders, an aspect ratio or exact values.
3. Turn on **Preview Crop** to see the result.

If the sidebar covers the part you need, click **Open standalone window** to move the controls into their own window.

<img src="./img/screenshot_standalone.webp" width="393" alt="Standalone window with the trim, export and crop controls, and an Open sidebar button at the top">

### Export

1. Choose a format, quality and codecs.
2. Click **Run FFmpeg**.

Files are saved next to the original video, or in your home folder for online videos. Click **Set Output Dir** to choose another folder.

The **Copy** codecs are fastest because they don't re-encode, but they can't be used to crop, scale, burn in subtitles or join segments.

To run the export in a terminal instead, click **Show Command** and copy it.

![Sidebar showing the generated FFmpeg command with a Copy button](./img/screenshot_command.webp "FFmpeg command")

## Keyboard Shortcuts

| Action | Shortcut |
| :-- | :-- |
| Open or close sidebar / window | `⌥⌘P` / `⌥⇧⌘P` |
| Set start / end | `⌥⌘S` / `⌥⌘E` |
| Skip to start / end | `⌥⇧⌘S` / `⌥⇧⌘E` |
| Toggle crop mode | `⌥⌘C` |
| Toggle preview loop | `⌥⌘L` |
| Set output folder | `⌥⌘F` |
| Show keybinds | `⌥⌘K` |

**Show Keybinds** lists these over the video. Click anywhere to close the list.

If your IINA key bindings already use one of these shortcuts, IINA keeps your binding.

## Plugin Settings

Select **pureIINA** in **IINA > Settings > Plugins** to set the default codecs, crop mode and output folders.

![pureIINA settings: FFmpeg path, default codecs, crop mode and output directories](./img/settings_plugins.webp "Plugin settings")

## FFmpeg Configuration

The plugin asks you to set up FFmpeg the first time you use it. You can change it later under **FFmpeg Settings** in the sidebar.

![First-run FFmpeg Setup card with Search Mac and Download FFmpeg buttons](./img/screenshot_ffmpeg_setup.webp "FFmpeg setup")

- **Find ffmpeg** looks for a copy already on your Mac, such as one from Homebrew.
- **Download ffmpeg** installs the macOS build from [evermeet.cx](https://evermeet.cx/ffmpeg/), after checking its signature.
- **Check for updates** tells you when Evermeet has a newer version.

Some FFmpeg builds, including Homebrew's, can't burn in subtitles. The Evermeet build can.

## Development

You need Node.js 18 or later and [pnpm](https://pnpm.io). Clone the repository anywhere, build it, then link it to IINA:

```bash
git clone https://github.com/samliburd/pureIINA.git
cd pureIINA
pnpm install
pnpm build
/Applications/IINA.app/Contents/MacOS/iina-plugin link .
```

To use `iina-plugin` without its full path, add it to your `PATH` once:

```bash
sudo ln -s /Applications/IINA.app/Contents/MacOS/iina-plugin /usr/local/bin/iina-plugin
```

Restart IINA and enable **pureIINA** in **Settings > Plugins**. To check your changes:

```bash
pnpm lint
pnpm exec tsc --noEmit
```
