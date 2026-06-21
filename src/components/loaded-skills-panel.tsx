/** @jsxImportSource @opentui/solid */

import { For, Show, createMemo, createSignal } from "solid-js"
import type { Accessor } from "solid-js"
import type { TuiThemeCurrent } from "@opencode-ai/plugin/tui"
import { SyntaxStyle, TextAttributes } from "@opentui/core"
import type { SkillSummary } from "../skill-data"

const ELLIPSIS = "..."
const ROW_FIXED_WIDTH = 3

function truncateLabel(value: string, maxWidth: number) {
  if (maxWidth <= 0 || value.length <= maxWidth) {
    return maxWidth <= 0 ? "" : value
  }

  if (maxWidth <= ELLIPSIS.length) {
    return ELLIPSIS.slice(0, maxWidth)
  }

  return `${value.slice(0, maxWidth - ELLIPSIS.length)}${ELLIPSIS}`
}

function buildSyntaxStyle(theme: TuiThemeCurrent): SyntaxStyle {
  return SyntaxStyle.fromStyles({
    comment:     { fg: theme.syntaxComment },
    keyword:     { fg: theme.syntaxKeyword },
    function:    { fg: theme.syntaxFunction },
    variable:    { fg: theme.syntaxVariable },
    string:      { fg: theme.syntaxString },
    number:      { fg: theme.syntaxNumber },
    type:        { fg: theme.syntaxType },
    operator:    { fg: theme.syntaxOperator },
    punctuation: { fg: theme.syntaxPunctuation },
  })
}

export interface ConfigPlugin {
  name: string
  source: string
}

export interface LoadedSkillsPanelProps {
  skills: Accessor<SkillSummary[]>
  loadedNames: Accessor<Set<string>>
  theme: Accessor<TuiThemeCurrent>
  collapsed: Accessor<boolean>
  onToggle: () => void
  recapText: Accessor<string | null>
  recapLoading: Accessor<boolean>
  onRecap: () => void
  plugins: Accessor<ConfigPlugin[]>
}

export function LoadedSkillsPanel(props: LoadedSkillsPanelProps) {
  const [panelWidth, setPanelWidth] = createSignal(0)
  let panelBox: { width: number } | undefined
  const textColor = createMemo(() => props.theme().text)
  const mutedColor = createMemo(() => props.theme().textMuted)
  const loadedColor = createMemo(() => props.theme().success)
  const unloadedColor = createMemo(() => props.theme().textMuted)
  const syntaxStyle = createMemo(() => buildSyntaxStyle(props.theme()))
  const recapText = () => props.recapText()
  const loadedCount = createMemo(() => {
    const loaded = props.loadedNames()
    return props.skills().filter((skill) => loaded.has(skill.name)).length
  })
  const title = createMemo(() => (props.collapsed() ? "▶ Skills" : "▼ Skills"))
  const headerSummary = createMemo(() => `(${loadedCount()} loaded)`)
  return (
    <box
      flexDirection="column"
      ref={(element) => {
        panelBox = element
        setPanelWidth(element.width)
      }}
      onSizeChange={() => setPanelWidth(panelBox?.width ?? 0)}
    >
      <box flexDirection="row" columnGap={1} onMouseDown={props.onToggle}>
        <text style={{ fg: textColor() }}>
          <strong>{title()}</strong>
        </text>
        <Show when={props.collapsed()}>
          <text style={{ fg: mutedColor() }}>{headerSummary()}</text>
        </Show>
      </box>

      <Show when={!props.collapsed()}>
        <box flexDirection="row" columnGap={1}>
          <text style={{ fg: textColor() }}>
            <strong>Skills</strong>
          </text>
          <text style={{ fg: mutedColor() }}>{` (${props.skills().length})`}</text>
        </box>

        <Show
          when={props.skills().length > 0}
          fallback={<text style={{ fg: mutedColor() }}>No skills available</text>}
        >
          <For each={props.skills()}>
            {(skill) => {
              const loaded = () => props.loadedNames().has(skill.name)
              const status = () => (loaded() ? "Loaded" : "Unloaded")
              const visibleName = () => {
                if (panelWidth() <= 0) {
                  return skill.name
                }

                return truncateLabel(skill.name, panelWidth() - status().length - ROW_FIXED_WIDTH)
              }

              return (
                <box flexDirection="row" columnGap={1}>
                  <text style={{ fg: loaded() ? loadedColor() : unloadedColor() }}>
                    {"•"}
                  </text>
                  <text style={{ fg: textColor() }}>{visibleName()}</text>
                  <text style={{ fg: mutedColor() }}>{status()}</text>
                </box>
              )
            }}
          </For>
        </Show>

        <box paddingTop={1} flexDirection="row" columnGap={1}>
          <text style={{ fg: textColor() }}>
            <strong>Loaded Skills</strong>
          </text>
          <text style={{ fg: mutedColor() }}>{` (${props.loadedNames().size})`}</text>
        </box>

        <Show
          when={props.loadedNames().size > 0}
          fallback={<text style={{ fg: mutedColor() }}>None loaded yet</text>}
        >
          <For each={[...props.loadedNames()].sort()}>
            {(skillName) => (
              <box flexDirection="row" columnGap={1}>
                <text style={{ fg: loadedColor() }}>{"•"}</text>
                <text style={{ fg: textColor() }}>{truncateLabel(skillName, panelWidth() - ROW_FIXED_WIDTH)}</text>
              </box>
            )}
          </For>
        </Show>

        <box paddingTop={1}>
          <text
            fg={textColor()}
            attributes={TextAttributes.BOLD}
            onMouseDown={() => { if (!props.recapLoading()) props.onRecap() }}
          >
            {props.recapLoading() ? "Generating..." : "Recap"}
          </text>
        </box>

        <Show when={recapText() !== null && !props.recapLoading()}>
          <markdown
            content={recapText()!}
            syntaxStyle={syntaxStyle()}
            fg={mutedColor()}
          />
        </Show>

        <box paddingTop={1} flexDirection="row" columnGap={1}>
          <text style={{ fg: textColor() }}>
            <strong>Plugins</strong>
          </text>
          <text style={{ fg: mutedColor() }}>{` (${props.plugins().length})`}</text>
        </box>

        <For each={props.plugins()}>
          {(plugin) => (
            <box flexDirection="row" columnGap={1}>
              <text style={{ fg: loadedColor() }}>{"•"}</text>
              <text style={{ fg: textColor() }}>{truncateLabel(plugin.name, panelWidth() - ROW_FIXED_WIDTH)}</text>
            </box>
          )}
        </For>

        <box paddingTop={1}>
          <text style={{ fg: mutedColor() }}>{`${props.loadedNames().size} loaded · /loaded-skills`}</text>
        </box>
      </Show>
    </box>
  )
}
