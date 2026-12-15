# my-scripting

Personal [Scripting](https://scriptingapp.github.io/) scripts collection for iOS / iPadOS / macOS.

## 脚本列表

| 脚本 | 说明 | GitHub 目录链接（支持远程自动更新） | `.scripting` 打包链接 |
| --- | --- | --- | --- |
| **我的图标工具** | 搜索 App Store、历史版本无「牛皮癣」图标或本地图片，支持按年份筛选历史图标、圆形裁切/缩放，一键导出 PNG、保存到相册、拷贝、共享或上传到 GitHub | `https://github.com/Phinsin666/my-scripting/tree/main/scripts/我的图标工具` | `https://raw.githubusercontent.com/Phinsin666/my-scripting/main/dist/我的图标工具.scripting` |
| **2048** | 2048 小游戏：每局最多撤回 3 次，本地排行榜 | `https://github.com/Phinsin666/my-scripting/tree/main/scripts/2048` | `https://raw.githubusercontent.com/Phinsin666/my-scripting/main/dist/2048.scripting` |

## 如何导入与订阅自动更新

在 **Scripting** App 中，选择 **「从链接导入」 / 「导入远程脚本」**，粘贴上方任意一条链接即可：

- **方式一（推荐）**：直接粘贴 **GitHub 目录链接**，以后仓库源码更新并推送到 `main` 后，订阅者在 Scripting 中会自动检测并拉取更新（默认每 3600 秒检查一次）。
- **方式二**：粘贴 **`.scripting` 打包链接**，仓库已配置 GitHub Actions，每次推送 `scripts/` 改动都会自动重新打包 `dist/*.scripting`。

## 仓库结构

```text
my-scripting/
├── scripts/        # 所有脚本源码（每个子目录对应一个独立脚本）
├── dist/           # 自动打包生成的 .scripting 文件
└── pack.py         # 本地打包脚本
```
