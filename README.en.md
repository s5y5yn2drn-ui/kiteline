<p align="center"><img src="packages/web/public/icons/icon.svg" width="72" alt=""></p>

<h1 align="center">Kiteline</h1>

<h3 align="center">One workbench for the coding agents on all your machines</h3>

<p align="center"><a href="#get-started">Get Started</a> · <a href="#documentation">Documentation</a> · <a href="README.md">中文</a></p>

<p align="center">
  Kiteline is a self-hosted workbench for coding agents.<br>
  Claude Code, Codex, and other command-line tools run on your own machines, and you manage them all from a browser on your desktop or phone.
</p>

<p align="center">
  <a href="docs/assets/readme-desktop.png"><img src="docs/assets/readme-desktop.png" width="820" alt="Desktop"></a>
</p>

<table align="center">
  <tr>
    <td nowrap>
      <a href="docs/assets/readme-mobile-terminal.png"><img src="docs/assets/readme-mobile-terminal.png" width="260" alt="Phone: terminal"></a>
      <a href="docs/assets/readme-mobile-git.png"><img src="docs/assets/readme-mobile-git.png" width="260" alt="Phone: Git"></a>
      <a href="docs/assets/readme-mobile-files.png"><img src="docs/assets/readme-mobile-files.png" width="260" alt="Phone: files"></a>
    </td>
  </tr>
</table>

## Features

- **Native TUIs**: agents run in real terminals, with their original interfaces and your existing toolchain and environment.
- **Continuity across devices**: connect Linux, macOS, and Windows machines, and move the same session between desktop, phone, and command line.
- **Reminders in one place**: see which sessions on any machine are waiting, failed, done, or still running, and open the terminal with a click.
- **Review and Git**: review multi-file diffs on one page, with uncommitted changes updating automatically. Take line comments back to the terminal, then commit, branch, and push.
- **Files and development previews**: search, edit, and transfer files, and open Web services running on your machines, with hot reload.
- **Collaboration and automation**: agents can [coordinate agents in other terminals](docs/guide/cli.en.md#working-with-coding-agents) or run on a [cron schedule](docs/guide/scheduled-tasks.en.md).

## Get Started

Kiteline is for one developer. Before you start, prepare:

- **Server**: a Linux host with Docker.
- **Development machines**: Git 2.25+, the shells your projects need, and a coding CLI you have signed in to. See [system requirements](docs/guide/devices.en.md#supported-systems-and-prerequisites).
- **Browser**: a recent version. Chromium-based browsers such as Chrome and Edge must be version 111 or later.

```sh
mkdir kiteline && cd kiteline
curl -fsSLO https://github.com/Azure99/kiteline/releases/latest/download/compose.yaml
docker compose up -d
docker compose logs server
```

1. Open `http://127.0.0.1:8080` and set your password with the setup token from the log, valid for 30 minutes. The default address is local to the host; before connecting other machines or phones, configure a reachable address and HTTPS using the [deployment guide](docs/guide/server.en.md).
2. Get the install command from "Connect device" and run it as your usual account on the development machine. Both browsers and devices must be able to reach the server address used to generate the command.
3. Add a project directory as a workspace and start your coding CLI in a terminal. Connect other machines and projects the same way.

The install command runs the agent in the foreground. For continued use, configure a background service using the [device guide](docs/guide/devices.en.md#run-in-the-background). The signed-in owner has the file and command permissions of the account running the agent.

## Documentation

[Deployment and upgrades](docs/guide/server.en.md) · [Workbench](docs/guide/usage.en.md) · [Device maintenance](docs/guide/devices.en.md) · [Scheduled tasks](docs/guide/scheduled-tasks.en.md) · [Remote CLI](docs/guide/cli.en.md) · [Commands and configuration](docs/guide/reference.en.md) · [Development docs (Chinese)](docs/README.md)

## License

[Apache-2.0](LICENSE). See [artifact layout (Chinese)](docs/development/release.md#产物结构) for third-party licenses and sources.
