# Kiteline

[中文](README.md)

Kiteline is a self-hosted workbench for coding agents. Claude Code, Codex, and other command-line tools run with their native TUIs on your own machines. Manage multiple machines and projects from your browser, and continue the same terminal session on desktop, phone, or the remote CLI.

<p align="center">
  <a href="docs/assets/readme-desktop.png"><img src="docs/assets/readme-desktop.png" width="820" alt="Desktop: reviewing a multi-file Git diff with a comment on a line, Claude Code waiting for an answer in the terminal, the file tree, and the open bell list showing sessions across projects that are waiting, done or have sent a notice"></a>
</p>

<table align="center">
  <tr>
    <td nowrap>
      <a href="docs/assets/readme-mobile-terminal.png"><img src="docs/assets/readme-mobile-terminal.png" width="260" alt="Continuing the same Claude Code session on a phone: after the question is answered, Claude has made the commit"></a>
      <a href="docs/assets/readme-mobile-git.png"><img src="docs/assets/readme-mobile-git.png" width="260" alt="Git history with a branch graph on a phone, with the new commit at the top"></a>
      <a href="docs/assets/readme-mobile-files.png"><img src="docs/assets/readme-mobile-files.png" width="260" alt="Preview of the same project's README.md on a phone"></a>
    </td>
  </tr>
</table>

- **Native TUIs**: agents run in real terminals, preserving their original interfaces and interactions and using each machine's existing toolchain and environment.
- **Devices and workspaces**: connect Linux, Windows, and macOS machines and switch between project workspaces. Sessions keep running as you move between desktop and phone.
- **Reminders**: the bell lists programs that report waiting, an error, or completion on any of your machines, along with ordinary notifications. Click one to return to its terminal. You can also turn on system notifications.
- **Review and Git**: read multi-file diffs on one page, comment on lines of code, and take the comments back to the terminal for your agent. You can also stage, commit, manage branches, pull, and push.
- **Terminals and files**: group and split terminals, search, edit, and transfer files, and preview images, Markdown, and HTML.
- **Command line**: run `kiteline here` in a project directory on a connected machine, then pick up the session in the browser or on your phone. You can also attach to remote sessions from your local terminal, or use short commands to operate terminals and transfer files.
- **Agent collaboration**: let a coding agent follow the built-in guide to start, check, and coordinate agents in other terminals. [Setup and permissions](docs/guide/cli.en.md#working-with-coding-agents)
- **Development previews**: access Web services on your machines from the browser, with WebSocket and hot reload support.
- **Scheduled tasks**: run scripts or agents on a cron schedule with a record of each run. Agents can also create scheduled tasks themselves.

## Get Started

Kiteline is for one developer. Use a Linux host with Docker for the server. On each development machine, install Git 2.25+, the shells your projects need, and a coding CLI you have signed in to. Use a browser based on Chromium 111 or later; iPhones also work. [System requirements](docs/guide/devices.en.md#supported-systems-and-prerequisites)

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
