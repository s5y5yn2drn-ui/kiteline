# Kiteline

[English](README.en.md)

Kiteline 是一个自托管的 coding agent 工作台。Claude Code、Codex 等命令行工具以原生 TUI 运行在你自己的设备上，通过浏览器即可管理多台设备和项目；同一个终端会话可在电脑、手机与远程 CLI 之间接续。

<p align="center">
  <a href="docs/assets/readme-desktop.png"><img src="docs/assets/readme-desktop.png" width="820" alt="桌面端：左侧审阅多文件 Git diff 并对代码行写意见，中间的终端里 Claude Code 正在等待回答，右侧是文件树，展开的铃铛名单列出各项目中等待回答、已完成和发出通知的会话"></a>
</p>

<table align="center">
  <tr>
    <td nowrap>
      <a href="docs/assets/readme-mobile-terminal.png"><img src="docs/assets/readme-mobile-terminal.png" width="260" alt="手机端接续同一个 Claude Code 会话：回答提问后，Claude 完成了提交"></a>
      <a href="docs/assets/readme-mobile-git.png"><img src="docs/assets/readme-mobile-git.png" width="260" alt="手机端 Git 提交历史与分支图，最上方是刚完成的提交"></a>
      <a href="docs/assets/readme-mobile-files.png"><img src="docs/assets/readme-mobile-files.png" width="260" alt="手机端预览同一项目的 README.md"></a>
    </td>
  </tr>
</table>

- **原生 TUI**：agent 运行在真实终端中，保留其原有界面与交互，沿用设备已有的工具链与环境。
- **多设备与工作区**：接入 Linux、Windows 和 macOS 设备，按项目切换工作区；切换电脑或手机时，会话继续运行。
- **提醒**：铃铛名单汇总所有设备上程序报告的等待、出错和完成，以及普通通知，点击回到对应终端；也可开启系统通知。
- **审阅与 Git**：连续查看多文件 diff，在代码行上写意见，带回终端交给 agent；也可暂存、提交、管理分支、拉取和推送。
- **终端与文件**：终端分组和分屏；搜索、编辑和传输文件，预览图片、Markdown 和 HTML。
- **命令行接续**：在已接入设备的项目目录运行 `kiteline here`，本机开的会话可在网页或手机上接手；也可从本机终端接续远程会话，或用短命令操作终端和传输文件。
- **agent 协作**：让 coding agent 按内置指南启动、查看和协调其他终端里的 agent。[启用方法与权限](docs/guide/cli.md#与-coding-agent-协作)
- **开发预览**：在浏览器中访问设备上的 Web 服务，支持 WebSocket 与热更新。
- **定时任务**：按 cron 计划在设备上运行脚本或 agent，并保留运行记录；agent 也可自行创建任务。

## 开始使用

Kiteline 面向个人使用。准备一台安装了 Docker 的 Linux 主机部署 server；开发设备需安装 Git 2.25+、所需 Shell，以及已登录的 coding CLI。浏览器使用 Chromium 111 或更高版本，iPhone 也可使用。[系统要求](docs/guide/devices.md#支持的系统与准备)

```sh
mkdir kiteline && cd kiteline
curl -fsSLO https://github.com/Azure99/kiteline/releases/latest/download/compose.yaml
docker compose up -d
docker compose logs server
```

1. 打开 `http://127.0.0.1:8080`，用日志中的初始化 token（30 分钟内有效）设置密码。默认只监听本机；连接其他设备或手机前，按[部署指南](docs/guide/server.md)配置可达地址和 HTTPS。
2. 从“绑定设备”获取安装命令，在开发设备上以日常账户执行。浏览器和设备都需能访问生成命令时使用的 server 地址。
3. 添加项目目录为工作区，打开终端启动 coding CLI。其他设备和项目同样接入。

安装命令会在前台运行 agent；长期使用按[设备指南](docs/guide/devices.md#后台运行)配置后台服务。登录者拥有 agent 运行账户的文件和命令权限。

## 文档

[部署与升级](docs/guide/server.md) · [工作台使用](docs/guide/usage.md) · [设备维护](docs/guide/devices.md) · [定时任务](docs/guide/scheduled-tasks.md) · [远程 CLI](docs/guide/cli.md) · [命令与配置](docs/guide/reference.md) · [开发文档](docs/README.md)

## 许可证

[Apache-2.0](LICENSE)。第三方组件的许可与来源见[产物结构](docs/development/release.md#产物结构)。
