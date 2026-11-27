import { createError } from 'h3'
import type { Combatant } from './db'
import type { FeatureApplyInput, FeatureEvent, FeatureStep, FeatureValue } from '~/types/encounterActions'
import { resolveDaggerheartDamage, syncStressVulnerableCondition } from './daggerheart'
import { rollCombatDamage } from './combatAttacks'
import { combatantFacts, describePredicate, evalPredicate } from '~/utils/encounterActions'
import type { FeaturePredicate } from '~/types/encounterActions'

function fail(statusCode: number, statusMessage: string): never {
  throw createError({ statusCode, statusMessage })
}

export interface StepTarget { combatant: Combatant; name: string }

export interface StepContext {
  source: Combatant | null
  sourceName: string
  sourceId: number | null
  /** the attack result for attack features; null otherwise */
  hit: boolean | null
  outcomes: NonNullable<FeatureApplyInput['outcomes']>
  choices: NonNullable<FeatureApplyInput['choices']>
  state: Map<number, Combatant>
  fear: { value: number }
  summonName: (slug: string) => string
  summon: (slug: string, count: number) => void
  rollDie: (sides: number) => number
  lines: string[]
  events: FeatureEvent[]
  stopped: { value: boolean }
  reminders: string[]
}

const usesTarget = (p: FeaturePredicate): boolean => typeof p === 'string'
  ? p.startsWith('target:')
  : 'not' in p ? usesTarget(p.not) : ('and' in p ? p.and : p.or).some(usesTarget)

/** Every summon slug anywhere in the tree, so templates can be read before the transaction. */
export function summonSlugs(steps: FeatureStep[]): string[] {
  return steps.flatMap(step => step.do === 'summon' ? [step.slug]
    : step.do === 'choose' ? step.options.flatMap(o => summonSlugs(o.then))
      : step.do === 'if' ? [...summonSlugs(step.then), ...summonSlugs(step.else ?? [])]
        : 'then' in step ? summonSlugs(step.then) : [])
}

function roll(value: FeatureValue, ctx: StepContext): { total: number; text: string } {
  if (typeof value === 'number') return { total: value, text: String(value) }
  const result = rollCombatDamage(value, ctx.rollDie)
  return { total: result.total, text: /d/i.test(value) ? `${result.total} (${value})` : String(result.total) }
}

/** Marks Stress; overflow means some did not fit, which by the core rules marks 1 HP instead (the caller does that). */
export function markStress(c: Combatant, amount: number): { marked: number; overflow: boolean } {
  const marked = Math.min(amount, Math.max(0, c.maxStress - c.currentStress))
  c.currentStress += marked
  c.conditions = syncStressVulnerableCondition(c.conditions, c.currentStress, c.maxStress)
  return { marked, overflow: marked < amount }
}

function emit(ctx: StepContext, name: FeatureEvent['name'], target: Combatant, extra: string[] = []) {
  ctx.events.push({
    name, actorId: target.id, actorIsPlayer: target.isPlayer, sourceId: ctx.sourceId, targetId: target.id,
    facts: [...combatantFacts('target', target), ...extra],
  })
}

/** Runs steps against working copies in ctx.state; one timeline line per change, events collected.
 * On a missed attack the targets are out of reach: only steps under onMiss (inMiss) act on them. */
export function runSteps(steps: FeatureStep[], allTargets: StepTarget[], ctx: StepContext, parent = '', inMiss = false): void {
  const targets = ctx.hit === false && !inMiss ? [] : allTargets
  const working = (c: Combatant) => {
    if (!ctx.state.has(c.id)) ctx.state.set(c.id, { ...c })
    return ctx.state.get(c.id)!
  }
  const subjects = (who: 'source' | 'targets' | undefined): StepTarget[] => who === 'source'
    ? (ctx.source ? [{ combatant: ctx.source, name: ctx.sourceName }] : [])
    : targets
  // returns the HP actually lost; the caller writes its line first, then calls down()
  const loseHp = (c: Combatant, amount: number) => {
    const before = c.currentHp
    c.currentHp = Math.max(0, Math.min(c.maxHp, c.currentHp - amount))
    if (c.currentHp < before) emit(ctx, 'hp.marked', c)
    return { lost: before - c.currentHp, downed: before > 0 && c.currentHp === 0 }
  }
  const down = (c: Combatant, name: string, downed: boolean) => {
    if (!downed) return
    emit(ctx, 'defeated', c) // the "is down" timeline entry is written by the caller for every downed combatant
    void name
  }
  const facts = (target?: Combatant) => new Set([
    ...(ctx.source ? combatantFacts('source', working(ctx.source)) : []),
    ...(target ? combatantFacts('target', working(target)) : []),
  ])

  steps.forEach((step, index) => {
    const path = parent ? `${parent}.${index}` : String(index)
    switch (step.do) {
      case 'damage':
        for (const { combatant, name } of subjects(step.who)) {
          const c = working(combatant)
          const { total, text } = roll(step.amount, ctx)
          const resolution = resolveDaggerheartDamage({ damage: total, thresholdMajor: c.thresholdMajor, thresholdSevere: c.thresholdSevere })
          const { lost, downed } = loseHp(c, resolution.hpLoss)
          ctx.lines.push(`${name} takes ${text}${step.type ? ` ${step.type}` : ''} damage, marks ${lost} HP`)
          emit(ctx, 'damage.dealt', c, [`event:severity:${resolution.tier}`])
          down(c, name, downed)
        }
        break
      case 'mark': case 'clear':
        for (const { combatant, name } of subjects(step.who)) {
          const c = working(combatant)
          const { total } = roll(step.amount ?? 1, ctx)
          const amount = Math.max(0, total)
          if (step.what === 'hp') {
            if (step.do === 'mark') {
              const { lost, downed } = loseHp(c, amount)
              ctx.lines.push(`${name} marks ${lost} HP`)
              down(c, name, downed)
            } else {
              const before = c.currentHp
              c.currentHp = Math.min(c.maxHp, c.currentHp + amount)
              ctx.lines.push(`${name} clears ${c.currentHp - before} HP`)
            }
          } else if (step.what === 'stress') {
            if (step.do === 'mark') {
              const { marked, overflow } = markStress(c, amount)
              if (marked) emit(ctx, 'stress.marked', c)
              const { downed } = overflow ? loseHp(c, 1) : { downed: false }
              ctx.lines.push(marked ? `${name} marks ${marked} Stress${overflow ? ' and 1 HP (Stress full)' : ''}` : `${name} marks 1 HP (Stress full)`)
              down(c, name, downed)
            } else {
              const cleared = Math.min(amount, c.currentStress)
              c.currentStress -= cleared
              c.conditions = syncStressVulnerableCondition(c.conditions, c.currentStress, c.maxStress)
              ctx.lines.push(`${name} clears ${cleared} Stress`)
            }
          } else {
            const before = c.armorSlotsUsed
            c.armorSlotsUsed = step.do === 'mark' ? Math.min(c.armorSlots, before + amount) : Math.max(0, before - amount)
            ctx.lines.push(`${name} ${step.do === 'mark' ? 'marks' : 'clears'} ${Math.abs(c.armorSlotsUsed - before)} Armor Slot`)
          }
        }
        break
      case 'fear': {
        const { total } = roll(step.amount, ctx)
        const next = Math.min(12, ctx.fear.value + total)
        if (next < 0) fail(409, `Not enough Fear to spend ${-total}`)
        ctx.fear.value = next
        ctx.lines.push(total < 0 ? `Spend ${-total} Fear` : `Gain ${total} Fear`)
        break
      }
      case 'condition':
        for (const { combatant, name } of subjects(step.who)) {
          const c = working(combatant)
          let list = c.conditions.split(',').map(v => v.trim()).filter(Boolean)
          if (step.remove && list.includes(step.remove)) {
            list = list.filter(v => v !== step.remove)
            ctx.lines.push(`${name} is no longer ${step.remove}`)
          }
          if (step.add && !list.includes(step.add)) {
            list.push(step.add)
            ctx.lines.push(`${name} is ${step.add}`)
            c.conditions = list.join(',')
            emit(ctx, 'condition.gained', c, [`event:condition:${step.add.toLowerCase()}`])
          }
          c.conditions = list.join(',')
        }
        break
      case 'summon': {
        const count = Math.max(1, Math.min(20, roll(step.count, ctx).total))
        ctx.summon(step.slug, count)
        const name = ctx.summonName(step.slug)
        ctx.lines.push(count === 1 ? `1 ${name} joins the fight` : `${count} ${name}s join the fight`)
        break
      }
      case 'spotlight': {
        const names = subjects(step.who).map(t => t.name)
        if (names.length) ctx.lines.push(`Spotlight: ${names.join(', ')}`)
        break
      }
      case 'defeat':
        for (const { combatant, name } of subjects(step.who)) {
          const c = working(combatant)
          down(c, name, loseHp(c, c.currentHp).downed)
        }
        break
      case 'if':
        if (usesTarget(step.test)) {
          // a test about the target splits the targets; each runs its own branch
          for (const t of targets) runSteps(evalPredicate(step.test, facts(t.combatant)) ? step.then : step.else ?? [], [t], ctx, `${path}.${evalPredicate(step.test, facts(t.combatant)) ? 'then' : 'else'}`, inMiss)
        } else {
          const ok = evalPredicate(step.test, facts())
          if (!ok && !step.else?.length) ctx.lines.push(`Skipped, not true: ${describePredicate(step.test)}`)
          runSteps(ok ? step.then : step.else ?? [], allTargets, ctx, `${path}.${ok ? 'then' : 'else'}`, inMiss)
        }
        break
      case 'onHit': case 'onMiss':
        if (ctx.hit !== null && ctx.hit === (step.do === 'onHit')) runSteps(step.then, allTargets, ctx, `${path}.then`, step.do === 'onMiss')
        break
      case 'onSuccess': case 'onFail': {
        const want = step.do === 'onSuccess' ? 'success' : 'fail'
        const branch = targets.filter(t => ctx.outcomes[String(t.combatant.id)] === want)
        if (branch.length) runSteps(step.then, branch, ctx, `${path}.then`, inMiss)
        break
      }
      case 'choose': {
        const choice = ctx.choices[path]
        const option = typeof choice === 'number' ? step.options[choice] : undefined
        if (!option) fail(400, `Choose an option for: ${step.prompt}`)
        ctx.lines.push(`${step.prompt} ${option.label}`)
        runSteps(option.then, allTargets, ctx, `${path}.options.${choice}.then`, inMiss)
        break
      }
      case 'ask':
        ctx.lines.push(step.prompt) // the timeline records what happened; the reminder itself is shown as a toast
        ctx.reminders.push(step.prompt)
        break
      case 'note':
        ctx.lines.push(step.text)
        break
      case 'stop':
        ctx.stopped.value = true
        ctx.lines.push('The attack does not happen')
        break
    }
  })
}
