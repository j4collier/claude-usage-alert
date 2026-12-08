# Usage Alert

A Claude Code plugin that keeps your plan's usage on screen. A thin line in Claude's orange sits above the message box and always shows how much of your 5-hour and weekly limits you've used and when each one resets. If Claude Code reports a Fable-only limit, it's shown first. When any limit reaches 80%, the line gets a warning mark and you get a notification with the reset time, once per reset period. Type `/usage-alert` for the full details. The Claude mobile app doesn't show mods' displays, so on a phone use the app's own usage ring instead. Reset times are shown in Indiana time (`TIME_ZONE` in `hooks/register.tsx`).

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install usage-alert --marketplace j4collier/claude-usage-alert
```

Answer `y` to add the marketplace, then press Enter to pick the user scope.

From a shell:

```
claude plugin install usage-alert --marketplace j4collier/claude-usage-alert
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `j4collier/claude-usage-alert`, then Add plugin.

This repository is private: the computer installing it needs a GitHub sign-in that can read it (for example `gh auth login` then `gh auth setup-git`).
