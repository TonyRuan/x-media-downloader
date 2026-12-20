<div align="center">
  <img src="docs/assets/banner.png" alt="X Media Downloader" width="100%">

# X Media Downloader

**A Chrome extension that saves original images, videos and GIFs from X (Twitter) posts with one click.**

Runs entirely locally · No server · No analytics · No remote code

[![GitHub Release](https://img.shields.io/github/v/release/TonyRuan/x-media-downloader?style=flat-square&label=release&color=1d9bf0)](https://github.com/TonyRuan/x-media-downloader/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/TonyRuan/x-media-downloader/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/TonyRuan/x-media-downloader/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/TonyRuan/x-media-downloader?style=flat-square&color=1d9bf0)](LICENSE)
![Chrome](https://img.shields.io/badge/Chrome-111%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![Manifest](https://img.shields.io/badge/Manifest-V3-000000?style=flat-square)

English | [简体中文](README.zh-CN.md)

</div>

## Overview

X Media Downloader is a Chrome Manifest V3 extension that extracts media metadata from X (Twitter) posts and downloads the files straight from X's CDN to your browser's download folder. Nothing is proxied through or uploaded to a developer server.

**Fastest way to use it:** hover any photo, video or GIF on X and click the small floating download button that appears on the media itself. The extension popup is optional — use it when you want to pick items, choose a quality or paste a link.

- **Images** — JPG / PNG / WebP, requesting the original via `name=orig`
- **Videos** — MP4 variants with selectable quality: Best, up to 4K, 2K, 1080p, 720p, 540p, 480p or 360p
- **GIFs** — X's `animated_gif` media is transcoded locally into a real `.gif` by default; disable it to save the original MP4
- **Quoted posts** — media embedded in quoted posts is detected and downloaded too

## Features

| Feature | Description |
| --- | --- |
| **Hover download button (recommended)** | Hover over an image, video or GIF and a small download icon floats on the media itself; click it to save only that item. Fastest way to grab a single photo or GIF; can be turned off in Settings |
| **In-post download button** | Adds a download icon to the post action bar (reply / repost / like / bookmark) to save every media item in the post, including quoted media |
| **Extension popup (optional)** | Click the toolbar icon to see the current post's media as thumbnails, pick items, choose video quality and download in bulk |
| **Link parsing** | Paste any public X/Twitter post link into the popup to resolve its media without opening the post first |
| **Context menus** | Right-click a post link, a post page or an image inside a post to download |
| **Keyboard shortcut** | `Alt + Shift + D` downloads all media in the current post |
| **Smart file names** | File names include author, post ID, index and quality; quoted media gets its own attribution |
| **Custom folder** | Saves to a configurable subfolder (`X媒体` by default) of Chrome's download directory, or directly to the default directory |
| **Theme support** | Follows the system light / dark theme |
| **Privacy first** | No data collection, no tracking, no remote code; caches live only in browser storage |

## Screenshots

Real captures of the extension running in Chrome on x.com (public posts, dark theme, December 2026). The main workflow is the **in-page floating download button**: hover a photo, video or GIF and click the icon that appears on the media.

<img src="docs/screenshots/hover.png" alt="Annotated screenshot of a real NASA post on X showing where the download buttons are: marked 1, the floating hover button at the bottom-right of the photo with a zoomed-in detail, and marked 2, the in-post download button in the action bar" width="100%">

*Photo post by @NASA. **① Hover button** — floats on the bottom-right corner of the media you point at and saves only that item (enlarged on the left). **② In-post button** — sits in the action bar and saves all media in the post.*

<img src="docs/screenshots/gif.png" alt="Annotated screenshot of a real public GIF reply on X showing where the download buttons are: marked 1, the same floating hover button on the GIF with a zoomed-in detail, and marked 2, the in-post download button in the action bar" width="100%">

*GIF reply by @seyrenna_tech. The same **① floating button** saves the GIF as a real `.gif` file, transcoded locally in your browser.*

**Secondary — the extension popup.** The popup is optional: use it when you want to review every item in a post, choose a video quality or paste a post link. For everyday single-item downloads, the floating button on the page is faster.

| Extension popup (optional) | Settings |
| :---: | :---: |
| <img src="docs/screenshots/popup.png" alt="Extension popup listing seven real photos from a NASA post on X" width="300"> | <img src="docs/screenshots/settings.png" alt="Extension settings panel" width="300"> |

## Installation

> Requires **Chrome 111 or newer**. The extension is written in plain JavaScript and has no build step.

### Option 1: Download a release

1. Download the latest `x-media-downloader-<version>.zip` from [Releases](https://github.com/TonyRuan/x-media-downloader/releases) and unzip it
2. Open `chrome://extensions/` in Chrome
3. Enable **Developer mode**
4. Click **Load unpacked** and select the extracted folder that contains `manifest.json`
5. Pin the extension to the toolbar and **refresh any open X tabs**

### Option 2: Load from source

```bash
git clone https://github.com/TonyRuan/x-media-downloader.git
```

Then load the cloned `x-media-downloader` folder as described in steps 2–5 above.

> After installing or updating, refresh open X pages. Video URLs are not present in the DOM; the extension captures media metadata from the page's GraphQL requests, and scripts injected into already-open tabs are not updated automatically.

## Usage

### Hover download button (recommended)

Hover over an image, video or GIF in a post and a small download icon appears in the bottom-right corner of the media frame. Clicking it downloads only that item; videos use the default quality from Settings. Because the button sits right on the media, this is the fastest way to save a single photo, video or GIF.

You can turn the hover button off in **Settings → 媒体悬浮下载按钮**; the in-post button and popup remain available.

### In-post download button

Open any post containing images, videos or GIFs. A download icon appears after the reply / repost / like / bookmark actions. Clicking it downloads all media in that post (including quoted media) using the default video quality from Settings. Use the popup when you need to pick items or change the quality.

You can hide this button in **Settings → 显示推文下载按钮**.

### Extension popup (optional)

Use the popup when you want to review every item in a post, pick individual media, change video quality or resolve a link. Click the extension icon in the toolbar:

1. On a post detail page, the extension automatically reads the post's media
2. Click thumbnails to select or deselect items (all selected by default)
3. Choose a video quality if needed
4. Click **下载选中媒体** (Download selected media)

On other pages, paste a public post URL into the link field to resolve it. Supported URL forms include `x.com`, `twitter.com`, `mobile.twitter.com` and `pro.x.com` post links.

### Context menus

- Right-click a post link → download media from that post
- Right-click on a post detail page → download all media in the post
- Right-click an image inside a post → download that image as an original

### Settings

Open Settings via the gear icon in the popup:

| Setting | Default | Description |
| --- | --- | --- |
| Download folder | `X媒体` | Subfolder inside Chrome's download directory |
| Save in folder | On | When off, files go directly to Chrome's default download directory |
| Default video quality | Best | Quality used by the in-post button, hover button and context menus |
| Save GIF as GIF | On | Transcode X GIFs to real `.gif` files locally; turn off to save the original MP4 |
| Show in-post download button | On | Whether to show the download icon in post action bars |
| Hover media download button | On | Whether to show the hover download icon on media |

Settings are stored in `chrome.storage.sync`. **Restore defaults** resets every option.

## GIF transcoding

X's GIFs are stored as `animated_gif` media with MP4 variants only. With **Save GIF as GIF** enabled, the extension:

1. fetches the MP4 into the browser
2. decodes and seeks frames with a `<video>` element inside a hidden offscreen document
3. encodes the sampled frames into a real GIF89a file using the bundled [`gifenc`](lib/gifenc-LICENSE.md) encoder
4. saves the result as a `.gif` through the downloads API

Everything happens locally — no server and no uploads. To bound encoding time and output size, the defaults are:

| Limit | Default |
| --- | --- |
| Longest side | 480 px (aspect ratio preserved) |
| Frame rate | 10 fps |
| Maximum duration | 30 seconds (longer clips are truncated with a notice) |
| Maximum frames | 300 |
| Input size cap | 120 MB |
| Output size cap | 60 MB |

**Automatic fallback:** if transcoding fails for any reason (timeout, decode error, size limits, encoding error), the extension saves the original MP4 instead and reports the reason. Turning **Save GIF as GIF** off saves the original MP4 directly.

## How it works

```mermaid
flowchart LR
    subgraph Page["X page (MAIN world)"]
        A["inject.js<br/>wraps fetch / XHR"]
    end
    subgraph Content["Content script (ISOLATED)"]
        B["content.js<br/>post button / hover button / toasts"]
    end
    subgraph SW["Service Worker"]
        C["background.js<br/>cache · quality · filenames · downloads"]
    end
    subgraph Off["Offscreen document"]
        D["offscreen.js<br/>decode MP4 · encode GIF"]
    end
    A -- "window.postMessage<br/>compact media records" --> B
    B -- "chrome.runtime.sendMessage" --> C
    C -- "CONVERT_GIF" --> D
    C -- "chrome.downloads" --> E[("X CDN<br/>pbs.twimg.com<br/>video.twimg.com")]
    F["Public post link"] -- "syndication fallback" --> C
```

1. **Page injection** (`lib/x-parser.js`, `content/inject.js`) runs in the page's MAIN world and observes X GraphQL responses, extracting the compact media records and forwarding them via `window.postMessage`.
2. **Content script** (`content/content.js`) injects the in-post and hover download buttons, forwards captured media to the service worker and shows status toasts.
3. **Service worker** (`background.js`) merges and caches media in session storage, uses X's public syndication endpoint as a fallback for public posts, selects quality, builds safe filenames, schedules GIF transcoding and downloads files via `chrome.downloads`. Only URLs on `pbs.twimg.com` and `video.twimg.com` are allowed.
4. **Popup** (`popup/`) renders the current post and media grid, handles selection, quality, settings and link parsing.

## Project structure

```text
x-media-downloader/
├── manifest.json              # Manifest V3 configuration
├── background.js              # Service worker: cache, fallback, downloads, GIF queue
├── offscreen.html             # Hidden GIF transcoding page
├── offscreen.js               # Handles transcode messages and returns GIF blob URLs
├── content/
│   ├── inject.js              # MAIN-world network interception
│   ├── content.js             # In-post & hover buttons, bridge, toasts
│   └── content.css            # Button and toast styles
├── lib/
│   ├── model.js               # Shared URL / quality / filename / settings helpers
│   ├── x-parser.js            # GraphQL response parser
│   ├── syndication.js         # Public syndication endpoint parser
│   ├── gif-converter.js       # Frame sampling and GIF encoding
│   ├── gifenc.esm.js          # Bundled GIF encoder (MIT)
│   └── gifenc-LICENSE.md      # GIF encoder license
├── popup/                     # Extension popup UI
├── icons/                     # 16 / 32 / 48 / 128 PNG icons
├── scripts/                   # Icon generator and extension checks
├── tests/                     # Node built-in test suites
├── docs/                      # README screenshots and banner
├── .github/workflows/ci.yml   # GitHub Actions CI
├── CHANGELOG.md
├── CONTRIBUTING.md
├── PRIVACY.md
├── LICENSE
├── README.md                  # English documentation (primary)
└── README.zh-CN.md            # 简体中文文档
```

## Development

Requires **Node.js 18+**. There are no npm dependencies.

```bash
npm test       # parser, quality selection, filename, syndication and GIF download tests
npm run check  # validate manifest, icon sizes, referenced files and script syntax
npm run icons  # regenerate icons
```

Please make sure both `npm test` and `npm run check` pass before opening a pull request. The same commands run in CI on every push and pull request.

## Permissions

| Permission | Purpose |
| --- | --- |
| `downloads` | Save media files via `chrome.downloads` using the configured folder and filename |
| `storage` | Store settings in `chrome.storage.sync` and cache post media in `chrome.storage.session` |
| `contextMenus` | Provide right-click download actions |
| `offscreen` | Decode X GIF MP4s and re-encode them as GIFs in a hidden extension document |
| Host permissions | Limited to `x.com` / `twitter.com` pages and X's image, video and public syndication endpoints |

The extension does not read browsing history, send analytics or load remote code.

## Privacy

No personal data is collected or uploaded. Settings live in `chrome.storage.sync`, media metadata is cached in `chrome.storage.session`, and all downloads go directly from the browser to X's CDN. See [PRIVACY.md](PRIVACY.md) for details.

## Limitations

- **Refresh X tabs after installing or updating** — video URLs are not in the DOM and are captured from GraphQL requests.
- **Protected posts** — only captured from a signed-in page; the public fallback does not apply.
- **MP4 variants only** — HLS-only (`.m3u8`) or live streams are not merged, so no downloadable video may be found.
- **GIF transcoding takes a few seconds** and downsizes the output (480 px, 10 fps, 30 s by default).
- **X DOM changes** — the in-post button depends on X's action bar markup; the popup, link parsing and context menus remain available if it disappears.
- **No bulk profile download** — downloading entire profiles, bookmarks or likes is not supported.
- **Desktop hover** — the hover button targets mouse hover; use the in-post button or popup on touch devices.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and make sure the tests pass. When reporting a bug, include your Chrome version, reproduction steps and any on-page messages.

## Changelog

The current version is **v1.2.1**, which restores the in-post and hover download buttons on X's current page markup and merges duplicate media cached across different GraphQL response shapes. See [CHANGELOG.md](CHANGELOG.md) for details.

## License

Licensed under the [MIT License](LICENSE). The bundled `gifenc` encoder is also MIT-licensed; see [lib/gifenc-LICENSE.md](lib/gifenc-LICENSE.md).

This project is not affiliated with or endorsed by X Corp. Please only download content you have the right to save, and respect X's Terms of Service and applicable copyright law.
