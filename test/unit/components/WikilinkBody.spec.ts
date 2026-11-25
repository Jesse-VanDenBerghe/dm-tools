// @vitest-environment happy-dom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { Marked } from 'marked'
import { markdownTableRenderer } from '~/utils/markdown'
import { compileComponent } from '../../utils/component'

describe('markdown tables', () => {
  let wrapper: VueWrapper
  let style: HTMLStyleElement
  let open: ReturnType<typeof vi.fn>
  let get: ReturnType<typeof vi.fn>

  const glossary = `| Term | Say it | Meaning |
| :--- | :---: | ---: |
| jarl | YARL | **A chieftain.** See [[hall]]. |
| howe | HOW | A burial mound with an \`offering\`. |`

  beforeAll(() => {
    style = document.createElement('style')
    style.textContent = readFileSync('assets/css/markdown.css', 'utf8')
    document.head.appendChild(style)
  })

  beforeEach(async () => {
    open = vi.fn()
    get = vi.fn(async () => ({ entityType: 'location', slug: 'hall' }))
    const component = compileComponent('components/WikilinkBody.vue', {
      useApi: () => ({ get }),
      useSlideOver: () => ({ open }),
    })
    wrapper = mount(component, { props: { text: glossary }, attachTo: document.body })
    await flushPromises()
  })

  afterEach(() => {
    wrapper.unmount()
  })

  afterAll(() => {
    style.remove()
  })

  it('renders glossary headers and rows inside a focusable scrolling container', () => {
    const region = wrapper.get('.markdown-table')
    expect(region.attributes('role')).toBe('region')
    expect(region.attributes('tabindex')).toBe('0')
    expect(region.attributes('aria-label')).toBe('Scrollable table')
    expect(wrapper.findAll('thead th').map(cell => cell.text())).toEqual(['Term', 'Say it', 'Meaning'])
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.findAll('tbody td')).toHaveLength(6)
    expect(getComputedStyle(region.element).overflowX).toBe('auto')
  })

  it('preserves markdown column alignment and cell formatting', () => {
    const headers = wrapper.findAll('thead th')
    expect(getComputedStyle(headers[0]!.element).textAlign).toBe('left')
    expect(getComputedStyle(headers[1]!.element).textAlign).toBe('center')
    expect(getComputedStyle(headers[2]!.element).textAlign).toBe('right')
    expect(wrapper.get('tbody strong').text()).toBe('A chieftain.')
    expect(wrapper.get('tbody code').text()).toBe('offering')
  })

  it('keeps entity references in table cells clickable', async () => {
    expect(get).toHaveBeenCalledWith('/api/vault/resolve/hall')
    await wrapper.get('tbody .wikilink').trigger('click')
    expect(open).toHaveBeenCalledWith('location', 'hall')
  })

  it('supports escaped pipes in wikilink labels inside tables', async () => {
    await wrapper.setProps({ text: '| Place | Description |\n| --- | --- |\n| [[hall\\|The hall]] | A meeting place. |' })
    await flushPromises()
    expect(wrapper.findAll('tbody td')).toHaveLength(2)
    expect(wrapper.get('tbody .wikilink').text()).toBe('The hall')
    await wrapper.get('tbody .wikilink').trigger('click')
    expect(open).toHaveBeenCalledWith('location', 'hall')
  })

  it('wraps multiple tables independently and leaves code examples untouched', async () => {
    await wrapper.setProps({ text: `${glossary}\n\nBetween tables.\n\n${glossary}\n\n\`\`\`md\n| Not | A table |\n| --- | --- |\n\`\`\`` })
    await flushPromises()
    expect(wrapper.findAll('.markdown-table')).toHaveLength(2)
    expect(wrapper.get('pre code').text()).toContain('| Not | A table |')
    expect(wrapper.get('p').text()).toBe('Between tables.')
  })

  it('removes table wrappers when the displayed markdown changes to plain text', async () => {
    await wrapper.setProps({ text: '**A simple note.**' })
    await flushPromises()
    expect(wrapper.find('.markdown-table').exists()).toBe(false)
    expect(wrapper.get('p strong').text()).toBe('A simple note.')
  })

  it('uses the same table renderer in AI markdown without changing line breaks', () => {
    const md = new Marked({ breaks: true, gfm: true, renderer: markdownTableRenderer })
    const rendered = md.parse(`${glossary}\n\nOne line.\nAnother line.`) as string
    const container = document.createElement('div')
    container.className = 'markdown-body'
    container.innerHTML = rendered
    expect(container.querySelectorAll('.markdown-table')).toHaveLength(1)
    expect(container.querySelectorAll('thead th')).toHaveLength(3)
    expect(container.querySelector('p br')).not.toBeNull()
  })
})
