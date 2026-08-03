<script setup lang="ts">
import { Plus, MoreHorizontal, Swords, X, ShieldHalf } from '@lucide/vue'
import type { Combatant, CombatState } from '~/server/utils/db'

const props = defineProps<{
  state: CombatState | null
  combatants: Combatant[]
}>()

const emit = defineEmits<{
  'start-combat': []
  'end-combat': []
  'add-combatant': [input: { name: string; maxHp: number; currentHp: number; maxStress: number; currentStress: number; armorSlots: number; armorSlotsUsed: number; isPlayer: boolean; evasion: number; thresholdMajor: number; thresholdSevere: number }]
  'update-combatant': [id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'currentStress' | 'armorSlotsUsed' | 'conditions'>>]
  'remove-combatant': [id: number]
  'update-tokens': [updates: { fear?: number; hope?: number; round?: number }]
}>()

const showAddForm = ref(false)
const newName = ref('')
const newMaxHp = ref(20)
const newMaxStress = ref(6)
const newArmorSlots = ref(0)
const newEvasion = ref(0)
const newThresholdMajor = ref(0)
const newThresholdSevere = ref(0)
const newIsPlayer = ref(false)
const menuOpenId = ref<number | null>(null)

function hpPercent(current: number, max: number): number {
  if (max <= 0) return 0
  return Math.max(0, Math.min(100, (current / max) * 100))
}

function hpColor(current: number, max: number): string {
  const pct = hpPercent(current, max)
  if (pct <= 0) return 'var(--red)'
  if (pct < 25) return 'var(--red)'
  if (pct < 50) return 'var(--accent)'
  return 'var(--green)'
}

function stressColor(current: number, max: number): string {
  if (max <= 0) return 'var(--text-muted)'
  const pct = (current / max) * 100
  if (pct >= 100) return 'var(--red)'
  return 'var(--purple)'
}

function submitAddCombatant() {
  if (!newName.value.trim()) return
  emit('add-combatant', {
    name: newName.value.trim(),
    maxHp: newMaxHp.value,
    currentHp: newMaxHp.value,
    maxStress: newMaxStress.value,
    currentStress: 0,
    armorSlots: newArmorSlots.value,
    armorSlotsUsed: 0,
    isPlayer: newIsPlayer.value,
    evasion: newEvasion.value,
    thresholdMajor: newThresholdMajor.value,
    thresholdSevere: newThresholdSevere.value,
  })
  newName.value = ''
  newMaxHp.value = 20
  newMaxStress.value = 6
  newArmorSlots.value = 0
  newEvasion.value = 0
  newThresholdMajor.value = 0
  newThresholdSevere.value = 0
  newIsPlayer.value = false
  showAddForm.value = false
}

function adjustHp(c: Combatant, delta: number) {
  emit('update-combatant', c.id, { currentHp: Math.max(0, c.currentHp + delta) })
}

function adjustStress(c: Combatant, delta: number) {
  emit('update-combatant', c.id, { currentStress: Math.max(0, c.currentStress + delta) })
}

function applyDamage(c: Combatant, tier: 'minor' | 'major' | 'severe') {
  const cost = tier === 'minor' ? 1 : tier === 'major' ? 2 : 3
  emit('update-combatant', c.id, { currentHp: Math.max(0, c.currentHp - cost) })
}

function toggleMenu(id: number) {
  menuOpenId.value = menuOpenId.value === id ? null : id
}

const conditions = ['Hidden', 'Restrained', 'Vulnerable']

function toggleCondition(c: Combatant, condition: string) {
  const current = c.conditions ? c.conditions.split(',').filter(Boolean) : []
  const has = current.includes(condition)
  const updated = has ? current.filter(x => x !== condition) : [...current, condition]
  emit('update-combatant', c.id, { conditions: updated.join(',') })
  menuOpenId.value = null
}

function parseConditions(c: Combatant): string[] {
  return c.conditions ? c.conditions.split(',').filter(Boolean) : []
}

function resetArmor(c: Combatant) {
  emit('update-combatant', c.id, { armorSlotsUsed: 0 })
  menuOpenId.value = null
}

function useArmorSlot(c: Combatant) {
  if (c.armorSlotsUsed < c.armorSlots) {
    emit('update-combatant', c.id, { armorSlotsUsed: c.armorSlotsUsed + 1 })
  }
}
</script>

<template>
  <div class="combat-tracker">
    <div v-if="!state || !state.active" class="combat-start">
      <button class="start-btn" @click="emit('start-combat')">
        <Swords :size="16" />
        Start Combat
      </button>
    </div>

    <template v-else>
      <div class="combat-header">
        <div class="round-info">
          <Swords :size="14" />
          <span>Round {{ state.round }}</span>
          <button class="round-btn" @click="emit('update-tokens', { round: state.round + 1 })">+</button>
        </div>
        <button class="action-btn end-btn" @click="emit('end-combat')">End Combat</button>
      </div>

      <!-- Fear / Hope tracker -->
      <div class="token-tracker">
        <div class="token-group fear-group">
          <span class="token-label">Fear</span>
          <div class="token-controls">
            <button class="token-btn" @click="emit('update-tokens', { fear: Math.max(0, state.fear - 1) })">-</button>
            <span class="token-count fear-count">{{ state.fear }}</span>
            <button class="token-btn" @click="emit('update-tokens', { fear: state.fear + 1 })">+</button>
          </div>
        </div>
        <div class="token-group hope-group">
          <span class="token-label">Hope</span>
          <div class="token-controls">
            <button class="token-btn" @click="emit('update-tokens', { hope: Math.max(0, state.hope - 1) })">-</button>
            <span class="token-count hope-count">{{ state.hope }}</span>
            <button class="token-btn" @click="emit('update-tokens', { hope: state.hope + 1 })">+</button>
          </div>
        </div>
      </div>

      <div class="combatant-list">
        <div
          v-for="c in combatants"
          :key="c.id"
          class="combatant-row"
          :class="{ 'is-down': c.currentHp <= 0 }"
        >
          <div v-if="c.evasion > 0" class="evasion-badge">{{ c.evasion }}</div>

          <div class="combatant-info">
            <div class="combatant-name-row">
              <span class="combatant-name" :class="{ 'name-down': c.currentHp <= 0 }">{{ c.name }}</span>
              <span v-if="c.isPlayer" class="player-badge">Player</span>
            </div>
            <div v-if="parseConditions(c).length" class="condition-tags">
              <span v-for="cond in parseConditions(c)" :key="cond" class="condition-tag">{{ cond }}</span>
            </div>
          </div>

          <div class="health-section">
            <!-- HP bar with +/- -->
            <div class="bar-row">
              <button class="adj-btn" @click="adjustHp(c, -1)">-</button>
              <div class="bar-bg">
                <div class="bar-fill" :style="{ width: hpPercent(c.currentHp, c.maxHp) + '%', background: hpColor(c.currentHp, c.maxHp) }" />
              </div>
              <span class="bar-text">{{ c.currentHp }}/{{ c.maxHp }}</span>
              <button class="adj-btn" @click="adjustHp(c, 1)">+</button>
            </div>
            <!-- Damage threshold buttons -->
            <div v-if="c.thresholdMajor > 0 || c.thresholdSevere > 0" class="dmg-row">
              <button class="dmg-btn" @click="applyDamage(c, 'minor')">Minor</button>
              <span class="dmg-thresh major">{{ c.thresholdMajor }}</span>
              <button class="dmg-btn dmg-major" @click="applyDamage(c, 'major')">Major</button>
              <span class="dmg-thresh severe">{{ c.thresholdSevere }}</span>
              <button class="dmg-btn dmg-severe" @click="applyDamage(c, 'severe')">Severe</button>
            </div>
            <!-- Stress bar with +/- -->
            <div v-if="c.maxStress > 0" class="bar-row stress-bar">
              <button class="adj-btn" @click="adjustStress(c, -1)">-</button>
              <div class="bar-bg">
                <div class="bar-fill" :style="{ width: hpPercent(c.currentStress, c.maxStress) + '%', background: stressColor(c.currentStress, c.maxStress) }" />
              </div>
              <span class="bar-text stress-text">{{ c.currentStress }}/{{ c.maxStress }}</span>
              <button class="adj-btn" @click="adjustStress(c, 1)">+</button>
            </div>
            <!-- Armor pips -->
            <div v-if="c.armorSlots > 0" class="armor-row" @click="useArmorSlot(c)">
              <ShieldHalf :size="11" class="armor-icon" />
              <span
                v-for="i in c.armorSlots"
                :key="i"
                class="armor-pip"
                :class="{ 'armor-used': i <= c.armorSlotsUsed }"
              />
            </div>
          </div>

          <div class="combatant-menu">
            <button class="menu-btn" @click.stop="toggleMenu(c.id)">
              <MoreHorizontal :size="14" />
            </button>
            <div v-if="menuOpenId === c.id" class="menu-dropdown" @click.stop>
              <button v-if="c.armorSlots > 0" class="menu-item" @click="resetArmor(c)">Reset Armor</button>
              <div v-if="c.armorSlots > 0" class="menu-divider" />
              <button
                v-for="cond in conditions"
                :key="cond"
                class="menu-item"
                :class="{ 'menu-item-active': parseConditions(c).includes(cond) }"
                @click="toggleCondition(c, cond)"
              >
                {{ parseConditions(c).includes(cond) ? '- ' : '+ ' }}{{ cond }}
              </button>
              <div class="menu-divider" />
              <button class="menu-item danger" @click="emit('remove-combatant', c.id); menuOpenId = null">Remove</button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="showAddForm" class="add-form">
        <input v-model="newName" class="add-input" placeholder="Name" @keydown.enter="submitAddCombatant" />
        <input v-model.number="newMaxHp" class="add-input add-input-sm" type="number" placeholder="HP" />
        <input v-model.number="newMaxStress" class="add-input add-input-sm" type="number" placeholder="Stress" />
        <input v-model.number="newEvasion" class="add-input add-input-sm" type="number" placeholder="Eva" />
        <input v-model.number="newArmorSlots" class="add-input add-input-sm" type="number" placeholder="Armor" />
        <input v-model.number="newThresholdMajor" class="add-input add-input-sm" type="number" placeholder="Major" />
        <input v-model.number="newThresholdSevere" class="add-input add-input-sm" type="number" placeholder="Severe" />
        <label class="add-checkbox"><input v-model="newIsPlayer" type="checkbox" /> Player</label>
        <button class="add-submit" @click="submitAddCombatant">Add</button>
        <button class="add-cancel" @click="showAddForm = false"><X :size="14" /></button>
      </div>
      <button v-else class="add-btn" @click="showAddForm = true">
        <Plus :size="13" /> Add Combatant
      </button>
    </template>
  </div>
</template>

<style scoped>
.combat-tracker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.combat-start { text-align: center; padding: 20px; }
.start-btn {
  background: none;
  border: none;
  color: var(--accent);
  font-size: 14px;
  padding: 10px 24px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: opacity var(--transition-fast);
}
.start-btn:hover { opacity: 0.8; }

.combat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 8px;
  position: relative;
}
.combat-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.3), transparent 80%);
}
.round-info {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--accent);
}
.round-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  width: 20px;
  height: 20px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.round-btn:hover { color: var(--accent); border-color: var(--accent); }
.action-btn {
  background: none;
  border: none;
  color: var(--accent);
  font-size: 11px;
  padding: 5px 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: opacity var(--transition-fast);
}
.action-btn:hover { opacity: 0.8; }
.end-btn { color: var(--red); }
.end-btn:hover { opacity: 0.8; }

/* Fear / Hope tracker */
.token-tracker {
  display: flex;
  gap: 80px;
  padding: 12px 0;
  justify-content: center;
}
.token-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.token-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  color: var(--text-muted);
}
.token-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.token-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}
.token-btn:hover { border-color: var(--accent); color: var(--accent); }
.token-count {
  font-family: var(--font-display);
  font-size: 22px;
  min-width: 28px;
  text-align: center;
}
.fear-count { color: var(--red); }
.hope-count { color: var(--accent); }

.combatant-list { display: flex; flex-direction: column; gap: 2px; }

.combatant-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  position: relative;
  transition: background var(--transition-fast);
}
.combatant-row:hover { background: rgba(208, 152, 92, 0.04); }
.combatant-row.is-down { opacity: 0.5; }

.evasion-badge {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 500;
  color: var(--accent);
  min-width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(208, 152, 92, 0.3);
  border-radius: var(--radius-sm);
}

.combatant-info { width: 140px; flex-shrink: 0; min-width: 0; }
.combatant-name-row { display: flex; align-items: center; gap: 6px; }
.combatant-name {
  font-size: 13px; color: var(--text-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.name-down { text-decoration: line-through; color: var(--text-muted); }
.player-badge {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
}
.condition-tags { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 3px; }
.condition-tag {
  font-size: 10px;
  color: var(--text-muted);
}

.health-section { display: flex; align-items: center; gap: 12px; flex: 1; flex-wrap: wrap; row-gap: 4px; }
.bar-row { display: flex; align-items: center; gap: 5px; }
.adj-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  width: 18px;
  height: 18px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  opacity: 0.35;
  transition: all var(--transition-fast);
}
.combatant-row:hover .adj-btn { opacity: 1; }
.adj-btn:hover { border-color: var(--accent); color: var(--accent); }
.bar-bg {
  width: 180px;
  height: 8px;
  background: var(--bg-tertiary);
  border-radius: 4px;
  overflow: hidden;
}
.bar-fill { height: 100%; border-radius: 4px; transition: width 0.2s; }
.bar-text { font-size: 11px; color: var(--text-muted); min-width: 45px; }
.stress-bar .bar-bg { width: 80px; height: 5px; }
.stress-text { color: var(--purple); }

.armor-row {
  display: flex;
  align-items: center;
  gap: 3px;
  cursor: pointer;
}
.armor-icon { color: var(--text-muted); }
.armor-pip {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid var(--text-muted);
  transition: all var(--transition-fast);
}
.armor-pip.armor-used {
  background: var(--text-muted);
}

.dmg-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dmg-btn {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 10px;
  padding: 3px 10px;
  border-radius: 3px;
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  transition: all var(--transition-fast);
}
.dmg-btn:hover { border-color: var(--accent); color: var(--accent); }
.dmg-btn.dmg-major { color: var(--purple); border-color: rgba(144, 128, 184, 0.35); }
.dmg-btn.dmg-major:hover { border-color: var(--purple); }
.dmg-btn.dmg-severe { color: var(--red); border-color: rgba(200, 80, 96, 0.35); }
.dmg-btn.dmg-severe:hover { border-color: var(--red); }
.dmg-thresh {
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 500;
  min-width: 18px;
  text-align: center;
  opacity: 0.7;
}
.dmg-thresh.major { color: var(--purple); }
.dmg-thresh.severe { color: var(--red); }

.combatant-menu { position: relative; }
.menu-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px;
  border-radius: var(--radius-sm);
}
.menu-btn:hover { color: var(--text-primary); background: var(--bg-tertiary); }
.menu-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-overlay);
  z-index: 100;
  min-width: 160px;
  max-height: 300px;
  overflow-y: auto;
}
.menu-item {
  display: block;
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 12px;
  padding: 6px 12px;
  cursor: pointer;
}
.menu-item:hover { background: var(--bg-tertiary); color: var(--text-primary); }
.menu-item-active { color: var(--accent); }
.menu-item.danger:hover { color: var(--red); }
.menu-divider { height: 1px; background: var(--border); margin: 2px 0; }

.add-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 5px;
  transition: color var(--transition-fast);
}
.add-btn:hover { color: var(--accent); }

.add-form {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 0;
}
.add-input {
  flex: 1;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 3px;
  color: var(--text-primary);
  font-size: 12px;
  padding: 5px 8px;
  outline: none;
  font-family: inherit;
}
.add-input:focus { border-color: var(--accent); }
.add-input-sm { width: 50px; flex: 0; text-align: center; }
.add-checkbox { font-size: 11px; color: var(--text-muted); white-space: nowrap; display: flex; align-items: center; gap: 3px; }
.add-submit {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 5px 10px;
  border-radius: 3px;
  cursor: pointer;
}
.add-cancel {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
}
</style>
