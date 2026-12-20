# 更新日志 / Changelog

本项目版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.2.1] - 2026-12-20

### 修复 / Fixed

- **适配当前 X 页面结构 / Current X page markup**：推文内下载按钮与媒体悬浮按钮重新适配不带 `data-testid` 的 `article`、操作栏（`data-engagement-action`）以及覆盖在图片、视频上的透明链接与播放按钮，修复真实 X 页面上按钮不显示或悬停无效的问题
- **媒体去重 / Media dedupe**：同一媒体的 `id_str` 与 URL 兜底键不再产生重复条目；`media_entities2` 与旧版 `entities` 同时出现时正确合并尺寸、画质、作者与替代文本
- **媒体标识 / Media ids**：解析器不再把 URL 当作媒体 `id`，避免 DOM 图片与媒体条目的匹配异常

### 文档 / Docs

- README 改为英文为主（`README.md`），中文版移至 `README.zh-CN.md`；English README is now the default, and the Chinese README moved to `README.zh-CN.md`
- 预览截图替换为真实 Chrome 中运行于 x.com 的页面截图，并新增 GIF 推文示例；all README screenshots are now real captures from x.com

### 测试 / Tests

- 新增“同一图片在不同 GraphQL 结构中只保留一条并合并字段”的解析器测试
- 新增“后台缓存按媒体身份合并不同键形态”的测试

## [1.2.0] - 2026-12-03

### 新增

- **GIF 本地转码为真正的 `.gif`**：X 的 `animated_gif` 媒体默认在浏览器隐藏的 offscreen 文档中解码、抽帧并重新编码为 GIF89a 文件，全程不经过服务器
- 设置中新增 **GIF 保存为 GIF** 开关（默认开启）；关闭后直接保存 X 原始 MP4
- GIF 转码失败时自动回退保存原始 MP4，并在弹窗和页面中提示原因
- 内置 MIT 许可的 `gifenc` 编码器（`lib/gifenc.esm.js`）
- 新增 `offscreen` 权限及 `offscreen.html` / `offscreen.js`
- 文档、隐私说明、商店素材与截图更新 GIF 相关说明

### 变更

- GIF 转码默认限制：最长边 480px、10fps、最多前 30 秒、最多 300 帧、输入上限 120 MB、输出上限 60 MB
- 公开推文 syndication 兜底逻辑保持不变

### 测试

- 新增“background converts animated GIF media to a real GIF”测试
- 新增“background falls back to MP4 when GIF conversion fails”测试
- 补充设置项 `gifAsGif` 的归一化测试

## 1.1.0 - 2026-12-03

### 新增

- 媒体悬浮下载按钮：鼠标悬停在推文图片、视频或 GIF 上时，在媒体框右下角显示下载图标，仅下载当前这一项
- 设置项 **媒体悬浮下载按钮**（默认开启）
- Chrome 应用商店上架素材与隐私政策页面（独立目录维护）

### 变更

- 移除 `activeTab` 权限以降低审核风险
- 完善 README 与权限说明

## 1.0.0 - 2026-12-03

### 新增

- 首个可用版本：Chrome Manifest V3 扩展
- 推文操作栏下载按钮：一键下载当前推文全部媒体（含引用推文媒体）
- 扩展弹窗：媒体网格选择、视频画质选择、批量下载
- 公开推文链接解析与 syndication 接口兜底
- 右键菜单：推文链接、推文详情页、推文图片
- 快捷键 `Alt + Shift + D`
- 图片请求原图（`name=orig`）；视频支持多档 MP4 画质
- 自定义下载文件夹、按文件夹保存、默认画质、按钮显示等设置
- 浅色 / 深色主题适配
- Node 内置测试与扩展静态检查脚本
- MIT 许可证与隐私说明

[1.2.1]: https://github.com/TonyRuan/x-media-downloader/releases/tag/v1.2.1
[1.2.0]: https://github.com/TonyRuan/x-media-downloader/releases/tag/v1.2.0
