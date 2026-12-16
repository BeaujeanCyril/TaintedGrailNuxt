<script setup lang="ts">
// Gain de statut annoncé par le texte du verset : un bouton « Cocher » sous le texte, qui reste affiché tel quel.
// L'appli ne coche rien seule. Une case déjà cochée se dit (« ✓ Coché ») et se décoche d'un geste.
// Chaque coche passe par la route des statuts : l'historique la note et peut l'annuler (utils/rules/statusGains.ts).
import { gainLabel, type StatusGain } from '~/utils/rules/statusGains'

const props = defineProps<{ gains: StatusGain[]; campaignId: number }>()
const holdings = useHoldings()
const busy = ref<number | null>(null)
const failed = ref<number | null>(null)
// Le temps que la synchro rapporte l'état de la campagne : ce qu'on vient d'écrire
const written = ref<Record<number, number[]>>({})
watch(holdings, () => { written.value = {} })
// Un gain que le prérequis de l'issue ne propose plus une fois la case cochée (« si vous n'avez pas la 1re partie… ») reste affiché
// tant qu'on est là : on y lit « Coché » et on peut décocher.
const kept = ref<StatusGain[]>([])
const keyOf = (g: StatusGain) => `${g.statusId}-${g.boxes.join()}`
const shown = computed(() => [...props.gains, ...kept.value.filter(k => !props.gains.some(g => keyOf(g) === keyOf(k)))])

const checkedOf = (g: StatusGain): number[] =>
  written.value[g.statusId] ?? holdings.value?.statuses.find(s => s.id === g.statusId)?.checked ?? []
const state = (g: StatusGain): 'done' | 'todo' => (g.boxes.every(b => checkedOf(g).includes(b)) ? 'done' : 'todo')

async function apply(g: StatusGain, index: number, check: boolean) {
  if (busy.value !== null) return
  busy.value = index
  failed.value = null
  const now = checkedOf(g)
  const next = (check ? [...new Set([...now, ...g.boxes])] : now.filter(b => !g.boxes.includes(b))).sort((a, b) => a - b)
  try {
    await $fetch(`/api/campaigns/${props.campaignId}/statuses/${g.statusId}`, { method: 'PUT', body: { checkedBoxes: next.join(',') } })
    written.value = { ...written.value, [g.statusId]: next }
    if (check) { if (!kept.value.some(k => keyOf(k) === keyOf(g))) kept.value = [...kept.value, g] } else kept.value = kept.value.filter(k => keyOf(k) !== keyOf(g))
  } catch { failed.value = index } finally { busy.value = null }
}
</script>

<template>
  <div v-if="shown.length" class="mt-2 mb-4 space-y-2" data-status-gains>
    <div v-for="(g, i) in shown" :key="keyOf(g)" class="flex flex-wrap items-center gap-2">
      <button
          v-if="state(g) === 'todo'"
          type="button"
          class="min-h-[44px] px-4 rounded-lg border border-amber-500 bg-stone-800 hover:bg-stone-700 text-sm font-semibold text-amber-100 disabled:opacity-60"
          :disabled="busy !== null"
          :title="g.sure ? 'Coche cette partie sur la feuille de statuts de la campagne. Le texte du jeu reste tel quel.' : 'Le texte pose une condition que l\'appli ne peut pas trancher : coche seulement si elle est remplie. Le texte du jeu reste tel quel.'"
          @click="apply(g, i, true)"
      >☐ {{ g.sure ? 'Cocher' : 'Cocher quand même' }} : {{ gainLabel(g) }}</button>
      <template v-else>
        <span class="min-h-[44px] px-4 inline-flex items-center rounded-lg border-2 border-solid border-stone-300 bg-black/30 text-sm font-semibold text-stone-100">✓ Coché : {{ gainLabel(g) }}</span>
        <button
            type="button"
            class="min-h-[44px] px-3 rounded-lg border border-stone-500 bg-stone-700 hover:bg-stone-600 text-sm disabled:opacity-60"
            :disabled="busy !== null"
            title="Décoche cette partie ; l'historique le garde"
            @click="apply(g, i, false)"
        >Décocher</button>
      </template>
      <span v-if="failed === i" role="alert" class="text-sm text-red-200">Échec : le statut n'a pas été modifié.</span>
    </div>
  </div>
</template>
