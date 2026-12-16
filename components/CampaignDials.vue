<script setup lang="ts">
// Cadrans posés sur la table (livret p. 8 et 11) : ceux de Temps baissent seuls à l'aube et
// disparaissent quand ils ne peuvent plus baisser ; ceux de Quête ne bougent que sur ordre du jeu.
// Le type est écrit en toutes lettres : on ne le distingue pas à la couleur.
interface Dial { id: number; kind: string; label: string; value: number; locationNumber: number | null }

const props = defineProps<{ campaignId: number; dials: Dial[]; flat?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const form = ref({ kind: 'time', label: '', value: 3 })
const error = ref('')

async function call(action: () => Promise<unknown>) {
  error.value = ''
  try {
    await action()
    emit('changed')
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? "L'opération a échoué"
  }
}
const base = computed(() => `/api/campaigns/${props.campaignId}/dials`)
function add() {
  return call(async () => {
    await $fetch(base.value, { method: 'POST', body: { ...form.value } })
    form.value.label = ''
  })
}
const step = (d: Dial, delta: number) => d.value + delta >= 0 && call(() => $fetch(`${base.value}/${d.id}`, { method: 'PUT', body: { value: d.value + delta } }))
const { ask } = useConfirm()
const remove = async (d: Dial) => await ask({ title: `Retirer le cadran « ${d.label} » ?`, confirm: 'Retirer le cadran' }) && call(() => $fetch(`${base.value}/${d.id}`, { method: 'DELETE' }))
</script>

<template>
  <details class="w-full" :open="flat || undefined">
    <summary class="min-h-[44px] px-3 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg text-sm cursor-pointer" :class="{ hidden: flat }">Cadrans : {{ dials.length }}</summary>
    <div class="flex flex-col gap-2" :class="{ 'mt-2': !flat }">
      <div v-for="d in dials" :key="d.id" class="p-2 bg-stone-800 border border-stone-600 rounded-lg text-sm">
        <p class="font-semibold">{{ d.label }}</p>
        <p class="text-xs text-stone-400">{{ d.kind === 'time' ? "Temps : baisse à chaque aube" : 'Quête : ne baisse pas tout seul' }}</p>
        <div class="mt-1 flex items-center gap-2">
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Baisser ${d.label}`" @click="step(d, -1)">−</button>
          <strong class="w-8 text-center text-lg">{{ d.value }}</strong>
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Monter ${d.label}`" @click="step(d, 1)">+</button>
          <button type="button" class="ml-auto min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="remove(d)">Retirer</button>
        </div>
      </div>
      <form class="p-2 border border-dashed border-stone-600 rounded-lg flex flex-col gap-2" @submit.prevent="add">
        <input v-model="form.label" type="text" placeholder="Nom du cadran" maxlength="80" class="min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded-lg text-white" />
        <div class="flex gap-2">
          <select v-model="form.kind" class="flex-1 min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg" aria-label="Type de cadran">
            <option value="time">Temps</option>
            <option value="quest">Quête</option>
          </select>
          <input v-model.number="form.value" type="number" min="0" max="20" inputmode="numeric" class="w-20 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-white" aria-label="Valeur" />
        </div>
        <button type="submit" class="min-h-[44px] px-3 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-sm">Poser le cadran</button>
      </form>
      <p v-if="error" class="text-red-300 text-sm" role="alert">{{ error }}</p>
    </div>
  </details>
</template>
