# 参与贡献 / Contributing

感谢你愿意改进 **X 媒体下载器**！无论是报告问题、改进文档，还是提交代码，都欢迎。

## 行为准则

请保持友善、尊重和建设性。讨论聚焦于技术问题本身，不针对个人。

## 报告问题

提交 Issue 时，请尽量包含：

1. **Chrome 版本**（以及操作系统）和扩展版本（见 `chrome://extensions/`）
2. **复现步骤**：从打开页面到出现问题，步骤越具体越好
3. **预期行为与实际行为**
4. **错误提示**：弹窗或页面上显示的文字，以及 `chrome://extensions/` 中该扩展的 Service Worker 控制台报错（如有）
5. **示例推文**（仅限公开内容；请勿附带隐私内容）

提交前请先搜索是否已有相同 Issue。

## 开发环境

- Node.js 18+（项目没有任何 npm 依赖）
- Chrome 111+

```bash
git clone https://github.com/TonyRuan/x-media-downloader.git
cd x-media-downloader
npm test
npm run check
```

在 Chrome 中打开 `chrome://extensions/`，启用 **开发者模式**，点击 **加载已解压的扩展程序**，选择仓库目录即可调试。修改代码后：

- 修改 `background.js`、`manifest.json` 等文件：在扩展卡片上点击刷新按钮
- 修改内容脚本或注入脚本：重新加载扩展后刷新 X 页面
- 修改弹窗：关闭并重新打开弹窗即可

## 提交 Pull Request

1. 从 `main` 创建功能分支，例如 `fix/hover-button` 或 `feat/new-option`
2. 保持代码风格与现有文件一致：原生 JavaScript、无构建步骤、无第三方运行时依赖
3. 修复解析逻辑或下载调度时，请在 `tests/` 中补充或更新测试
4. 新增设置项时，请同步更新 `lib/model.js`、弹窗设置界面和 README / 隐私说明（如涉及数据行为）
5. 确保以下命令全部通过：

   ```bash
   npm test
   npm run check
   ```

6. 在 PR 描述中说明改动内容、原因以及测试方式

## 涉及权限或数据行为的变化

如果改动涉及 `manifest.json` 权限、网络请求、远程代码或数据存储，请在 PR 中明确说明原因，并同步更新 `PRIVACY.md` 与中英文 README 的权限/隐私说明。

## 许可

提交贡献即表示你同意将贡献内容按项目的 [MIT License](LICENSE) 授权。
