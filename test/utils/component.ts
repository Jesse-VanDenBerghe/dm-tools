import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import * as Vue from 'vue'
import * as icons from '@lucide/vue'
import ts from 'typescript'
import * as marked from 'marked'
import * as entities from '~/types/entities'
import { markdownTableRenderer } from '~/utils/markdown'
import * as encounter from '~/utils/encounter'
import * as daggerheart from '~/types/daggerheart'
import * as damage from '~/utils/daggerheart'
import * as encounterActions from '~/utils/encounterActions'
import * as featureOffers from '~/utils/featureOffers'
import * as combatLabel from '~/utils/combatLabel'
import * as tokenInitials from '~/utils/tokenInitials'
import * as combatTarget from '~/utils/combatTarget'
import * as mapPoint from '~/utils/mapPoint'
import * as tokenCrop from '~/utils/tokenCrop'
import * as entityList from '~/utils/entityList'
import * as revealOwner from '~/utils/revealOwner'
import * as entityFacts from '~/utils/entityFacts'
import * as artOwner from '~/utils/artOwner'
import * as tokenConditions from '~/utils/tokenConditions'
import * as activeEntityRoute from '~/utils/activeEntityRoute'
import * as beatChange from '~/utils/beatChange'
import * as diff from 'diff'

export function compileComponent(path: string, bindings: Record<string, unknown>): Vue.Component {
  const { descriptor } = parse(readFileSync(path, 'utf8'))
  const compiled = compileScript(descriptor, { id: path, inlineTemplate: true })
  const js = ts.transpileModule(compiled.content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const globals = {
    ref: Vue.ref, computed: Vue.computed, inject: Vue.inject, onMounted: Vue.onMounted,
    onUnmounted: Vue.onUnmounted, onBeforeUnmount: Vue.onBeforeUnmount, nextTick: Vue.nextTick, watch: Vue.watch,
    reactive: Vue.reactive, useId: Vue.useId, provide: Vue.provide, defineOptions: () => {},
    useRoute: () => ({ path: '/', params: {} }),
    ...bindings,
  }
  const module = { exports: {} }
  const modules: Record<string, unknown> = {
    vue: Vue,
    '@lucide/vue': icons,
    marked,
    '~/types/entities': entities,
    '~/utils/markdown': { markdownTableRenderer },
    '~/utils/encounter': encounter,
    '~/types/daggerheart': daggerheart,
    '~/utils/daggerheart': damage,
    '~/utils/encounterActions': encounterActions,
    '~/utils/featureOffers': featureOffers,
    '~/utils/combatLabel': combatLabel,
    '~/utils/tokenInitials': tokenInitials,
    '~/utils/combatTarget': combatTarget,
    '~/utils/mapPoint': mapPoint,
    '~/utils/tokenCrop': tokenCrop,
    '~/utils/entityList': entityList,
    '~/utils/revealOwner': revealOwner,
    '~/utils/entityFacts': entityFacts,
    '~/utils/artOwner': artOwner,
    '~/utils/tokenConditions': tokenConditions,
    '~/utils/activeEntityRoute': activeEntityRoute,
    '~/utils/beatChange': beatChange,
    diff,
  }
  const load = (name: string) => {
    if (name === '~/components/DamageSeverityPicker.vue') return compileComponent('components/DamageSeverityPicker.vue', {})
    if (!(name in modules)) throw new Error(`Unexpected component import: ${name}`)
    return modules[name]
  }
  return new Function('require', 'module', 'exports', ...Object.keys(globals), `${js}\nreturn module.exports.default`)(
    load, module, module.exports, ...Object.values(globals),
  )
}
