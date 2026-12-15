<script setup lang="ts">
// Jeton Graal / Crâne et dé à six faces, lancés devant tout le monde : le résultat s'affiche en grand
// sur tous les écrans de la campagne. Rien n'est enregistré, rien ne change dans la partie.
// Le résultat est écrit en toutes lettres : on ne le lit pas à la couleur.
import { useCampaignSync } from '~/composables/useCampaignSync'

// display : l'écran ne fait qu'afficher les lancers des autres (écran du groupe, lecture d'un lieu)
const props = defineProps<{ campaignId: number; compact?: boolean; display?: boolean }>()
interface Roll { id: string; kind: 'token' | 'd6'; result: 'grail' | 'skull' | number }

const shown = ref<Roll | null>(null)
const last = ref<Roll | null>(null) // reste affiché en petit une fois le grand résultat refermé
const name = (r: Roll) => (r.kind === 'd6' ? `D6 = ${r.result}` : `jeton = ${r.result === 'grail' ? 'Graal' : 'Crâne'}`)
const error = ref('')
let timer: ReturnType<typeof setTimeout> | null = null
function show(roll: Roll) {
  if (shown.value?.id === roll.id) return
  shown.value = roll
  last.value = roll
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { shown.value = null }, 8000)
}
async function roll(kind: Roll['kind']) {
  error.value = ''
  try {
    show(await $fetch<Roll>(`/api/campaigns/${props.campaignId}/roll`, { method: 'POST', body: { kind } }))
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Le lancer a échoué'
  }
}
const label = computed(() => {
  const r = shown.value
  if (!r) return ''
  return r.kind === 'd6' ? String(r.result) : r.result === 'grail' ? 'GRAAL' : 'CRÂNE'
})

const sync = useCampaignSync(props.campaignId)
onMounted(() => {
  sync.on('roll', data => show(data as Roll))
  sync.connect()
})
onBeforeUnmount(() => {
  sync.disconnect()
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <template v-if="!display">
    <button type="button" class="min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="compact ? 'px-3 text-sm' : 'px-4'" title="Jeton : Graal d'un côté, Crâne de l'autre" @click="roll('token')">Lancer le jeton</button>
    <button type="button" class="min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="compact ? 'px-3 text-sm' : 'px-4'" @click="roll('d6')">Lancer le D6</button>
    <p v-if="last" class="self-center text-sm text-stone-300" role="status">Dernier lancer : {{ name(last) }}</p>
    <p v-if="error" class="w-full text-red-300 text-sm" role="alert">{{ error }}</p>
  </template>
  <Teleport to="body">
    <button
        v-if="shown" type="button"
        class="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/80 text-white"
        aria-live="assertive" @click="shown = null"
    >
      <span class="text-2xl text-stone-300">{{ shown.kind === 'd6' ? 'Dé à six faces' : 'Jeton' }}</span>
      <span class="flex items-center justify-center border-8 border-white bg-stone-800 font-bold" :class="shown.kind === 'd6' ? 'w-56 h-56 rounded-3xl text-[9rem] leading-none' : 'w-72 h-72 rounded-full text-6xl'">
        <span v-if="shown.kind === 'token'" class="flex flex-col items-center gap-2">
          <span class="text-7xl" aria-hidden="true">{{ shown.result === 'grail' ? '🏆' : '💀' }}</span>
          {{ label }}
        </span>
        <template v-else>{{ label }}</template>
      </span>
      <span class="text-sm text-stone-400">Toucher pour fermer</span>
    </button>
  </Teleport>
</template>
