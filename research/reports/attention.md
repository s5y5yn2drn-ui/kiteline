# attention：一个人带许多 agent 时，注意力怎样用

> 长期子 agent `attention` 的工作文档。端口 8120–8129；实验台名 `attention`；原型在 `research/prototypes/attention/`；录制与临时物在 `/tmp/claude-0/s/719184418406/scratchpad/attention/`（下文简称 `$A`）。

## 状态（压缩后先读这里）

- 轮次：第 1 轮进行中。
- 环境注意：起实验台或跑 `claude` 之前先 `. $A/cleanenv.sh`，去掉 `CLAUDE*`/`CCR_*`。其中 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1` 会关掉 Claude 的 OSC 7501。
- 假模型端点：`$A/fake.sh`（重启 8121）。codex / gemini / opencode / pi / qwen / kimi / copilot 的真实 TUI 都接它，配置在 `$A/others.py`。

## 1. 检测：不用做启发式

### 1.1 “programStatus 为 null”是容器假象【实测】

单变量二分（`$A/envbisect.py`，Claude Code 2.1.357，Kiteline 自带 tmux）：8 个候选变量逐个加回，只有 `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` 会让 7501 消失。主 agent 独立得到相同结论。

### 1.2 各 CLI 默认行为实测表【实测】

见 §1.2 表（持续更新）。

### 副作用记录（我造成的）

我最初的干净环境把 `DISABLE_AUTOUPDATER` 也去掉了，测试里的 Claude 于是在 03:33–04:14 之间自更新到 2.1.358，装进 `~/.local/share/claude/` 并在 `~/.local/bin/claude` 建了排在 PATH 前面的链接。已把链接改指回原来的 `/opt/claude-code/bin/claude`（2.1.357），并在 `cleanenv.sh` / `clean_env()` 里保留 `DISABLE_AUTOUPDATER=1`。04:08–04:20 之间别的子 agent 新开的 `claude` 可能跑的是 2.1.358（`field` 有一个）。`~/.claude.json` 的 `installMethod` 现在是 `native`，没有回改。
