export interface SlideOverTab {
  entityType: string
  entitySlug: string
  /** filled in by the panel once the entity has loaded */
  name?: string
}

interface SlideOverState {
  isOpen: boolean
  /** the active tab; kept as plain fields so callers only ever read these */
  entityType: string | null
  entitySlug: string | null
  tabs: SlideOverTab[]
}

// shortcut: oldest tab drops off past this many; make it a setting if it ever bites
const MAX_TABS = 8

const sameTab = (t: SlideOverTab, type: string, slug: string) => t.entityType === type && t.entitySlug === slug

export function useSlideOver() {
  const state = useState<SlideOverState>('slideOver', () => ({
    isOpen: false,
    entityType: null,
    entitySlug: null,
    tabs: [],
  }))

  function activate(tab: SlideOverTab | undefined, tabs: SlideOverTab[]) {
    state.value = tab
      ? { isOpen: true, entityType: tab.entityType, entitySlug: tab.entitySlug, tabs }
      : { isOpen: false, entityType: null, entitySlug: null, tabs: [] }
  }

  /** Opens the entity in a new tab, or switches to its tab when it is already open. */
  function open(entityType: string, entitySlug: string) {
    const existing = state.value.tabs.find(t => sameTab(t, entityType, entitySlug))
    if (existing) return activate(existing, state.value.tabs)
    const tab = { entityType, entitySlug }
    activate(tab, [...state.value.tabs, tab].slice(-MAX_TABS))
  }

  function select(index: number) {
    activate(state.value.tabs[index], state.value.tabs)
  }

  /** Closes one tab; closing the active one moves to its neighbour, closing the last closes the panel. */
  function closeTab(index: number) {
    const tabs = state.value.tabs.filter((_, i) => i !== index)
    const active = state.value.tabs[index]
    const wasActive = !!active && sameTab(active, state.value.entityType ?? '', state.value.entitySlug ?? '')
    if (!wasActive) return activate(tabs.find(t => sameTab(t, state.value.entityType ?? '', state.value.entitySlug ?? '')), tabs)
    activate(tabs[Math.min(index, tabs.length - 1)], tabs)
  }

  function setTabName(entityType: string, entitySlug: string, name: string) {
    const tab = state.value.tabs.find(t => sameTab(t, entityType, entitySlug))
    if (tab && tab.name !== name) {
      state.value = { ...state.value, tabs: state.value.tabs.map(t => t === tab ? { ...t, name } : t) }
    }
  }

  /** Hides the panel but keeps its tabs, so restore() brings them back. */
  function minimize() {
    state.value = { ...state.value, isOpen: false }
  }

  function restore() {
    if (state.value.tabs.length) state.value = { ...state.value, isOpen: true }
  }

  /** Closes the panel and all its tabs. */
  function close() {
    activate(undefined, [])
  }

  return { state, open, select, closeTab, setTabName, minimize, restore, close }
}
