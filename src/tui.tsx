/** @jsxImportSource @opentui/solid */

import type { TuiPlugin, TuiPluginApi, TuiPluginModule } from "@opencode-ai/plugin/tui"
import { createSignal } from "solid-js"
import { LoadedSkillsPanel } from "./components/loaded-skills-panel"
import { LoadedSkillsDialog } from "./components/loaded-skills-dialog"
import {
  collectLoadedSkillsForSession,
  extractLoadedSkillName,
  loadAvailableSkills,
  type SkillSummary,
} from "./skill-data"

const SIDEBAR_ORDER = 240
const COLLAPSED_KEY = "opencode-sidebar-session-insights.collapsed"
const RECENT_MESSAGES = 10
const PROMPTS_UNTIL_STALE = 3

type RecapOptions = {
  providerID?: string
  modelID?: string
}

type ModelChoice = {
  providerID: string
  modelID: string
}

interface ConfigPlugin {
  name: string
  source: string
}

function readConfiguredModel(options: RecapOptions | undefined): ModelChoice | undefined {
  const providerID = options?.providerID?.trim()
  const modelID = options?.modelID?.trim()

  const hasProvider = Boolean(providerID)
  const hasModel = Boolean(modelID)

  if (hasProvider !== hasModel) {
    throw new Error("Invalid recap plugin config: set both providerID and modelID, or neither")
  }

  if (!hasProvider || !hasModel) return

  return { providerID: providerID!, modelID: modelID! }
}

function inferSessionModel(messages: any[]): ModelChoice | undefined {
  const lastAssistant = [...messages]
    .reverse()
    .find((m: any) => {
      const info = m?.info ?? m
      const role = info?.role ?? m?.role
      return role === "assistant" && typeof info?.providerID === "string" && typeof info?.modelID === "string"
    })

  const info = lastAssistant?.info ?? lastAssistant
  const providerID = info?.providerID?.trim?.() ?? ""
  const modelID = info?.modelID?.trim?.() ?? ""
  if (!providerID || !modelID) return

  return { providerID, modelID }
}

const recapTextSignals = new Map<string, ReturnType<typeof createSignal<string | null>>>()
const recapLoadingSignals = new Map<string, ReturnType<typeof createSignal<boolean>>>()
const promptCounters = new Map<string, number>()

function getRecapSignal(sessionID: string) {
  if (!recapTextSignals.has(sessionID)) recapTextSignals.set(sessionID, createSignal<string | null>(null))
  return recapTextSignals.get(sessionID)!
}

function getLoadingSignal(sessionID: string) {
  if (!recapLoadingSignals.has(sessionID)) recapLoadingSignals.set(sessionID, createSignal<boolean>(false))
  return recapLoadingSignals.get(sessionID)!
}

const tui: TuiPlugin = async (api, options) => {
  const [loadVersion, setLoadVersion] = createSignal(0)
  const [collapsed, setCollapsed] = createSignal(Boolean(api.kv.get(COLLAPSED_KEY, false)))
  const [plugins, setPlugins] = createSignal<ConfigPlugin[]>([])
  const [skills, setSkills] = createSignal<SkillSummary[]>([])
  const loadedBySession = new Map<string, Set<string>>()
  const childToParent = new Map<string, string>()
  const loadedRefreshTimers = new Set<ReturnType<typeof setTimeout>>()
  let visibleSessionID: string | undefined
  let configuredRecapModel: ModelChoice | undefined
  let recapOptionsError: string | undefined

  try {
    configuredRecapModel = readConfiguredModel(options as RecapOptions | undefined)
  } catch (err: any) {
    recapOptionsError = err?.message ?? String(err)
  }

  const toggleCollapsed = () => {
    const next = !collapsed()
    setCollapsed(next)
    api.kv.set(COLLAPSED_KEY, next)
  }

  const getLoadedSkills = (sessionID: string) => {
    let loaded = loadedBySession.get(sessionID)

    if (!loaded) {
      loaded = collectLoadedSkillsForSession(api, sessionID)
      loadedBySession.set(sessionID, loaded)
    }

    return loaded
  }

  const refreshLoadedSkills = (sessionID: string) => {
    const next = collectLoadedSkillsForSession(api, sessionID)
    const previous = loadedBySession.get(sessionID)

    if (
      previous &&
      previous.size === next.size &&
      [...next].every((skillName) => previous.has(skillName))
    ) {
      return
    }

    loadedBySession.set(sessionID, next)
    setLoadVersion((value) => value + 1)
  }

  const scheduleRefreshLoadedSkills = (sessionID: string, delay = 0) => {
    const timer = setTimeout(() => {
      loadedRefreshTimers.delete(timer)
      refreshLoadedSkills(sessionID)
    }, delay)

    loadedRefreshTimers.add(timer)
  }

  const refreshPlugins = async () => {
    try {
      const [configResult, tuiPlugins] = await Promise.all([
        api.client.config.get(),
        Promise.resolve().then(() => [...api.plugins.list()]),
      ])
      const config = configResult.data
      const raw = config?.plugin ?? []
      const list: ConfigPlugin[] = raw.map((item) => {
        const name = typeof item === "string" ? item : item[0]
        return { name, source: "opencode.json" }
      })
      const forkPlugin = tuiPlugins.find(
        (p) => p.id === "opencode-sidebar-session-insights",
      )
      if (forkPlugin) {
        list.push({ name: forkPlugin.id, source: "tui.json" })
      }
      setPlugins(list)
    } catch {}
  }

  const refreshSkillsList = async () => {
    try {
      setSkills(await loadAvailableSkills(api))
    } catch {}
  }

  refreshPlugins()
  refreshSkillsList()

  const scheduleSessionOpenRefresh = (sessionID: string) => {
    refreshPlugins()
    scheduleRefreshLoadedSkills(sessionID)
    scheduleRefreshLoadedSkills(sessionID, 150)
    scheduleRefreshLoadedSkills(sessionID, 500)

    const timer = setTimeout(async () => {
      loadedRefreshTimers.delete(timer)
      try {
        const result = await api.client.session.children({ sessionID })
        const children = result.data
        if (children) {
          for (const child of children) {
            childToParent.set(child.id, sessionID)
            const childLoaded = collectLoadedSkillsForSession(api, child.id)
            for (const skillName of childLoaded) {
              const parentLoaded = getLoadedSkills(sessionID)
              const sizeBefore = parentLoaded.size
              parentLoaded.add(skillName)
              if (parentLoaded.size !== sizeBefore) {
                setLoadVersion((value) => value + 1)
              }
            }
          }
        }
      } catch {}
    }, 100)

    loadedRefreshTimers.add(timer)
  }

  const markLoaded = (sessionID: string, skillName: string) => {
    const loaded = getLoadedSkills(sessionID)
    const sizeBefore = loaded.size

    loaded.add(skillName)

    if (loaded.size !== sizeBefore) {
      setLoadVersion((value) => value + 1)
    }

    const parentID = childToParent.get(sessionID)
    if (parentID) {
      const parentLoaded = getLoadedSkills(parentID)
      const parentSizeBefore = parentLoaded.size
      parentLoaded.add(skillName)
      if (parentLoaded.size !== parentSizeBefore) {
        setLoadVersion((value) => value + 1)
      }
    }
  }

  async function generateRecap(sessionID: string) {
    const [, setRecap] = getRecapSignal(sessionID)
    const [, setLoading] = getLoadingSignal(sessionID)
    let recapSessionID: string | undefined
    let idleUnsub: (() => void) | undefined
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined

    setLoading(true)

    const [currentRecap] = getRecapSignal(sessionID)
    const previousRecap = currentRecap()

    try {
      if (recapOptionsError) {
        throw new Error(recapOptionsError)
      }

      const messagesResult = await api.client.session.messages({ sessionID })
      const messages = (messagesResult.data ?? []).slice(-RECENT_MESSAGES)

      const transcript = messages
        .map((m: any) => {
          const role = m.info?.role ?? "unknown"
          const text = (m.parts ?? [])
            .filter((p: any) => p.type === "text")
            .map((p: any) => p.text ?? "")
            .join(" ")
            .trim()
          return text ? `${role}: ${text}` : null
        })
        .filter(Boolean)
        .join("\n\n")

      if (!transcript) {
        setRecap("*Nothing to summarize yet.*")
        return
      }

      const modelToUse = configuredRecapModel ?? inferSessionModel(messages)

      const newSession = await api.client.session.create({})
      recapSessionID = newSession.data?.id
      if (!recapSessionID) throw new Error("Failed to create recap session")

      const prompt = `You are a summarization assistant. Output only Markdown - no tools, no files, no questions.
Do not use Markdown tables.

Summarize this coding session in ~40 words across these sections:

**Working on:** one sentence - what is being built or explored
**Done:** max 2 bullets, <=6 words each (skip if nothing yet)
**Next:** max 1 bullet - the immediate next step (skip if none)

No intro, no outro, no extra sections. Output only the Markdown.
Never use table syntax (no pipes or table separators).
${previousRecap ? `\nPREVIOUS RECAP (context for earlier history):\n${previousRecap}\n` : ""}
RECENT TRANSCRIPT (last ${RECENT_MESSAGES} messages):
${transcript}`

      const timeoutPromise = new Promise<never>((_, reject) =>
        timeoutHandle = setTimeout(() => reject(new Error("Recap timed out")), 30_000)
      )

      const idlePromise = new Promise<void>((resolve) => {
        idleUnsub = api.event.on("session.idle", (e: any) => {
          if (e.properties?.sessionID === recapSessionID) {
            idleUnsub?.()
            idleUnsub = undefined
            resolve()
          }
        })
      })

      await api.client.session.prompt({
        sessionID: recapSessionID,
        ...(modelToUse ? { model: modelToUse } : {}),
        parts: [{ type: "text", text: prompt }],
      })

      await Promise.race([idlePromise, timeoutPromise])

      const recapMessages = await api.client.session.messages({ sessionID: recapSessionID })
      const allMessages = recapMessages.data ?? []

      const lastAssistantMsg = [...allMessages]
        .reverse()
        .find((m: any) => {
          const role = m.info?.role ?? m.role
          if (role !== "assistant") return false
          const text = (m.parts ?? [])
            .filter((p: any) => p.type === "text")
            .map((p: any) => p.text ?? "")
            .join("")
          return !text.includes("You are a summarization assistant")
        })

      const recapText = (lastAssistantMsg?.parts ?? [])
        .filter((p: any) => p.type === "text")
        .map((p: any) => p.text ?? "")
        .join("")
        .trim()

      setRecap(recapText || "*No summary generated.*")
      promptCounters.set(sessionID, 0)

    } catch (err: any) {
      setRecap(`*Error: ${err?.message ?? String(err)}*`)
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle)
      }
      if (idleUnsub) {
        idleUnsub()
        idleUnsub = undefined
      }
      if (recapSessionID) {
        await api.client.session.delete({ sessionID: recapSessionID }).catch(() => {})
      }
      setLoading(false)
    }
  }

  const unregisterProjectUpdated = api.event.on("project.updated", () => {
    refreshSkillsList()
  })

  const unregisterWorkspaceReady = api.event.on("workspace.ready", () => {
    refreshSkillsList()
  })

  const unregisterWorktreeReady = api.event.on("worktree.ready", () => {
    refreshSkillsList()
  })

  const unregisterMessagePartUpdated = api.event.on("message.part.updated", (event) => {
    const skillName = extractLoadedSkillName(event.properties.part)
    if (skillName) {
      markLoaded(event.properties.sessionID, skillName)
    }
  })

  const unregisterMessageUpdated = api.event.on("message.updated", (event) => {
    refreshLoadedSkills(event.properties.sessionID)
  })

  const unregisterSessionCreated = api.event.on("session.created", (event) => {
    const info = event.properties.info
    const childID = event.properties.sessionID
    if (info.parentID) {
      childToParent.set(childID, info.parentID)
      const childLoaded = collectLoadedSkillsForSession(api, childID)
      for (const skillName of childLoaded) {
        markLoaded(childID, skillName)
      }
    }
  })

  const unregisterSessionDeleted = api.event.on("session.deleted", (event) => {
    childToParent.delete(event.properties.sessionID)
    loadedBySession.delete(event.properties.sessionID)
    setLoadVersion((value) => value + 1)
  })

  const unregisterSessionUpdated = api.event.on("session.updated", (event) => {
    refreshLoadedSkills(event.properties.sessionID)
  })

  const unregisterSessionStatus = api.event.on("session.status", (e: any) => {
    const sid: string = e.properties?.sessionID
    if (!sid) return
    const [recap] = getRecapSignal(sid)
    if (recap() === null) return

    if (e.properties?.status?.type === "busy") {
      const count = (promptCounters.get(sid) ?? 0) + 1
      promptCounters.set(sid, count)
      if (count >= PROMPTS_UNTIL_STALE) {
        const [, setRecap] = getRecapSignal(sid)
        setRecap(null)
        promptCounters.set(sid, 0)
      }
    }
  })

  const getActiveSessionID = () => {
    if (visibleSessionID) return visibleSessionID
    const currentRoute = api.route.current
    if ("params" in currentRoute && typeof currentRoute.params?.sessionID === "string") {
      return currentRoute.params.sessionID
    }
  }

  const unregisterCommand = api.command?.register(() => [
    {
      title: "Loaded Skills",
      value: "loaded-skills",
      description: "Show only skills loaded in the current session",
      category: "Session Insights",
      slash: { name: "loaded-skills" },
      onSelect: (dialog) => {
        const sessionID = getActiveSessionID()
        if (!dialog || !sessionID) {
          api.ui.toast({
            variant: "warning",
            title: "Session Insights",
            message: "Open a session before using /loaded-skills.",
            duration: 4000,
          })
          return
        }

        scheduleSessionOpenRefresh(sessionID)
        dialog.setSize("medium")
        dialog.replace(() => (
          <LoadedSkillsDialog
            loadedNames={() => getLoadedSkills(sessionID)}
            theme={() => api.theme.current}
            version={loadVersion}
          />
        ))
      },
    },
  ])

  api.lifecycle.onDispose(() => {
    for (const timer of loadedRefreshTimers) {
      clearTimeout(timer)
    }

    loadedRefreshTimers.clear()

    unregisterMessagePartUpdated()
    unregisterMessageUpdated()
    unregisterSessionCreated()
    unregisterSessionDeleted()
    unregisterSessionUpdated()
    unregisterSessionStatus()
    unregisterProjectUpdated()
    unregisterWorkspaceReady()
    unregisterWorktreeReady()
    unregisterCommand?.()
  })

  api.slots.register({
    order: SIDEBAR_ORDER,
    slots: {
      sidebar_content: (_ctx, props) => {
        if (visibleSessionID !== props.session_id) {
          visibleSessionID = props.session_id
          scheduleSessionOpenRefresh(props.session_id)
        }

        loadVersion()

        const [recap] = getRecapSignal(props.session_id)
        const [loading] = getLoadingSignal(props.session_id)

        return (
          <LoadedSkillsPanel
            skills={skills}
            loadedNames={() => getLoadedSkills(props.session_id)}
            theme={() => api.theme.current}
            collapsed={collapsed}
            onToggle={toggleCollapsed}
            recapText={() => recap()}
            recapLoading={() => loading()}
            onRecap={() => generateRecap(props.session_id)}
            plugins={plugins}
          />
        )
      },
    },
  })
}

const plugin: TuiPluginModule & { id: string } = {
  id: "opencode-sidebar-session-insights",
  tui,
}

export default plugin
