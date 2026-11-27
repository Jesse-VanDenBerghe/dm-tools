import { ENCOUNTER_ACTION_TYPES, FEATURE_EVENTS, FEATURE_STEP_KINDS, type EncounterAction, type FeaturePredicate, type FeatureStep, type FeatureTrigger, type FeatureValue } from '~/types/encounterActions'

function invalid(field: string): never {
  throw new Error(`Invalid encounter action: ${field}`)
}

function damageExpression(value: string): void {
  const compact = value.replace(/\s+/g, '')
  if (value.length > 256 || !/^(?:(?:[1-9]\d*)?d[1-9]\d*|\d+)(?:[+-](?:(?:[1-9]\d*)?d[1-9]\d*|\d+))*$/i.test(compact)) invalid('damage expression')
  let dice = 0
  for (const term of compact.match(/[+-]?[^+-]+/g)!) {
    const token = term.replace(/^[+-]/, '')
    if (/d/i.test(token)) {
      const [count, sides] = token.toLowerCase().split('d')
      dice += Number(count || 1)
      if (dice > 100 || Number(sides) > 1000) invalid('damage dice bounds')
    } else if (!Number.isSafeInteger(Number(token)) || Number(token) > 1000000) {
      invalid('damage constant bounds')
    }
  }
}

const integerIn = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const MAX_DEPTH = 5
const plainText = (value: unknown, max: number, field: string) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(field)
  return value.trim()
}

function readValue(value: unknown, field: string): FeatureValue {
  if (integerIn(value, -999, 999)) return value as number
  if (typeof value === 'string' && value.trim()) {
    damageExpression(value)
    return value.replace(/\s+/g, '')
  }
  return invalid(`${field} (a number or dice like 2d6+3)`)
}

export function readPredicate(value: unknown, depth = 0): FeaturePredicate {
  if (depth > MAX_DEPTH) invalid('condition nesting')
  if (typeof value === 'string') {
    if (!/^[a-z]+(?::[a-z0-9 _-]+)+$/i.test(value.trim())) invalid(`condition "${value}"`)
    return value.trim().toLowerCase()
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('condition')
  const node = value as Record<string, unknown>
  if ('not' in node) return { not: readPredicate(node.not, depth + 1) }
  for (const key of ['and', 'or'] as const) {
    if (key in node) {
      if (!Array.isArray(node[key]) || !(node[key] as unknown[]).length) invalid(`condition ${key}`)
      return { [key]: (node[key] as unknown[]).map(item => readPredicate(item, depth + 1)) } as FeaturePredicate
    }
  }
  return invalid('condition (use a fact, not, and, or)')
}

const WHO = ['source', 'targets']
function readWho(value: unknown, fallback?: 'source' | 'targets') {
  if (value === undefined && fallback) return fallback
  if (!WHO.includes(value as string)) invalid('who (source or targets)')
  return value as 'source' | 'targets'
}

/** Validates a step tree (saved on a feature, or edited at use time). */
export function readSteps(value: unknown, depth = 0): FeatureStep[] {
  if (value === undefined) return []
  if (depth > MAX_DEPTH) invalid('step nesting')
  if (!Array.isArray(value) || value.length > 30) invalid('steps list')
  return value.map((entry: unknown): FeatureStep => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) invalid('step')
    const step = entry as Record<string, unknown>
    const kind = step.do as FeatureStep['do']
    if (!FEATURE_STEP_KINDS.includes(kind)) invalid(`step "${String(step.do)}"`)
    switch (kind) {
      case 'damage': {
        if (step.type !== undefined && step.type !== 'physical' && step.type !== 'magic') invalid('damage type')
        return { do: kind, who: readWho(step.who, 'targets'), amount: readValue(step.amount, 'damage amount'), ...(step.type ? { type: step.type as 'physical' | 'magic' } : {}) }
      }
      case 'mark': case 'clear':
        if (!['hp', 'stress', 'armor'].includes(step.what as string)) invalid(`${kind} what (hp, stress or armor)`)
        return { do: kind, what: step.what as 'hp' | 'stress' | 'armor', who: readWho(step.who), amount: step.amount === undefined ? 1 : readValue(step.amount, `${kind} amount`) }
      case 'fear': return { do: kind, amount: readValue(step.amount, 'fear amount') }
      case 'condition': {
        const add = step.add === undefined ? undefined : plainText(step.add, 60, 'condition to add')
        const remove = step.remove === undefined ? undefined : plainText(step.remove, 60, 'condition to remove')
        if (!add && !remove) invalid('condition step needs add or remove')
        if ([add, remove].some(c => c?.includes(','))) invalid('condition name')
        return { do: kind, who: readWho(step.who, 'targets'), ...(add ? { add } : {}), ...(remove ? { remove } : {}) }
      }
      case 'summon':
        if (typeof step.slug !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(step.slug)) invalid('summon adversary')
        return { do: kind, slug: step.slug, count: readValue(step.count ?? 1, 'summon count') }
      case 'spotlight': return { do: kind, who: readWho(step.who, 'targets') }
      case 'defeat': return { do: kind, who: readWho(step.who) }
      case 'if': return { do: kind, test: readPredicate(step.test), then: readSteps(step.then ?? [], depth + 1), ...(step.else !== undefined ? { else: readSteps(step.else, depth + 1) } : {}) }
      case 'onHit': case 'onMiss': case 'onSuccess': case 'onFail':
        return { do: kind, then: readSteps(step.then ?? [], depth + 1) }
      case 'choose': {
        if (!Array.isArray(step.options) || step.options.length < 2 || step.options.length > 8) invalid('choose options (2 to 8)')
        return {
          do: kind, prompt: plainText(step.prompt, 300, 'choose prompt'),
          options: step.options.map((option: unknown) => {
            const o = (option && typeof option === 'object' ? option : {}) as Record<string, unknown>
            return { label: plainText(o.label, 100, 'option label'), then: readSteps(o.then ?? [], depth + 1) }
          }),
        }
      }
      case 'ask': return { do: kind, prompt: plainText(step.prompt, 500, 'ask prompt') }
      case 'stop': return { do: kind }
      default: return { do: 'note', text: plainText(step.text, 500, 'note text') }
    }
  })
}

export function readTriggers(value: unknown): FeatureTrigger[] {
  if (!Array.isArray(value) || value.length > 8) invalid('when list')
  return value.map((entry: unknown) => {
    const t = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    if (!FEATURE_EVENTS.includes(t.on as FeatureTrigger['on'])) invalid(`when event "${String(t.on)}"`)
    if (t.who !== undefined && !['self', 'ally', 'enemy', 'any'].includes(t.who as string)) invalid('when who')
    return { on: t.on as FeatureTrigger['on'], who: (t.who as FeatureTrigger['who']) ?? 'self', ...(t.if !== undefined ? { if: readPredicate(t.if) } : {}) }
  })
}

/** Every choose step with a stable path ('2', '0.then.1', '1.options.0.then.0'); choices are keyed by it. */
export function choosePaths(steps: FeatureStep[], parent = ''): Array<{ path: string; step: Extract<FeatureStep, { do: 'choose' }> }> {
  return steps.flatMap((step, index) => {
    const path = parent ? `${parent}.${index}` : String(index)
    if (step.do === 'choose') return [{ path, step }, ...step.options.flatMap((o, k) => choosePaths(o.then, `${path}.options.${k}.then`))]
    if (step.do === 'if') return [...choosePaths(step.then, `${path}.then`), ...choosePaths(step.else ?? [], `${path}.else`)]
    if ('then' in step) return choosePaths(step.then, `${path}.then`)
    return []
  })
}

const predicateUsesTarget = (p: FeaturePredicate): boolean => typeof p === 'string'
  ? p.startsWith('target:')
  : 'not' in p ? predicateUsesTarget(p.not) : ('and' in p ? p.and : p.or).some(predicateUsesTarget)

/** True when some step acts on, tests or branches on the targets. */
export function stepsUseTargets(steps: FeatureStep[]): boolean {
  return steps.some(step => {
    switch (step.do) {
      case 'damage': case 'condition': case 'spotlight': return (step.who ?? 'targets') === 'targets'
      case 'mark': case 'clear': case 'defeat': return step.who === 'targets'
      case 'onSuccess': case 'onFail': return true
      case 'if': return predicateUsesTarget(step.test) || stepsUseTargets(step.then) || stepsUseTargets(step.else ?? [])
      case 'choose': return step.options.some(o => stepsUseTargets(o.then))
      case 'onHit': case 'onMiss': return stepsUseTargets(step.then)
      default: return false
    }
  })
}

/** True when any branch depends on a reaction-roll result. */
export function hasCheckBranch(steps: FeatureStep[]): boolean {
  return steps.some(step => step.do === 'onSuccess' || step.do === 'onFail'
    || (step.do === 'choose' ? step.options.some(o => hasCheckBranch(o.then))
      : step.do === 'if' ? hasCheckBranch(step.then) || hasCheckBranch(step.else ?? [])
        : 'then' in step && hasCheckBranch(step.then)))
}

export function evalPredicate(predicate: FeaturePredicate, facts: Set<string>): boolean {
  if (typeof predicate === 'string') return facts.has(predicate)
  if ('not' in predicate) return !evalPredicate(predicate.not, facts)
  if ('and' in predicate) return predicate.and.every(p => evalPredicate(p, facts))
  return predicate.or.some(p => evalPredicate(p, facts))
}

/** Facts about a combatant, prefixed 'source' or 'target'. */
/** A feature that reacts to this creature's own defeat ("When X is defeated…") still works once it is down. */
export function actsWhileDown(action: Pick<EncounterAction, 'when'>): boolean {
  return !!action.when?.some(t => t.on === 'defeated' && (t.who ?? 'self') === 'self')
}

export function combatantFacts(prefix: 'source' | 'target', c: { isPlayer: boolean; conditions: string; currentHp: number; maxHp?: number; currentStress: number; maxStress: number }): string[] {
  const facts = [`${prefix}:${c.isPlayer ? 'pc' : 'adversary'}`]
  for (const condition of (c.conditions ?? '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean)) facts.push(`${prefix}:condition:${condition}`)
  if (c.maxHp && c.maxHp - c.currentHp >= c.maxHp / 2) facts.push(`${prefix}:hp:half`)
  if (c.maxHp && c.currentHp < c.maxHp) facts.push(`${prefix}:hp:marked`)
  if (c.currentHp <= 0) facts.push(`${prefix}:down`)
  if (c.maxStress > 0 && c.currentStress >= c.maxStress) facts.push(`${prefix}:stress:full`)
  return facts
}

// ---- plain-English wording (stat block, editor preview, dialog, timeline) ----

const FACT_WORDS: Record<string, string> = {
  pc: 'a PC', adversary: 'an adversary', 'hp:half': 'at half HP or less', 'hp:marked': 'already hit (has marked HP)', 'stress:full': 'out of Stress', down: 'down',
}
export function describePredicate(p: FeaturePredicate, negate = false): string {
  if (typeof p === 'string') {
    const [subject, ...rest] = p.split(':')
    const tail = rest.join(':')
    const is = negate ? 'is not' : 'is'
    if (subject === 'event' && rest[0] === 'severity') return `the damage ${is} ${rest[1]}`
    const who = subject === 'source' ? 'this adversary' : subject === 'target' ? 'the target' : subject
    if (rest[0] === 'condition') return `${who} ${is} ${rest.slice(1).join(':').replace(/^./, c => c.toUpperCase())}`
    if (tail === 'hp:marked') return `${who} ${negate ? 'has not been hit yet' : 'has already been hit'}`
    return `${who} ${is} ${FACT_WORDS[tail] ?? tail}`
  }
  if ('not' in p) return typeof p.not === 'string' ? describePredicate(p.not, !negate) : `not (${describePredicate(p.not)})`
  if ('and' in p) return p.and.map(item => describePredicate(item)).join(' and ')
  return p.or.map(item => describePredicate(item)).join(' or ')
}

const EVENT_WORDS: Record<FeatureTrigger['on'], string> = {
  'attack.declared': 'is about to attack', 'attack.hit': 'hits with an attack', 'attack.missed': 'misses an attack', 'damage.dealt': 'takes damage',
  'hp.marked': 'marks HP', 'stress.marked': 'marks Stress', 'condition.gained': 'gains a condition', defeated: 'is defeated',
}
export function describeTrigger(t: FeatureTrigger): string {
  const who = { self: 'this adversary', ally: 'another adversary', enemy: 'a PC', any: 'anyone' }[t.who ?? 'self']
  // damage.dealt and the marks describe what happens to the target of the event
  const subject = ['damage.dealt', 'hp.marked', 'stress.marked', 'condition.gained', 'defeated'].includes(t.on)
    ? (t.who === 'self' || !t.who ? 'this adversary' : who) : who
  return `${subject} ${EVENT_WORDS[t.on]}${t.if ? `, if ${describePredicate(t.if)}` : ''}`
}

const titleSlug = (slug: string) => slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-')

/** One line per step; nested branches are indented by two spaces per level. */
/** names.targets is how to say who the targets are: a PC's name, 'The target' or (default) 'Each target'. */
export function describeSteps(steps: FeatureStep[], names: { source?: string; targets?: string } = {}, depth = 0): string[] {
  const pad = '  '.repeat(depth)
  const who = (w?: string) => (w === 'source' ? (names.source ?? 'This adversary') : (names.targets ?? 'Each target'))
  return steps.flatMap((step): string[] => {
    switch (step.do) {
      case 'damage': return [`${pad}${who(step.who)} takes ${step.amount}${step.type ? ` ${step.type}` : ''} damage`]
      case 'mark': case 'clear': {
        const what = { hp: 'HP', stress: 'Stress', armor: 'Armor Slot' }[step.what]
        return [`${pad}${who(step.who)} ${step.do === 'mark' ? 'marks' : 'clears'} ${step.amount ?? 1} ${what}`]
      }
      case 'fear': return [`${pad}${typeof step.amount === 'number' && step.amount < 0 ? `Spend ${-step.amount}` : `Gain ${step.amount}`} Fear`]
      case 'condition': return [`${pad}${who(step.who)} ${[step.add && `becomes ${step.add}`, step.remove && `loses ${step.remove}`].filter(Boolean).join(' and ')}`]
      case 'summon': return [`${pad}${step.count} ${titleSlug(step.slug)}${step.count === 1 ? ' joins' : 's join'} the fight`]
      case 'spotlight': return [`${pad}Spotlight ${step.who === 'source' ? (names.source ?? 'this adversary') : 'the targets'}`]
      case 'defeat': return [`${pad}${who(step.who)} is defeated`]
      case 'if': return [`${pad}If ${describePredicate(step.test)}:`, ...describeSteps(step.then, names, depth + 1),
        ...(step.else?.length ? [`${pad}Otherwise:`, ...describeSteps(step.else, names, depth + 1)] : [])]
      case 'onHit': case 'onMiss': case 'onSuccess': case 'onFail': {
        const label = { onHit: 'On a hit', onMiss: 'On a miss', onSuccess: 'On a success', onFail: 'On a failure' }[step.do]
        return [`${pad}${label}:`, ...describeSteps(step.then, names, depth + 1)]
      }
      case 'choose': return [`${pad}Choose: ${step.prompt}`, ...step.options.flatMap(o => [`${pad}  ${o.label}:`, ...describeSteps(o.then, names, depth + 2)])]
      case 'ask': return [`${pad}Remember: ${step.prompt}`]
      case 'stop': return [`${pad}The attack does not happen`]
      default: return [`${pad}${step.text}`]
    }
  })
}

/** The whole feature as readable lines: when, if, cost, targets, roll, then the steps. */
export function describeFeature(action: EncounterAction, names: { source?: string; targets?: string } = {}): string[] {
  const single = action.targets ? action.targets.pick === 'one' : action.type === 'attack'
  const targets = names.targets ?? (single ? 'The target' : 'Each target')
  const lines: string[] = []
  // an attack's own roll and damage come first, so an extra damage step reads as extra, not as the attack
  if (action.type === 'attack' && action.damage) lines.push(`Attack: ${(action.modifier ?? 0) >= 0 ? '+' : ''}${action.modifier ?? 0} to hit, ${action.damage}${action.damageType ? ` ${action.damageType}` : ''} damage on a hit`)
  if (action.when?.length) lines.push(`When ${action.when.map(describeTrigger).join(', or when ')}`)
  if (action.uses) lines.push(action.uses.max === 1 ? 'Once per fight' : `${action.uses.max} times per fight`)
  if (action.if) lines.push(`Only if ${describePredicate(action.if)}`)
  const costs = [action.cost?.stress && `mark ${action.cost.stress} Stress`, action.cost?.hp && `mark ${action.cost.hp} HP`].filter(Boolean)
  if (costs.length) lines.push(`Cost: ${costs.join(', ')}`)
  const t = action.targets
  if (t && t.pick !== 'none') {
    const [one, many] = { pc: ['PC', 'PCs'], adversary: ['adversary', 'adversaries'], any: ['creature', 'creatures'] }[t.side ?? 'any']
    const amount = t.pick === 'one' ? `one ${one}` : t.pick === 'all' ? `all ${many}` : t.count ? `up to ${t.count} ${many}` : `any number of ${many}`
    lines.push(`Targets: ${amount}${t.range ? ` within ${t.range}` : ''}`)
  }
  if (action.check) lines.push(`${targets} makes a ${action.check.trait} reaction roll${action.check.difficulty ? ` (${action.check.difficulty})` : ''}`)
  return [...lines, ...describeSteps(action.steps ?? [], { ...names, targets })]
}

/** Normalizes saved actions without converting invalid library data into missing actions. */
export function readEncounterActions(data: Record<string, unknown>): EncounterAction[] {
  if (data.actions === undefined) return []
  if (!Array.isArray(data.actions) || data.actions.length > 100) invalid('actions array')
  const ids = new Set<string>()
  return data.actions.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) invalid('action object')
    const action = entry as Record<string, unknown>
    const text = (field: string, max: number, nonempty = false): string => {
      const value = action[field]
      if (typeof value !== 'string' || value.length > max || (nonempty && !value.trim())) invalid(field)
      return value
    }
    const id = text('id', 100, true)
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id) || id === 'standard' || ids.has(id)) invalid('unique safe id (standard is reserved)')
    ids.add(id)
    const type = action.type as EncounterAction['type']
    if (!ENCOUNTER_ACTION_TYPES.includes(type)) invalid('type')
    const fearCost = action.fearCost === undefined ? 1 : action.fearCost
    if (typeof fearCost !== 'number' || !Number.isInteger(fearCost) || fearCost < 0 || fearCost > 12) invalid('fearCost (0-12)')
    const normalized: EncounterAction = { id, type, name: text('name', 200, true), fearCost, description: text('description', 20000), trigger: text('trigger', 2000) }
    if (action.modifier !== undefined || type === 'attack') {
      if (typeof action.modifier !== 'number' || !Number.isInteger(action.modifier) || Math.abs(action.modifier) > 100) invalid('modifier (-100 to 100)')
      normalized.modifier = action.modifier
    }
    if (action.damage !== undefined || type === 'attack') {
      normalized.damage = text('damage', 256, true)
      damageExpression(normalized.damage)
    }
    if (action.damageType !== undefined || type === 'attack') {
      if (action.damageType !== 'physical' && action.damageType !== 'magic') invalid('damageType')
      normalized.damageType = action.damageType
    }
    if (action.range !== undefined) normalized.range = text('range', 200)
    if (action.when !== undefined) {
      const when = readTriggers(action.when)
      if (when.length) normalized.when = when
    }
    if (action.if !== undefined) normalized.if = readPredicate(action.if)
    if (action.cost !== undefined) {
      const cost = (action.cost && typeof action.cost === 'object' ? action.cost : invalid('cost')) as Record<string, unknown>
      const stress = cost.stress ?? 0
      const hp = cost.hp ?? 0
      if (!integerIn(stress, 0, 12) || !integerIn(hp, 0, 12)) invalid('cost (Stress and HP 0-12)')
      if (stress || hp) normalized.cost = { ...(stress ? { stress: stress as number } : {}), ...(hp ? { hp: hp as number } : {}) }
    }
    if (action.targets !== undefined) {
      const t = (action.targets && typeof action.targets === 'object' ? action.targets : invalid('targets')) as Record<string, unknown>
      if (!['none', 'one', 'many', 'all'].includes(t.pick as string)) invalid('targets pick')
      if (t.side !== undefined && !['pc', 'adversary', 'any'].includes(t.side as string)) invalid('targets side')
      if (t.count !== undefined && !integerIn(t.count, 1, 30)) invalid('targets count')
      normalized.targets = { pick: t.pick as 'none', ...(t.side ? { side: t.side as 'pc' } : {}), ...(t.count ? { count: t.count as number } : {}), ...(t.range !== undefined ? { range: plainText(t.range, 60, 'targets range') } : {}) }
    }
    if (action.check !== undefined) {
      const c = (action.check && typeof action.check === 'object' ? action.check : invalid('check')) as Record<string, unknown>
      if (c.difficulty !== undefined && !integerIn(c.difficulty, 1, 40)) invalid('check difficulty')
      normalized.check = { trait: plainText(c.trait, 40, 'check trait'), ...(c.difficulty ? { difficulty: c.difficulty as number } : {}) }
    }
    if (action.uses !== undefined) {
      const uses = (action.uses && typeof action.uses === 'object' ? action.uses : invalid('uses')) as Record<string, unknown>
      if (!integerIn(uses.max, 1, 20) || (uses.per ?? 'combat') !== 'combat') invalid('uses (1-20 per fight)')
      normalized.uses = { max: uses.max as number, per: 'combat' }
    }
    if (action.steps !== undefined) {
      const steps = readSteps(action.steps)
      if (steps.length) normalized.steps = steps
    }
    return normalized
  })
}
