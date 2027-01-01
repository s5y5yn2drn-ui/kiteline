<p align="center"><img src="packages/web/public/icons/icon.svg" width="72" alt=""></p>

<h1 align="center">Kiteline</h1>

<h3 align="center">一个工作台，管理所有设备上的 coding agent</h3>

<p align="center"><a href="#开始使用">开始使用</a> · <a href="#文档">文档</a> · <a href="README.en.md">English</a></p>

<p align="center">
  Kiteline 是自托管的 coding agent 工作台。<br>
  Claude Code、Codex 等命令行工具运行在你自己的设备上，通过电脑或手机的浏览器统一管理。
</p>

<p align="center">
  <a href="docs/assets/readme-desktop.png"><img src="docs/assets/readme-desktop.png" width="820" alt="桌面端"></a>
</p>

<table align="center">
  <tr>
    <td nowrap>
      <a href="docs/assets/readme-mobile-terminal.png"><img src="docs/assets/readme-mobile-terminal.png" width="260" alt="手机端：终端"></a>
      <a href="docs/assets/readme-mobile-git.png"><img src="docs/assets/readme-mobile-git.png" width="260" alt="手机端：Git"></a>
      <a href="docs/assets/readme-mobile-files.png"><img src="docs/assets/readme-mobile-files.png" width="260" alt="手机端：文件"></a>
    </td>
  </tr>
</table>

## 特性

- **原生 TUI**：agent 运行在真实终端中，保留原有界面、工具链与环境。
- **跨设备接续**：接入 Linux、macOS 与 Windows 设备，同一会话可在电脑、手机与命令行之间切换。
- **集中提醒**：汇总各设备上等待回答、出错、已完成与仍在运行的会话，点击即可进入对应终端。
- **审阅与 Git**：连续审阅多文件 diff，未提交的改动自动更新；将行内意见带回终端，并完成提交、分支与推送。
- **文件与开发预览**：搜索、编辑和传输文件，在浏览器中访问设备上的 Web 服务，支持热更新。
- **协作与自动化**：agent 可[协调其他终端中的 agent](docs/guide/cli.md#与-coding-agent-协作)，也可按 [cron 计划](docs/guide/scheduled-tasks.md)定时运行。

## 开始使用

Kiteline 面向个人使用。开始前请准备：

- **服务器**：安装了 Docker 的 Linux 主机。
- **开发设备**：Git 2.25+、所需 Shell 与已登录的 coding CLI，详见[系统要求](docs/guide/devices.md#支持的系统与准备)。
- **浏览器**：较新版本即可，Chrome、Edge 等 Chromium 内核的浏览器需 111 或更高版本。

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
