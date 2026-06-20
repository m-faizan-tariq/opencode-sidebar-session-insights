import type { TuiPluginApi } from "@opencode-ai/plugin/tui"
import type { Part } from "@opencode-ai/sdk/v2"

export function extractLoadedSkillName(part: Part): string | undefined {
  if (part.type !== "tool" || part.tool !== "skill") {
    return undefined
  }

  const candidate = part.state.input?.name
  return typeof candidate === "string" && candidate.length > 0 ? candidate : undefined
}

export function collectLoadedSkillsForSession(api: TuiPluginApi, sessionID: string): Set<string> {
  const loaded = new Set<string>()

  for (const message of api.state.session.messages(sessionID)) {
    for (const part of api.state.part(message.id)) {
      const skillName = extractLoadedSkillName(part)
      if (skillName) {
        loaded.add(skillName)
      }
    }
  }

  return loaded
}
