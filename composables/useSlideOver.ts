interface SlideOverState {
  isOpen: boolean
  entityType: string | null
  entitySlug: string | null
}

export function useSlideOver() {
  const state = useState<SlideOverState>('slideOver', () => ({
    isOpen: false,
    entityType: null,
    entitySlug: null,
  }))

  function open(entityType: string, entitySlug: string) {
    state.value = { isOpen: true, entityType, entitySlug }
  }

  function close() {
    state.value = { isOpen: false, entityType: null, entitySlug: null }
  }

  return { state, open, close }
}
