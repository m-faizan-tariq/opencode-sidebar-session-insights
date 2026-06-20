/** @jsxImportSource @opentui/solid */

import { For, Show, createMemo, createSignal } from "solid-js"
import type { Accessor } from "solid-js"
import type { TuiThemeCurrent } from "@opencode-ai/plugin/tui"
import { SyntaxStyle, TextAttributes } from "@opentui/core"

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
  const sortedSkills = createMemo(() =>
    [...props.loadedNames()].sort((a, b) => a.localeCompare(b)),
  )
  const textColor = createMemo(() => props.theme().text)
  const mutedColor = createMemo(() => props.theme().textMuted)
  const loadedColor = createMemo(() => props.theme().success)
  const syntaxStyle = createMemo(() => buildSyntaxStyle(props.theme()))
  const count = createMemo(() => props.loadedNames().size)
  const recapText = () => props.recapText()
  const title = createMemo(() => (props.collapsed() ? "▶ Loaded Skills" : "▼ Loaded Skills"))
  const headerSummary = createMemo(() => `(${count()} loaded)`)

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
        <Show
          when={sortedSkills().length > 0}
          fallback={<text style={{ fg: mutedColor() }}>No skills loaded this session</text>}
        >
          <For each={sortedSkills()}>
            {(skillName) => {
              const visibleName = () => {
                if (panelWidth() <= 0) {
                  return skillName
                }

                return truncateLabel(skillName, panelWidth() - ROW_FIXED_WIDTH)
              }

              return (
                <box flexDirection="row" columnGap={1}>
                  <text style={{ fg: loadedColor() }}>{"•"}</text>
                  <text style={{ fg: textColor() }}>{visibleName()}</text>
                </box>
              )
            }}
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

        <box paddingTop={1}>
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
      </Show>
    </box>
  )
}
