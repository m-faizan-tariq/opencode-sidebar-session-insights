# OpenCode Sidebar Session Insights

OpenCode TUI sidebar plugin that gives you a real-time view of your current session: loaded skills, AI-generated recap, and installed plugins at a glance.

## Features

### Loaded Skills
- Shows which skills are active in the current session, detected from `message.part.updated` events for the built-in `skill` tool
- Skills loaded by subagent sessions automatically bubble up to the parent session
- Collapsible header with loaded count; persists its collapsed state across restarts

### Session Recap
- Click **Recap** to generate an AI summary of the last 10 messages, structured as:
  - **Working on** — what's being built or explored
  - **Done** — key accomplishments
  - **Next** — immediate next step
- Auto-clears after 3 new prompts so the summary stays fresh
- Uses a dedicated throwaway session; never pollutes your conversation history
- Falls back to the model used in the conversation; optionally configure a specific model via plugin options (`providerID` + `modelID`)

### Plugins Overview
- Lists all installed OpenCode plugins from `opencode.json` (scheduler, goal-plugin, etc.) plus the plugin itself
- Refreshed on session navigation

## Installation

This is a **TUI plugin** — configure it in `~/.config/opencode/tui.json`.

### 1. Clone and build

```bash
git clone https://github.com/m-faizan-tariq/opencode-sidebar-session-insights.git
cd opencode-sidebar-session-insights
bun install
bun run build
```

### 2. Register in OpenCode

Add to `~/.config/opencode/tui.json`:

```json
{
  "$schema": "https://opencode.ai/tui.json",
  "theme": "system",
  "plugin": [
"/path/to/opencode-sidebar-session-insights/dist/tui.js"
  ]
}
```

### 3. Restart OpenCode

Restart `opencode` to load the plugin.

### Options (optional)

To pin a specific model for recap generation, add plugin options in `tui.json`:

```json
{
  "plugin": [
    ["/path/to/opencode-sidebar-session-insights/dist/tui.js", {
      "providerID": "openai",
      "modelID": "gpt-4o"
    }]
  ]
}
```

If omitted, the plugin uses the same model as the current conversation.

## Slot placement

| Slot | Order |
|---|---|
| `sidebar_content` | `240` (between MCP at `200` and LSP at `300`) |

## Development

```bash
bun run build      # build JS + declarations
bun run typecheck  # type-check only
```

## Credits

Forked from [K3vinb5/opencode-skills-sidebar](https://github.com/K3vinb5/opencode-skills-sidebar) — thanks for the original work.
