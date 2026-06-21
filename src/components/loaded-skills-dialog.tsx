/** @jsxImportSource @opentui/solid */

import { For, Show, createMemo } from "solid-js"
import type { Accessor } from "solid-js"
import type { TuiThemeCurrent } from "@opencode-ai/plugin/tui"

export interface LoadedSkillsDialogProps {
  loadedNames: Accessor<Set<string>>
  theme: Accessor<TuiThemeCurrent>
  version: Accessor<number>
}

export function LoadedSkillsDialog(props: LoadedSkillsDialogProps) {
  const sortedLoaded = createMemo(() => {
    props.version()
    return [...props.loadedNames()].sort((a, b) => a.localeCompare(b))
  })

  const textColor = createMemo(() => props.theme().text)
  const mutedColor = createMemo(() => props.theme().textMuted)
  const loadedColor = createMemo(() => props.theme().success)

  return (
    <box flexDirection="column" rowGap={1} paddingX={2} paddingY={1} paddingTop={0}>
      <box flexDirection="row" justifyContent="space-between" columnGap={2}>
        <text style={{ fg: textColor() }}>
          <strong>Loaded Skills</strong>
        </text>
        <text style={{ fg: mutedColor() }}>esc</text>
      </box>

      <Show
        when={sortedLoaded().length > 0}
        fallback={<text style={{ fg: mutedColor() }}>No skills loaded in this session.</text>}
      >
        <box flexDirection="column">
          <For each={sortedLoaded()}>
            {(skillName) => (
              <box flexDirection="row" columnGap={1}>
                <text style={{ fg: loadedColor() }}>{"•"}</text>
                <text style={{ fg: textColor() }}>{skillName}</text>
              </box>
            )}
          </For>
        </box>
      </Show>

      <text style={{ fg: mutedColor() }}>{`${sortedLoaded().length} skill${sortedLoaded().length === 1 ? "" : "s"} loaded`}</text>
    </box>
  )
}
