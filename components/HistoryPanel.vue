<script setup lang="ts">
// Historique d'une campagne : chaque action qui a changé un compteur de personnage, la plus récente
// en haut, avec ce qui a changé et de combien. Sert à repérer une erreur, et à l'annuler.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { describeChange, type HistoryChange, type HistoryEvent } from '~/utils/history'

const props = defineProps<{ campaignId: number }>()
const emit = defineEmits<{ changed: []; close: [] }>()
const events = ref<HistoryEvent[]>([])
const loading = ref(true)
const error = ref('')
const note = ref('')
const { ask } = useConfirm()
useEscape(() => emit('close'))

async function load() {
  try {
    events.value = await $fetch<HistoryEvent[]>(`/api/campaigns/${props.campaignId}/history`)
    error.value = ''
  } catch (e: any) {
    error.value = e.data?.statusMessage || "L'historique n'a pas pu être lu"
  } finally {
    loading.value = false
  }
}
// Les changements d'une action, regroupés par personnage
function byCharacter(changes: HistoryChange[]) {
  const groups = new Map<number, { name: string; lines: string[] }>()
  for (const c of changes) {
    if (!groups.has(c.id)) groups.set(c.id, { name: c.name, lines: [] })
    groups.get(c.id)!.lines.push(describeChange(c))
  }
  return [...groups.values()]
}
const time = (iso: string) => new Date(iso).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

async function undo(e: HistoryEvent) {
  if (!await ask({ title: `Annuler « ${e.label} » de ${time(e.createdAt)} ?`, text: 'Chaque compteur reprend l\'écart inverse. Ce qui a changé depuis n\'est pas touché.', confirm: 'Annuler cette action' })) return
  note.value = ''
  try {
    const r = await $fetch<{ skipped: string[] }>(`/api/campaigns/${props.campaignId}/history/${e.id}/undo`, { method: 'POST' })
    if (r.skipped.length) note.value = `Lieu non rétabli : ${r.skipped.join(' ; ')}.`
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
  sync.connect()
})
onBeforeUnmount(() => sync.disconnect())
</script>

<template>
  <SideDrawer title="Historique" @close="emit('close')">
    <p class="text-sm text-stone-300">Ce qui a changé sur les personnages, action par action. La plus récente est en haut.</p>
    <p v-if="error" class="p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm" role="alert">{{ error }}</p>
    <p v-if="note" class="p-2 rounded-lg border border-stone-400 bg-stone-800 text-sm" role="status">{{ note }}</p>
    <p v-if="loading" class="text-stone-300">Chargement…</p>
    <p v-else-if="!events.length" class="text-stone-300">Aucune action enregistrée pour l'instant.</p>
    <ol v-else class="space-y-2">
      <li v-for="e in events" :key="e.id" class="p-3 rounded-lg border" :class="e.undoneAt ? 'border-stone-700 bg-stone-900 text-stone-400' : 'border-stone-600 bg-stone-800'">
        <p class="flex flex-wrap items-baseline justify-between gap-2">
          <strong :class="e.undoneAt ? 'line-through' : 'text-white'">{{ e.label }}</strong>
          <span class="text-xs text-stone-300">{{ time(e.createdAt) }}</span>
        </p>
        <p v-for="g in byCharacter(e.changes)" :key="g.name" class="mt-1 text-sm">
          <span class="font-semibold">{{ g.name }} :</span> {{ g.lines.join(', ') }}
        </p>
        <p v-if="e.undoneAt" class="mt-1 text-xs font-semibold uppercase">Annulée</p>
        <button v-else type="button" class="mt-2 min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" @click="undo(e)">Annuler cette action</button>
      </li>
    </ol>
  </SideDrawer>
</template>
