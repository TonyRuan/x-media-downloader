<div align="center">
  <img src="docs/assets/banner.png" alt="X 媒体下载器" width="100%">

# X 媒体下载器

**在 X（Twitter）网页上一键保存原图、视频和 GIF 的 Chrome 扩展。**

纯本地运行 · 无需服务器 · 无统计上报 · 无远程代码

[![GitHub Release](https://img.shields.io/github/v/release/TonyRuan/x-media-downloader?style=flat-square&label=release&color=1d9bf0)](https://github.com/TonyRuan/x-media-downloader/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/TonyRuan/x-media-downloader/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/TonyRuan/x-media-downloader/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/TonyRuan/x-media-downloader?style=flat-square&color=1d9bf0)](LICENSE)
![Chrome](https://img.shields.io/badge/Chrome-111%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![Manifest](https://img.shields.io/badge/Manifest-V3-000000?style=flat-square)

简体中文 | [English](README.md)

</div>

## 简介

**X 媒体下载器**是一款基于 Chrome Manifest V3 的浏览器扩展，用来从 X（Twitter）推文中提取并下载媒体文件。它直接读取页面自身加载的推文数据，再把文件从 X 的 CDN 保存到你的浏览器下载目录，全程不经过任何开发者服务器。

**最快捷的用法**：把鼠标移到 X 上的图片、视频或 GIF 上，点击媒体右下角浮出的下载按钮即可单项保存。扩展弹窗是可选入口，适合逐项挑选、切换画质或粘贴链接。

- **图片**：JPG / PNG / WebP，优先请求 `name=orig` 原图
- **视频**：带 MP4 变体的视频，可选 4K / 2K / 1080p / 720p / 540p / 480p / 360p
- **GIF**：X 的 `animated_gif` 默认在浏览器本地重新编码为真正的 `.gif`，也可关闭后保存原始 MP4
- **引用推文**：自动识别并一并下载引用推文中的媒体

## 功能特性

| 功能 | 说明 |
| --- | --- |
| **媒体悬浮按钮（推荐）** | 鼠标悬停在图片、视频或 GIF 上时，媒体右下角浮出下载图标，点击即可只保存当前这一项；保存单个媒体最快捷，可在设置中关闭 |
| **推文内下载按钮** | 在回复、转帖、喜欢、收藏等操作栏后增加下载图标，一键保存当前推文的全部媒体（含引用媒体） |
| **扩展弹窗（可选）** | 点击工具栏图标查看当前推文媒体缩略图，逐项勾选、切换视频画质后批量下载 |
| **链接解析** | 在弹窗中粘贴任意公开推文链接即可解析，不必先打开推文页面 |
| **右键菜单** | 支持对推文链接、推文详情页中的媒体、推文图片进行右键下载 |
| **快捷键** | `Alt + Shift + D` 下载当前推文的全部媒体 |
| **画质选择** | 最高画质、最高 4K、最高 2K、最高 1080p、最高 720p、最高 540p、最高 480p、最高 360p |
| **GIF 转真 GIF** | 默认开启；在隐藏的 offscreen 文档中完成转码，失败自动回退保存原始 MP4 |
| **文件命名** | 文件名自动包含作者、推文 ID、序号、画质；引用媒体带独立的引用作者标记 |
| **自定义保存位置** | 默认保存到下载目录下的 `X媒体` 文件夹，可按文件夹保存或直接保存到默认下载目录 |
| **主题适配** | 自动跟随系统浅色 / 深色主题 |
| **隐私友好** | 不收集、不上传任何数据，所有缓存仅保存在浏览器本地 |

## 界面预览

以下均为扩展在真实 Chrome 中运行于 x.com 的截图（深色主题，公开推文，截于 2026 年 12 月）。主打用法是**网页内媒体悬浮下载按钮**：鼠标移到图片、视频或 GIF 上，点击浮在媒体右下角的下载图标即可。

<img src="docs/screenshots/hover.png" alt="带标注的真实 NASA 推文截图，标明下载按钮位置：标注 1 为图片右下角的悬浮下载按钮及左侧放大图，标注 2 为操作栏中的推文内下载按钮" width="100%">

*@NASA 的图片推文。**① 悬浮按钮**：浮在鼠标所指媒体的右下角，只保存当前这一项（左侧为放大细节）。**② 推文内按钮**：位于操作栏，保存整条推文的全部媒体。*

<img src="docs/screenshots/gif.png" alt="带标注的真实公开 GIF 回复截图，标明下载按钮位置：标注 1 为 GIF 上的同一悬浮下载按钮及左侧放大图，标注 2 为操作栏中的推文内下载按钮" width="100%">

*@seyrenna_tech 的公开 GIF 回复。同一个 **① 悬浮按钮** 会把 GIF 保存为真正的 `.gif` 文件，在浏览器本地完成转码。*

**次要入口：扩展弹窗。** 弹窗是可选方式，适合一次查看整条推文的媒体、逐项勾选、切换视频画质或粘贴推文链接；日常下载单个媒体时，直接点页面上的悬浮按钮更快。

| 扩展弹窗（可选） | 设置面板 |
| :---: | :---: |
| <img src="docs/screenshots/popup.png" alt="扩展弹窗展示真实 NASA 推文中的七张图片" width="300"> | <img src="docs/screenshots/settings.png" alt="扩展设置面板" width="300"> |

## 安装

> 需要 **Chrome 111 或更高版本**。扩展使用原生 JavaScript 编写，无需构建步骤。

### 方式一：下载发布包

1. 前往 [Releases](https://github.com/TonyRuan/x-media-downloader/releases) 下载最新的 `x-media-downloader-<版本>.zip` 并解压
2. 打开 Chrome，访问 `chrome://extensions/`
3. 打开右上角的 **开发者模式**
4. 点击 **加载已解压的扩展程序**，选择解压后包含 `manifest.json` 的文件夹
5. 建议将扩展固定到工具栏，然后**刷新已打开的 X 页面**

### 方式二：从源码加载

```bash
git clone https://github.com/TonyRuan/x-media-downloader.git
```

然后按上面的第 2–5 步加载 `x-media-downloader` 文件夹。

> 安装或更新扩展后，请刷新已经打开的 X 页面。视频地址不直接在 DOM 中，扩展需要在页面发起 GraphQL 请求时捕获媒体信息，旧页面中的注入脚本不会自动更新。

## 使用指南

### 媒体悬浮下载按钮（推荐）

鼠标移到推文中的图片、视频或 GIF 上时，媒体框右下角会浮出一个小下载图标。点击它只下载当前悬停的这一项，不会下载同一条推文里的其他媒体；视频使用设置中的默认画质。按钮就在媒体本身上，因此这是保存单张图片、单条视频或单个 GIF 最快的方式。

可以在 **设置 → 媒体悬浮下载按钮** 中关闭。关闭后，推文内按钮和扩展弹窗仍然可用。

### 推文内下载按钮

打开任意包含图片、视频或 GIF 的推文，在操作栏（回复、转帖、喜欢、收藏等）后面会多出一个下载图标。点击它会下载这条推文中的全部媒体（含引用推文媒体），视频使用设置中的默认画质。需要单独选择媒体或画质时，请使用扩展弹窗。

可以在 **设置 → 显示推文下载按钮** 中关闭这个按钮。

### 扩展弹窗（可选）

需要一次查看整条推文的媒体、逐项勾选、切换视频画质或解析链接时，使用扩展弹窗。点击工具栏中的扩展图标：

1. 如果当前位于推文详情页，扩展会自动读取这条推文的媒体
2. 点击缩略图选择或取消选择媒体，默认全选
3. 视频可选择画质
4. 点击 **下载选中媒体**

如果当前页面不是推文详情页，可以直接在 **从链接提取** 中粘贴公开推文链接。

支持解析以下格式的链接：

```text
https://x.com/<user>/status/<id>
https://twitter.com/<user>/status/<id>
https://mobile.twitter.com/<user>/status/<id>
https://pro.x.com/<user>/status/<id>
```

### 右键菜单

| 操作位置 | 菜单项 | 行为 |
| --- | --- | --- |
| 任意推文链接 | 下载此推文的媒体 | 解析链接并下载该推文的全部媒体 |
| 推文详情页 | 下载此推文的全部媒体 | 下载当前推文的全部媒体 |
| 推文中的图片 | 下载此图片（原图） | 只下载右键的这张图片 |

### 快捷键

| 平台 | 快捷键 | 行为 |
| --- | --- | --- |
| Windows / Linux / macOS | `Alt + Shift + D` | 下载当前推文的全部媒体 |

快捷键可在 `chrome://extensions/shortcuts` 中修改。

### 设置

点击弹窗右上角的齿轮进入设置：

| 设置项 | 默认值 | 说明 |
| --- | --- | --- |
| 下载文件夹 | `X媒体` | 保存到 Chrome 下载目录下的子文件夹 |
| 按文件夹保存 | 开启 | 关闭后文件直接保存到 Chrome 默认下载目录 |
| 默认视频画质 | 最高画质 | 推文内按钮、悬浮按钮和右键下载使用的画质 |
| GIF 保存为 GIF | 开启 | 将 X 的 GIF 转为真正的 `.gif`；关闭后保存原始 MP4 |
| 显示推文下载按钮 | 开启 | 是否在推文操作栏显示下载图标 |
| 媒体悬浮下载按钮 | 开启 | 是否显示悬停媒体时的小下载图标 |

设置保存在 `chrome.storage.sync` 中，可随 Chrome 账号同步。点击 **恢复默认** 可以重置全部设置。

## GIF 转码说明

X 的 GIF 在数据中实际是 `animated_gif`，只提供 MP4 变体。当 **GIF 保存为 GIF** 开启时，扩展会：

1. 把这段 MP4 下载到浏览器本地
2. 在隐藏的 offscreen 文档中用 `<video>` 解码并按帧 seek
3. 把抽出的画面交给内置的 [`gifenc`](lib/gifenc-LICENSE.md) 编码为真正的 GIF89a 文件
4. 通过下载接口保存为 `.gif`

整个过程完全在本地完成，不经过任何服务器，也不会上传视频。为了控制转换时间和文件体积，默认限制如下：

| 项目 | 默认值 | 说明 |
| --- | --- | --- |
| 最长边 | 480px | 等比缩放，保持画面比例 |
| 帧率 | 10 fps | 按固定间隔采样帧 |
| 最长时长 | 30 秒 | 超出时只保留前 30 秒并给出提示 |
| 最大帧数 | 300 | 防止编码时间过长 |
| 输入上限 | 120 MB | 超过则放弃转码 |
| 输出上限 | 60 MB | 超过则放弃转码 |

**失败自动回退**：如果转码超时、视频无法解码、文件超过上限或编码失败，扩展会自动改为保存 X 的原始 MP4，并在弹窗或页面中提示原因。关闭 **GIF 保存为 GIF** 后，所有 GIF 都会直接保存为原始 MP4，不再触发转码。

## 工作原理

```mermaid
flowchart LR
    subgraph Page["X 页面（MAIN world）"]
        A["inject.js<br/>包装 fetch / XHR"]
    end
    subgraph Content["内容脚本（ISOLATED）"]
        B["content.js<br/>推文按钮 / 悬浮按钮 / 提示"]
    end
    subgraph SW["Service Worker"]
        C["background.js<br/>缓存 · 画质选择 · 命名 · 下载"]
    end
    subgraph Off["Offscreen 文档"]
        D["offscreen.js<br/>解码 MP4 · 编码 GIF"]
    end
    A -- "window.postMessage<br/>紧凑媒体记录" --> B
    B -- "chrome.runtime.sendMessage" --> C
    C -- "CONVERT_GIF" --> D
    C -- "chrome.downloads" --> E[("X CDN<br/>pbs.twimg.com<br/>video.twimg.com")]
    F["公开推文链接"] -- "syndication 兜底" --> C
```

扩展由四部分组成：

1. **页面注入脚本** —— `lib/x-parser.js` + `content/inject.js`
   - 在 X 页面的 MAIN world 中、页面脚本之前运行
   - 包装 `fetch` 与 `XMLHttpRequest`，只被动观察 X 的 GraphQL 响应
   - 从响应中提取推文作者、文字、图片、视频 MP4 变体和引用媒体
   - 只把紧凑的媒体记录通过 `window.postMessage` 交给扩展，不复制整个页面响应

2. **内容脚本** —— `content/content.js`
   - 在推文操作栏注入下载按钮，并处理媒体悬停按钮
   - 把页面捕获的媒体记录转发给 Service Worker
   - 在页面上显示下载与转码状态提示

3. **Service Worker** —— `background.js`
   - 接收内容脚本上报的媒体，合并并缓存到会话存储
   - 在当前页面没有捕获到时，用 X 的公开 syndication 接口作为公开推文的兜底
   - 选择视频画质、生成安全文件名、调用 `chrome.downloads` 下载
   - 调度 GIF 转码队列；转码失败时回退为原始 MP4
   - 只允许下载 `pbs.twimg.com` / `video.twimg.com` 上的媒体，避免任意 URL 下载

4. **扩展弹窗** —— `popup/`
   - 展示当前推文信息和媒体网格
   - 选择媒体、切换画质并触发下载
   - 提供设置、错误状态和链接解析

### 公开链接兜底

对于公开推文，如果当前页面还没有捕获到数据，扩展会请求：

```text
https://cdn.syndication.twimg.com/tweet-result?id=...&token=...&lang=en
```

该接口只用于读取公开推文的媒体信息，不会上传任何用户数据。受保护推文、已删除推文或需要登录的内容不会通过这个兜底接口获取。

## 项目结构

```text
x-media-downloader/
├── manifest.json              # Manifest V3 配置
├── background.js              # Service Worker：缓存、解析兜底、下载、GIF 队列
├── offscreen.html             # 隐藏的 GIF 转码页面
├── offscreen.js               # 接收转码消息并返回 GIF Blob URL
├── content/
│   ├── inject.js              # MAIN world 网络拦截
│   ├── content.js             # 推文按钮、悬浮按钮、缓存桥接、提示
│   └── content.css            # 按钮和页内提示样式
├── lib/
│   ├── model.js               # 共享 URL / 画质 / 文件名 / 设置工具
│   ├── x-parser.js            # GraphQL 响应解析
│   ├── syndication.js         # 公开 syndication 接口解析
│   ├── gif-converter.js       # 视频帧采样与 GIF 编码
│   ├── gifenc.esm.js          # 内置 GIF 编码器（MIT）
│   └── gifenc-LICENSE.md      # GIF 编码器许可证
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── icons/                     # 16 / 32 / 48 / 128 PNG 图标
├── scripts/
│   ├── make-icons.js          # 零依赖图标生成脚本
│   └── check-extension.js     # 检查 manifest、资源与脚本语法
├── tests/                     # Node 内置测试
├── docs/                      # README 截图与横幅
├── .github/workflows/ci.yml   # GitHub Actions 持续集成
├── CHANGELOG.md
├── CONTRIBUTING.md
├── PRIVACY.md
├── LICENSE
├── README.md                  # 英文文档（默认）
└── README.zh-CN.md            # 简体中文文档
```

## 开发与测试

只需要 **Node.js 18+**，项目没有任何 npm 运行时或开发依赖。

```bash
npm test       # 解析器、画质选择、文件名、syndication、GIF 下载调度测试
npm run check  # 检查 manifest、图标尺寸、引用文件与脚本语法
npm run icons  # 重新生成图标
```

也可以单独检查脚本语法：

```bash
for f in background.js content/*.js lib/model.js lib/x-parser.js lib/syndication.js popup/popup.js; do
  node --check "$f"
done
```

提交前请确保 `npm test` 和 `npm run check` 均通过；CI 会在每次推送和 Pull Request 时执行同样的检查。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `downloads` | 通过 `chrome.downloads` 保存媒体文件，并遵守设置的文件夹与文件名 |
| `storage` | 保存设置（`chrome.storage.sync`）；在会话存储中缓存当前推文的媒体信息（`chrome.storage.session`） |
| `contextMenus` | 提供右键下载菜单 |
| `offscreen` | 在隐藏的扩展页面中解码 X 的 GIF MP4 并重新编码为 GIF |
| 站点权限 | 仅限 `x.com`、`twitter.com` 页面，以及 X 的图片、视频和公开解析接口 |

扩展不读取浏览历史，不发送统计数据，也不加载任何远程代码。

## 隐私

本扩展**不收集、不上传任何个人数据**。设置保存在 `chrome.storage.sync`，推文媒体信息缓存于当前浏览器会话的 `chrome.storage.session`，所有下载请求均由浏览器直接发往 X 的 CDN。完整说明见 [PRIVACY.md](PRIVACY.md)。

## 已知限制

- **安装或更新后必须刷新 X 页面**：视频地址不在 DOM 中，依赖页面发出的 GraphQL 请求。
- **受保护推文**：只能从已登录的当前页面捕获；公开链接兜底不可用。
- **仅支持带 MP4 变体的视频**：如果 X 只提供 HLS（`.m3u8`）或直播流，扩展暂不合并 HLS，可能提示没有可下载视频。
- **GIF 转码需要数秒**：长 GIF 或低性能设备可能需要等待；转换失败会自动回退保存 MP4。
- **GIF 转码会压缩尺寸**：默认最长边 480px、10fps、最多前 30 秒，以控制文件体积与等待时间。
- **X 页面结构变化**：推文内按钮依赖 X 的操作栏 DOM；如果按钮消失，仍可使用扩展弹窗、链接解析和右键菜单。
- **不支持批量下载主页**：不提供下载用户主页、书签或喜欢列表全部媒体的功能。
- **悬浮按钮依赖鼠标悬停**：触屏设备请使用推文内按钮或扩展弹窗。
- **下载速度**：受 X CDN 和本地网络条件影响。

## 常见问题

<details>
<summary><b>安装后推文里没有出现下载按钮？</b></summary>

请先刷新已经打开的 X 页面。若仍不显示，请确认扩展已在 `chrome://extensions/` 中启用，并在设置中检查 **显示推文下载按钮** 是否开启。
</details>

<details>
<summary><b>弹窗提示没有可下载的媒体？</b></summary>

- 确认当前页面是**推文详情页**，或直接在弹窗中粘贴推文链接
- 受保护推文需要当前浏览器已登录 X
- 如果视频只有 HLS 变体，目前无法直接下载
</details>

<details>
<summary><b>为什么下载的 GIF 是 MP4？</b></summary>

请检查设置中的 **GIF 保存为 GIF** 是否开启。如果已开启但仍得到 MP4，说明转码失败并已自动回退，页面或弹窗会显示具体原因（例如视频过大、解码超时）。
</details>

<details>
<summary><b>GIF 为什么比原视频模糊或变短？</b></summary>

为了控制转码时间与文件体积，GIF 默认最长边 480px、10fps、最多保留前 30 秒，因此画面细节和时长会少于原始 MP4。这是本地 GIF 转码的预期行为。
</details>

<details>
<summary><b>扩展会把数据上传到哪里吗？</b></summary>

不会。扩展没有开发者后端，也没有统计或分析代码；媒体直接从 X 的 CDN 下载，GIF 转码也在浏览器本地完成。
</details>

<details>
<summary><b>可以在 Edge、Brave 等 Chromium 浏览器中使用吗？</b></summary>

只要浏览器支持 Manifest V3 和 `chrome.offscreen`（对应 Chromium 111+），通常可以加载使用。项目主要针对 Chrome 测试与验证。
</details>

## 参与贡献

欢迎提交 Issue 和 Pull Request！在提交之前，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并确保测试通过。报告问题时请附上 Chrome 版本、复现步骤以及相关页面提示。

## 版本记录

当前版本为 **v1.2.1**，主要变化：

- 适配当前 X 页面结构，修复真实 X 页面上推文内下载按钮与媒体悬浮按钮不显示或悬停无效的问题
- 修复同一媒体在不同 GraphQL 响应结构中重复缓存的问题
- README 改为英文为主（`README.md`），中文文档移至 `README.zh-CN.md`
- 预览截图替换为真实 Chrome 中运行于 x.com 的页面截图

完整记录见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。内置的 GIF 编码器 `gifenc` 同样采用 MIT 许可证，详见 [lib/gifenc-LICENSE.md](lib/gifenc-LICENSE.md)。

## 免责声明

请只下载你有权保存和使用的内容，并遵守 X 的服务条款和当地版权法规。本项目仅提供浏览器端的媒体提取工具，不托管、不转发任何媒体内容。
