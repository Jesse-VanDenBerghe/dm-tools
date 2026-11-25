import type { SessionFlowBlock } from '~/server/utils/db'

export function useSessionFlow(sessionId: number) {
  const api = useApi()
  const blocks = ref<SessionFlowBlock[]>([])

  async function refresh() {
    blocks.value = await api.get<SessionFlowBlock[]>(`/api/sessions/${sessionId}/flow`)
  }

  async function addBlock(input: { blockType: string; sceneSlug?: string; content?: string; sortOrder?: number }) {
    const sortOrder = input.sortOrder ?? blocks.value.length
    const block = await api.post<SessionFlowBlock>(`/api/sessions/${sessionId}/flow`, { ...input, sortOrder })
    blocks.value.push(block)
    blocks.value.sort((a, b) => a.sortOrder - b.sortOrder)
    return block
  }

  async function insertBlockAfter(afterIndex: number, input: { blockType: string; sceneSlug?: string; content?: string }) {
    const block = await addBlock({ ...input, sortOrder: afterIndex + 1 })
    const orderedIds = [...blocks.value].sort((a, b) => a.sortOrder - b.sortOrder).map(b => b.id)
    await reorder(orderedIds)
    return block
  }

  async function updateBlock(id: number, updates: Record<string, unknown>) {
    await api.put(`/api/sessions/${sessionId}/flow/${id}`, updates)
    const block = blocks.value.find(b => b.id === id)
    if (block) Object.assign(block, updates)
  }

  async function deleteBlock(id: number) {
    await api.del(`/api/sessions/${sessionId}/flow/${id}`)
    blocks.value = blocks.value.filter(b => b.id !== id)
  }

  async function reorder(orderedIds: number[]) {
    await api.put(`/api/sessions/${sessionId}/flow/reorder`, { orderedIds })
    orderedIds.forEach((id, index) => {
      const block = blocks.value.find(b => b.id === id)
      if (block) block.sortOrder = index
    })
    blocks.value.sort((a, b) => a.sortOrder - b.sortOrder)
  }

  async function moveScene(sceneSlug: string, destination: 'unused' | 'scene' | 'backup', beforeBlockId?: number) {
    let block = blocks.value.find(b => b.sceneSlug === sceneSlug && b.blockType !== 'note')
    if (destination === 'unused') {
      if (block) await deleteBlock(block.id)
      return
    }
    if (block && block.id === beforeBlockId) return

    if (beforeBlockId !== undefined && !blocks.value.some(b => b.id === beforeBlockId && b.blockType === destination)) {
      throw new Error('The destination scene is no longer in this column. Refresh the board and try again.')
    }

    if (block) {
      if (block.blockType !== destination) {
        await updateBlock(block.id, { blockType: destination })
      }
    } else {
      block = await addBlock({
        blockType: destination,
        sceneSlug,
        sortOrder: Math.max(-1, ...blocks.value.map(b => b.sortOrder)) + 1,
      })
    }

    const movedBlockId = block.id
    const remaining = blocks.value.filter(b => b.id !== movedBlockId)
    let insertAt = beforeBlockId === undefined
      ? remaining.findLastIndex(b => b.blockType === destination) + 1
      : remaining.findIndex(b => b.id === beforeBlockId)
    if (beforeBlockId === undefined && insertAt === 0) insertAt = remaining.length
    const ids = remaining.map(b => b.id)
    ids.splice(insertAt, 0, movedBlockId)
    if (ids.some((id, index) => id !== blocks.value[index]?.id)) {
      await reorder(ids)
    }
  }

  return { blocks, addBlock, insertBlockAfter, updateBlock, deleteBlock, reorder, moveScene, refresh }
}
