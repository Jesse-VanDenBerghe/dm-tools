import { describe, it, expect } from 'vitest'
import { loadTemplate, listTemplates, populateTemplate } from '~/server/utils/promptTemplates'
import { join } from 'path'

const PROMPTS_DIR = join(__dirname, '..', '..', '..', 'server', 'prompts')

describe('Prompt Templates', () => {
  it('loads a template by id', () => {
    const tpl = loadTemplate('freeform', PROMPTS_DIR)
    expect(tpl.meta.name).toBe('Freeform')
    expect(tpl.body).toContain('You are a tabletop RPG')
  })

  it('lists all templates', () => {
    const templates = listTemplates(PROMPTS_DIR)
    expect(templates.length).toBeGreaterThanOrEqual(4)
    expect(templates.find(t => t.id === 'freeform')).toBeDefined()
    expect(templates.find(t => t.id === 'generate-npc')).toBeDefined()
  })

  it('populates template variables', () => {
    const tpl = loadTemplate('generate-npc', PROMPTS_DIR)
    const populated = populateTemplate(tpl.body, {
      campaign_name: 'Curse of Strahd',
      user_input: 'A mysterious elf in the tavern',
    })
    expect(populated).toContain('Curse of Strahd')
    expect(populated).toContain('A mysterious elf in the tavern')
    expect(populated).not.toContain('{{campaign_name}}')
  })
})
