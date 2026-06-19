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

  return { blocks, addBlock, insertBlockAfter, updateBlock, deleteBlock, reorder, refresh }
}
