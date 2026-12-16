<script setup lang="ts">
// Historique d'une campagne : chaque action qui a changé un compteur de personnage, un statut ou une
// carte Secret, la plus récente en haut, avec ce qui a changé et de combien. Sert à repérer une erreur,
// et à l'annuler. Statuts et secrets peuvent être masqués (on les retrouve dans leurs onglets) :
// le choix est propre à l'appareil.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { changeKind, describeChange, type HistoryChange, type HistoryEvent } from '~/utils/history'

interface Scope { chapter: string | null; part: number | null; chapterStart: string | null; partStart: string | null }
const props = defineProps<{ campaignId: number }>()
const emit = defineEmits<{ changed: []; close: [] }>()
const events = ref<HistoryEvent[]>([])
const loading = ref(true)
const error = ref('')
const note = ref('')
const scopeInfo = ref<Scope>({ chapter: null, part: null, chapterStart: null, partStart: null })
const { ask } = useConfirm()
useEscape(() => emit('close'))

async function load() {
  try {
    const [list, bounds] = await Promise.all([
      $fetch<HistoryEvent[]>(`/api/campaigns/${props.campaignId}/history`),
      $fetch<Scope>(`/api/campaigns/${props.campaignId}/history/scope`).catch(() => null)
    ])
    events.value = list
    if (bounds) scopeInfo.value = bounds
    error.value = ''
  } catch (e: any) {
    error.value = e.data?.statusMessage || "L'historique n'a pas pu être lu"
  } finally {
    loading.value = false
  }
}
// Filtre : masquer les statuts, masquer les secrets. Affichés par défaut, pour qu'une erreur se voie.
const HIDE_KEYS = { status: 'tg-history-hide-status', secret: 'tg-history-hide-secret' } as const
const hide = reactive({ status: false, secret: false })
onMounted(() => {
  try {
    hide.status = localStorage.getItem(HIDE_KEYS.status) === '1'
    hide.secret = localStorage.getItem(HIDE_KEYS.secret) === '1'
  } catch {}
})
function setHide(kind: 'status' | 'secret', on: boolean) {
  hide[kind] = on
  try { localStorage.setItem(HIDE_KEYS[kind], on ? '1' : '0') } catch {}
}
// Portée : le chapitre en cours par défaut, ou seulement sa partie en cours, ou tout. Rien n'est supprimé.
type Scope3 = 'chapter' | 'part' | 'all'
const SCOPE_KEY = 'tg-history-scope'
const scope = ref<Scope3>('chapter')
onMounted(() => {
  try { const v = localStorage.getItem(SCOPE_KEY); if (v === 'chapter' || v === 'part' || v === 'all') scope.value = v } catch {}
})
function setScope(v: Scope3) {
  scope.value = v
  try { localStorage.setItem(SCOPE_KEY, v) } catch {}
}
// Borne de la portée choisie ; sans borne connue, tout est affiché plutôt que rien
const scopeStart = computed(() => scope.value === 'chapter' ? scopeInfo.value.chapterStart : scope.value === 'part' ? scopeInfo.value.partStart : null)
const inScope = computed(() => scopeStart.value ? events.value.filter(e => e.createdAt >= scopeStart.value!) : events.value)
const scopeHidden = computed(() => events.value.length - inScope.value.length)
const scopeLabel = computed(() => {
  const i = scopeInfo.value
  if (scope.value === 'all') return 'Tout l\'historique'
  if (scope.value === 'part') return i.chapter && i.part !== null ? `Chapitre ${i.chapter}, partie ${i.part}` : 'Chapitre en cours'
  return i.chapter ? `Chapitre ${i.chapter}` : 'Chapitre en cours'
})
const shown = (c: HistoryChange) => { const k = changeKind(c); return k === 'other' || !hide[k] }
// Une action dont tout est masqué disparaît de la liste ; une action mêlée garde ses autres lignes
const visibleEvents = computed(() => inScope.value
  .map(e => ({ ...e, lines: e.changes.filter(shown) }))
  .filter(e => e.lines.length || !e.changes.length))
const hiddenCount = computed(() => inScope.value.length - visibleEvents.value.length)

// Les changements d'une action, regroupés par personnage, par statut ou par carte
function byCharacter(changes: HistoryChange[]) {
  const groups = new Map<string, { name: string; lines: string[] }>()
  for (const c of changes) {
    const key = `${c.id}|${c.name}`
    if (!groups.has(key)) groups.set(key, { name: c.name, lines: [] })
    groups.get(key)!.lines.push(describeChange(c))
  }
  return [...groups.values()]
}
const time = (iso: string) => new Date(iso).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

async function undo(e: HistoryEvent) {
  const rollOnly = e.changes.length > 0 && e.changes.every(c => c.stat === 'roll')
  if (!await ask({ title: `Annuler « ${e.label} » de ${time(e.createdAt)} ?`, text: rollOnly ? 'Le jet est marqué annulé dans l\'historique ; rien d\'autre ne change dans la partie.' : 'Chaque compteur reprend l\'écart inverse ; une case de statut ou une carte Secret reprend son état d\'avant. Ce qui a changé depuis n\'est pas touché.', confirm: 'Annuler cette action' })) return
  note.value = ''
  try {
    const r = await $fetch<{ skipped: string[] }>(`/api/campaigns/${props.campaignId}/history/${e.id}/undo`, { method: 'POST' })
    if (r.skipped.length) note.value = `Non rétabli : ${r.skipped.join(' ; ')}.`
    emit('changed')
    await load()
  } catch (err: any) {
    error.value = err.data?.statusMessage || "L'action n'a pas pu être annulée"
  }
}

const sync = useCampaignSync(props.campaignId)
onMounted(() => {
  load()
  sync.on('history.updated', () => load())
  sync.on('chapter.updated', () => load())
  sync.connect()
})
onBeforeUnmount(() => sync.disconnect())
</script>

<template>
  <SideDrawer title="Historique" @close="emit('close')">
    <p class="text-sm text-stone-300">Ce qui a changé sur les personnages, les statuts et les cartes Secret, action par action. La plus récente est en haut.</p>
    <fieldset class="p-2 border border-stone-600 rounded-lg">
      <legend class="px-1 text-xs text-stone-300">Période affichée</legend>
      <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Période affichée">
        <button v-for="o in ([{ k: 'chapter', t: 'Chapitre en cours' }, { k: 'part', t: 'Partie en cours' }, { k: 'all', t: 'Tout l\'historique' }] as const)" :key="o.k" type="button" role="radio" :aria-checked="scope === o.k"
          class="min-h-[44px] px-3 rounded-lg border-2 text-sm" :class="scope === o.k ? 'border-white bg-stone-700 text-white font-bold' : 'border-stone-600 text-stone-300'" @click="setScope(o.k)">
          <span v-if="scope === o.k" aria-hidden="true">✓ </span>{{ o.t }}
        </button>
      </div>
      <p class="mt-1 text-sm text-white">Affichage : {{ scopeLabel }}.</p>
      <p v-if="scope !== 'all' && !scopeStart" class="text-xs text-stone-300">Aucune borne trouvée : toute l'activité enregistrée est affichée.</p>
      <p v-if="scopeHidden" class="text-xs text-stone-300">{{ scopeHidden }} action{{ scopeHidden > 1 ? 's' : '' }} plus ancienne{{ scopeHidden > 1 ? 's' : '' }} non affichée{{ scopeHidden > 1 ? 's' : '' }}.
        <button type="button" class="min-h-[44px] px-3 underline text-white" @click="setScope('all')">Voir tout l'historique</button>
      </p>
    </fieldset>
    <fieldset class="p-2 border border-stone-600 rounded-lg">
      <legend class="px-1 text-xs text-stone-300">Alléger la liste</legend>
      <label class="min-h-[44px] flex items-center gap-3 text-sm text-white cursor-pointer">
        <input type="checkbox" class="w-6 h-6" :checked="hide.status" @change="setHide('status', ($event.target as HTMLInputElement).checked)" />
        Masquer les statuts
      </label>
      <label class="min-h-[44px] flex items-center gap-3 text-sm text-white cursor-pointer">
        <input type="checkbox" class="w-6 h-6" :checked="hide.secret" @change="setHide('secret', ($event.target as HTMLInputElement).checked)" />
        Masquer les cartes Secret
      </label>
      <p v-if="hiddenCount" class="text-xs text-stone-300">{{ hiddenCount }} action{{ hiddenCount > 1 ? 's' : '' }} masquée{{ hiddenCount > 1 ? 's' : '' }} par ces filtres.</p>
    </fieldset>
    <p v-if="error" class="p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm" role="alert">{{ error }}</p>
    <p v-if="note" class="p-2 rounded-lg border border-stone-400 bg-stone-800 text-sm" role="status">{{ note }}</p>
    <p v-if="loading" class="text-stone-300">Chargement…</p>
    <p v-else-if="!events.length" class="text-stone-300">Aucune action enregistrée pour l'instant.</p>
    <p v-else-if="!visibleEvents.length" class="text-stone-300">Aucune action à afficher pour cette période et ces filtres.</p>
    <ol v-else class="space-y-2">
      <li v-for="e in visibleEvents" :key="e.id" class="p-3 rounded-lg border" :class="e.undoneAt ? 'border-stone-700 bg-stone-900 text-stone-400' : 'border-stone-600 bg-stone-800'">
        <p class="flex flex-wrap items-baseline justify-between gap-2">
          <strong :class="e.undoneAt ? 'line-through' : 'text-white'">{{ e.label }}</strong>
          <span class="text-xs text-stone-300">{{ time(e.createdAt) }}</span>
        </p>
        <p v-for="g in byCharacter(e.lines)" :key="g.name" class="mt-1 text-sm">
          <span class="font-semibold">{{ g.name }} :</span> {{ g.lines.join(', ') }}
        </p>
        <p v-if="e.undoneAt" class="mt-1 text-xs font-semibold uppercase">Annulée</p>
        <button v-else type="button" class="mt-2 min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" @click="undo(e)">Annuler cette action</button>
      </li>
    </ol>
  </SideDrawer>
</template>
