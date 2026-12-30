# Existing browser connection: bounded recovery and escalation

## Confirmed state

Browser commands fail with `Transport closed` before any page code executes. Supported reset and bootstrap attempts fail too. The browser plugin is enabled and its configured helper executable and service file exist. That proves installation presence, not a healthy connection. Gmail is independently connected.

The earlier app restart and new-chat suggestion did not produce a working connection in this conversation. There is no verified repair for this exact error in the local browser troubleshooting documentation or the public help articles checked. Do not repeat restarts, delete profiles, clear cookies, kill helpers, change security settings or edit application code as if they were a diagnosed repair.

## One UI check, then stop

1. In the ChatGPT desktop app, open the built-in browser with **Command+Shift+B**. Keep the existing signed-in browser state. The shortcut and normal website approval flow are documented in the [browser guide](https://help.openai.com/en/articles/20001277-using-the-built-in-browser-in-the-chatgpt-desktop-app).
2. If the existing sponsor tab is visible, ask the agent to **list existing tabs only**. Respond to a website access prompt if one appears. A site approval cannot repair a closed control connection; this check only distinguishes ordinary page permission from the current failure.
3. If the result is still `Transport closed`, stop retrying. There is no exposed reconnect operation in this chat. Use the support route below. Do not switch to Chrome or a new browser profile for this task.

## Exact support route

Open [help.openai.com](https://help.openai.com/), click the **chat bubble at the bottom right**, and report the technical issue. This is the [official support route](https://help.openai.com/en/articles/6614161-how-can-i-contact-support). If a support conversation already exists, follow up there rather than creating repeated reports.

Paste this, adding the latest failure time/time zone and your own account details privately:

> ChatGPT desktop on macOS: built-in browser control fails before execution with `node_repl/js: Transport closed`. The supported reset and browser bootstrap fail with the same error. Browser plugin is enabled, and the configured helper executable and browser service file exist. Restart recovery has already been attempted. Gmail connector and repository shell access work. Please help diagnose/reinitialize the local browser-control/MCP connection while preserving the existing browser profile and signed-in sessions. No alternate browser/profile or paid service is authorized. At the time of diagnosis: ChatGPT 26.1218.102019 (build 49173), macOS 26.7.3 (25G342).

Do not send passwords, API keys, OTPs, cookies or the repository's `.env.local`. Follow support's instructions if they request sanitized diagnostics; do not upload raw logs automatically.

## Success criterion

The agent must successfully list the existing in-app tabs and read one existing page through the supported browser tool. A visible tab, working Gmail, a new chat or a localhost server alone does not establish recovery. Only then resume missing sponsor signups and request fresh verification links. No photo/provider usage tests are needed to check the control connection.
