# 隐私政策

X 媒体下载器在浏览器本地处理数据，不向开发者服务器上传用户数据，也不包含广告、分析或追踪代码。

- 扩展会读取当前 X/Twitter 推文页面中的推文文字、作者、媒体地址和媒体元数据，用于展示下载按钮、生成媒体列表和执行用户主动发起的下载。这些内容不会发送到开发者服务器。
- 当前推文 URL 只用于识别当前帖子，不保存浏览历史。
- 设置保存在浏览器提供的 `chrome.storage.sync` 中。
- 捕获到的推文媒体信息仅保存在当前浏览器会话的 `chrome.storage.session` 中，用于弹窗展示和下载。
- 下载请求由浏览器直接发往 X 的媒体 CDN（`pbs.twimg.com`、`video.twimg.com`）。
- 公开推文兜底解析会向 X 的 `cdn.syndication.twimg.com` 请求公开推文数据。
- 将 X 的 GIF MP4 转换为 GIF 时，视频只在浏览器的隐藏扩展页面中本地解码和重新编码，不会上传到任何服务器。
- 扩展不会读取密码、登录 Cookie、剪贴板、表单内容或无关网站的数据。
- 扩展不会出售、出租或向第三方转让用户数据。

本扩展对用户数据的处理遵守 Chrome Web Store User Data Policy 的 Limited Use 要求。The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

本扩展不是 X Corp. 的官方产品，与 X Corp. 没有隶属、授权或背书关系。

最后更新：2026-12-03
