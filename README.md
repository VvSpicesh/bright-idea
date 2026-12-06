# bright-idea

手机优先、可安装的小六壬 PWA，当前版本 `0.2.0`。项目路径：`D:\Github\bright-idea`。

当前功能包括：六宫与九宫小六壬、三数/三字/随机/时间起课、三传与掌诀动画、问题分类驱动的情境化白话解说、六宫事项细断、六宫时间起课日时双宫联断，以及记录保存、复盘和 JSON 备份恢复。规则页展示六宫基础属性、口诀原文与现代解释；内部事项 ID 仅用于程序配置，界面显示中文名称。

时间起课的日时双宫只用于六宫：日宫在前、时宫在后，包含 30 组传统异宫组合和 6 组同宫现代推导，不改变三传落宫结果。健康类内容仅作传统文化类象与信息整理，不作诊断、疗效或生死判断。

## 开发

```bash
npm install
npm run dev
```

开发模式通过 Vite 代理连接本机 Ollama。GitHub Pages 公开版未配置 AI 地址时显示「当前未连接 AI 服务」，仍可复制提示词。

## Windows 手机自用 AI 版

电脑先登录 Tailscale，保持开机，并启动本机 Ollama。首次使用该模型时运行 `ollama pull qwen3.5:4b`。在项目目录打开 PowerShell：

```powershell
npm.cmd ci
npm.cmd run build:private
npm.cmd run start:private
```

保持此窗口运行。另开 PowerShell 执行以下命令。首次运行若出现提示，按 Tailscale 提示开启 tailnet HTTPS：

```powershell
tailscale serve --bg http://127.0.0.1:4175
tailscale serve status
```

手机连同一个 tailnet 后打开 `tailscale serve status` 显示的 HTTPS 根地址，例如 `https://电脑名.tailnet名.ts.net/`。关闭手机 Wi-Fi，用移动数据测试三个 AI 解读入口；断开 Tailscale 后在新标签重新打开地址，确认无法连接。已打开的页面可能仍留在浏览器内存中。服务仅监听回环地址，私有版 PWA 不缓存可离线打开的入口页。需要限制到自己的设备时，在 Tailscale 的访问规则中限制对应设备和端口。

私人版构建输出到 `dist-private/`。退出 Node 窗口后本地服务停止；如需取消 Serve 转发，运行 `tailscale serve --https=443 off`。

部署由 `.github/workflows/deploy-pages.yml` 在 `main` 分支 push 后自动发布到 GitHub Pages。
