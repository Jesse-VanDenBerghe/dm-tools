import { Renderer, type RendererObject } from 'marked'

const defaultRenderer = new Renderer()

export const markdownTableRenderer: RendererObject = {
  table(token) {
    const table = defaultRenderer.table.call(this, token)
    return `<div class="markdown-table" role="region" aria-label="Scrollable table" tabindex="0">${table}</div>\n`
  },
}
