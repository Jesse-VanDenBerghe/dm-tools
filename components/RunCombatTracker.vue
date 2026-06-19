<script setup lang="ts">
import { Plus, MoreHorizontal, Swords, SkipForward, X } from '@lucide/vue'
import type { Combatant, CombatState } from '~/server/utils/db'

const props = defineProps<{
  state: CombatState | null
  combatants: Combatant[]
}>()

const emit = defineEmits<{
  'start-combat': []
  'end-combat': []
  'advance-turn': []
  'add-combatant': [input: { name: string; initiative: number; maxHp: number; currentHp: number; isPlayer: boolean }]
  'update-combatant': [id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative'>>]
  'remove-combatant': [id: number]
}>()

const showAddForm = ref(false)
const newName = ref('')
const newInitiative = ref(10)
const newMaxHp = ref(20)
const newIsPlayer = ref(false)
const editingId = ref<number | null>(null)
const editHp = ref(0)
const menuOpenId = ref<number | null>(null)

function hpPercent(c: Combatant): number {
  if (c.maxHp <= 0) return 0
  return Math.max(0, Math.min(100, (c.currentHp / c.maxHp) * 100))
}

function hpColor(c: Combatant): string {
  const pct = hpPercent(c)
  if (pct <= 0) return 'var(--red)'
  if (pct < 25) return 'var(--red)'
  if (pct < 50) return 'var(--accent)'
  return 'var(--green)'
}

function isCurrentTurn(index: number): boolean {
  return props.state?.active === true && props.state.turnIndex === index
}

function submitAddCombatant() {
  if (!newName.value.trim()) return
  emit('add-combatant', {
    name: newName.value.trim(),
    initiative: newInitiative.value,
    maxHp: newMaxHp.value,
    currentHp: newMaxHp.value,
    isPlayer: newIsPlayer.value,
  })
  newName.value = ''
  newInitiative.value = 10
  newMaxHp.value = 20
  newIsPlayer.value = false
  showAddForm.value = false
}

function startEditHp(c: Combatant) {
  editingId.value = c.id
  editHp.value = c.currentHp
  menuOpenId.value = null
}

function saveHp(id: number) {
  emit('update-combatant', id, { currentHp: editHp.value })
  editingId.value = null
}

function toggleMenu(id: number) {
  menuOpenId.value = menuOpenId.value === id ? null : id
}

const conditions = ['Prone', 'Concentrating', 'Unconscious', 'Frightened', 'Poisoned', 'Restrained', 'Stunned', 'Blinded']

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
        </div>
        <div class="combat-actions">
          <button class="action-btn" @click="emit('advance-turn')">
            <SkipForward :size="14" /> Next Turn
          </button>
          <button class="action-btn end-btn" @click="emit('end-combat')">End Combat</button>
        </div>
      </div>

      <div class="initiative-list">
        <div
          v-for="(c, i) in combatants"
          :key="c.id"
          class="combatant-row"
          :class="{ 'current-turn': isCurrentTurn(i), 'is-down': c.currentHp <= 0 }"
        >
          <span class="init-value">{{ c.initiative }}</span>

          <div class="combatant-info">
            <div class="combatant-name-row">
              <span class="combatant-name" :class="{ 'name-down': c.currentHp <= 0 }">{{ c.name }}</span>
              <span v-if="c.isPlayer" class="player-badge">Player</span>
            </div>
            <div v-if="parseConditions(c).length" class="condition-tags">
              <span v-for="cond in parseConditions(c)" :key="cond" class="condition-tag">{{ cond }}</span>
            </div>
          </div>

          <div class="hp-section">
            <template v-if="editingId === c.id">
              <input
                v-model.number="editHp"
                class="hp-edit-input"
                type="number"
                @keydown.enter="saveHp(c.id)"
                @keydown.escape="editingId = null"
              />
              <span class="hp-max">/ {{ c.maxHp }}</span>
            </template>
            <template v-else>
              <div class="hp-bar-bg" @click="startEditHp(c)">
                <div class="hp-bar-fill" :style="{ width: hpPercent(c) + '%', background: hpColor(c) }" />
              </div>
              <span class="hp-text">{{ c.currentHp }}/{{ c.maxHp }}</span>
            </template>
          </div>

          <div class="combatant-menu">
            <button class="menu-btn" @click.stop="toggleMenu(c.id)">
              <MoreHorizontal :size="14" />
            </button>
            <div v-if="menuOpenId === c.id" class="menu-dropdown" @click.stop>
              <button class="menu-item" @click="startEditHp(c)">Edit HP</button>
              <div class="menu-divider" />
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
        <input v-model.number="newInitiative" class="add-input add-input-sm" type="number" placeholder="Init" />
        <input v-model.number="newMaxHp" class="add-input add-input-sm" type="number" placeholder="HP" />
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
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 14px;
  padding: 10px 24px;
  border-radius: var(--radius-md);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.start-btn:hover { border-color: var(--accent); }

.combat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
.round-info {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--accent);
}
.combat-actions { display: flex; gap: 6px; }
.action-btn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  padding: 5px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.action-btn:hover { border-color: var(--accent); }
.end-btn { color: var(--red); border-color: rgba(200, 80, 96, 0.3); }
.end-btn:hover { border-color: var(--red); }

.initiative-list { display: flex; flex-direction: column; gap: 2px; }

.combatant-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  position: relative;
  transition: background var(--transition-fast);
}
.combatant-row:hover { background: var(--bg-tertiary); }
.combatant-row.current-turn {
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
}
.combatant-row.is-down { opacity: 0.5; }

.init-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
  min-width: 24px;
  text-align: center;
}

.combatant-info { flex: 1; min-width: 0; }
.combatant-name-row { display: flex; align-items: center; gap: 6px; }
.combatant-name { font-size: 13px; color: var(--text-primary); }
.name-down { text-decoration: line-through; color: var(--text-muted); }
.player-badge {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
  background: var(--accent-bg);
  padding: 1px 6px;
  border-radius: 3px;
}
.condition-tags { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 3px; }
.condition-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 3px;
  background: var(--bg-tertiary);
  color: var(--text-muted);
}

.hp-section { display: flex; align-items: center; gap: 6px; min-width: 100px; }
.hp-bar-bg {
  width: 60px;
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: 3px;
  overflow: hidden;
  cursor: pointer;
}
.hp-bar-fill { height: 100%; border-radius: 3px; transition: width 0.2s; }
.hp-text { font-size: 11px; color: var(--text-muted); min-width: 45px; }
.hp-edit-input {
  width: 40px;
  background: var(--bg-tertiary);
  border: 1px solid var(--accent);
  border-radius: 3px;
  color: var(--text-primary);
  font-size: 12px;
  padding: 2px 4px;
  text-align: center;
  outline: none;
}
.hp-max { font-size: 11px; color: var(--text-muted); }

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
  border: 1px dashed var(--border);
  color: var(--text-muted);
  font-size: 12px;
  padding: 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.add-btn:hover { border-color: var(--accent); color: var(--accent); }

.add-form {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg-tertiary);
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
