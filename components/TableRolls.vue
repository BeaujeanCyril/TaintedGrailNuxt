<script setup lang="ts">
// Jeton Graal / Crâne et dé à six faces, lancés devant tout le monde : le résultat s'affiche en grand
// sur tous les écrans de la campagne. Rien n'est enregistré, rien ne change dans la partie.
// Le résultat est écrit en toutes lettres : on ne le lit pas à la couleur.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { GUARDIAN_FACE_LABELS, type GuardianFace } from '~/utils/rules/day'
import { TRAITS, type TraitKey } from '~/utils/games'

// display : l'écran ne fait qu'afficher les lancers des autres (écran du groupe, lecture d'un lieu)
// guardianDie : le jeu a des gardiens, le bouton du dé Gardien est proposé
// characters : pour « D6 + caractéristique » (jeux à caractéristiques) ; absent = D6 seul
const props = defineProps<{ campaignId: number; compact?: boolean; display?: boolean; guardianDie?: boolean; characters?: { id: number; characterType: string }[]; icons?: boolean }>()
interface Bonus { trait: string; label: string; value: number; name: string; best: boolean }
// Ce que le journal demande d'ajouter au D6 : aucune caractéristique, ou une, et de qui
const trait = ref<TraitKey | ''>('')
const who = ref<'best' | number>('best')
interface Roll { id: string; kind: 'token' | 'd6' | 'guardian'; result: 'grail' | 'skull' | number | GuardianFace; bonus?: Bonus; total?: number }
const source = (b: Bonus) => `${b.label} de ${b.name}${b.best ? ' (le meilleur)' : ''}`
const face = (r: Roll) => GUARDIAN_FACE_LABELS[r.result as GuardianFace]

const shown = ref<Roll | null>(null)
const last = ref<Roll | null>(null) // reste affiché en petit une fois le grand résultat refermé
const name = (r: Roll) => (r.kind === 'd6' ? (r.bonus ? `D6 ${r.result} + ${r.bonus.value} (${source(r.bonus)}) = ${r.total}` : `D6 = ${r.result}`) : r.kind === 'guardian' ? `dé Gardien = ${face(r).mark} (${face(r).meaning})` : `jeton = ${r.result === 'grail' ? 'Graal' : 'Crâne'}`)
const error = ref('')
// Mode pictogrammes (barre du haut) : le pictogramme du dé ouvre le choix de la caractéristique quand le jeu en a
const rollOpen = ref(false)
function rollD6() { if (props.characters?.length) rollOpen.value = true; else roll('d6') }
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
    const extra = kind === 'd6' && trait.value ? { trait: trait.value, who: who.value } : {}
    show(await $fetch<Roll>(`/api/campaigns/${props.campaignId}/roll`, { method: 'POST', body: { kind, ...extra } }))
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Le lancer a échoué'
  }
}
const label = computed(() => {
  const r = shown.value
  if (!r) return ''
  if (r.kind === 'guardian') return r.result === 'discard' ? '' : face(r).mark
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
  <template v-if="!display && icons">
    <!-- Pictogramme et court libellé ; le nom complet reste dans aria-label et title -->
    <button type="button" class="min-h-[48px] min-w-[72px] px-2 shrink-0 flex flex-col items-center justify-center gap-0 bg-stone-700 hover:bg-stone-600 rounded-lg text-white text-xs font-semibold leading-tight whitespace-nowrap" aria-label="Lancer le jeton" title="Lancer le jeton : Graal d'un côté, Crâne de l'autre" @click="roll('token')"><PictoIcon name="token" small />Jeton</button>
    <button type="button" class="min-h-[48px] min-w-[72px] px-2 shrink-0 flex flex-col items-center justify-center gap-0 bg-stone-700 hover:bg-stone-600 rounded-lg text-white text-xs font-semibold leading-tight whitespace-nowrap" :aria-label="characters?.length ? 'Lancer le D6 (choisir la caractéristique)' : 'Lancer le D6'" title="Lancer le D6" @click="rollD6"><PictoIcon name="d6" small />D6</button>
    <button v-if="guardianDie" type="button" class="min-h-[48px] min-w-[72px] px-2 shrink-0 flex flex-col items-center justify-center gap-0 bg-stone-700 hover:bg-stone-600 rounded-lg text-white text-xs font-semibold leading-tight whitespace-nowrap" aria-label="Lancer le dé Gardien" title="Lancer le dé Gardien : N, E, S, W, X (reste sur place) ou face blanche (disparaît)" @click="roll('guardian')"><PictoIcon name="guardian" small />Dé Gardien</button>
    <p v-if="last" class="sr-only" role="status">Dernier lancer : {{ name(last) }}</p>
    <p v-if="error" class="shrink-0 text-red-300 text-sm" role="alert">{{ error }}</p>
    <Teleport to="body">
      <div v-if="rollOpen" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Lancer le D6" @click.self="rollOpen = false" @keydown.esc="rollOpen = false">
        <div class="w-full max-w-sm bg-stone-800 border border-stone-600 rounded-xl p-4 flex flex-col gap-3 text-white">
          <h2 class="text-lg font-bold text-amber-400">Lancer le D6</h2>
          <select v-model="trait" class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg text-white" aria-label="Caractéristique ajoutée au D6">
            <option value="">D6 seul</option>
            <option v-for="t in TRAITS" :key="t.key" :value="t.key">+ {{ t.label }}</option>
          </select>
          <select v-if="trait" v-model="who" class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg text-white" aria-label="De quel personnage">
            <option value="best">du meilleur</option>
            <option v-for="c in characters" :key="c.id" :value="c.id">de {{ c.characterType }}</option>
          </select>
          <div class="flex gap-2">
            <button type="button" class="flex-1 min-h-[48px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="rollOpen = false">Annuler</button>
            <button type="button" class="flex-1 min-h-[48px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="rollOpen = false; roll('d6')">Lancer le D6{{ trait ? ' + caractéristique' : '' }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </template>
  <template v-else-if="!display">
    <button type="button" class="min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="compact ? 'px-3 text-sm' : 'px-4'" title="Jeton : Graal d'un côté, Crâne de l'autre" @click="roll('token')">Lancer le jeton</button>
    <button type="button" class="min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="compact ? 'px-3 text-sm' : 'px-4'" @click="roll('d6')">Lancer le D6{{ trait ? ' + caractéristique' : '' }}</button>
    <template v-if="characters?.length">
      <select v-model="trait" class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg text-white text-sm" aria-label="Caractéristique ajoutée au D6">
        <option value="">D6 seul</option>
        <option v-for="t in TRAITS" :key="t.key" :value="t.key">+ {{ t.label }}</option>
      </select>
      <select v-if="trait" v-model="who" class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg text-white text-sm" aria-label="De quel personnage">
        <option value="best">du meilleur</option>
        <option v-for="c in characters" :key="c.id" :value="c.id">de {{ c.characterType }}</option>
      </select>
    </template>
    <button v-if="guardianDie" type="button" class="min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="compact ? 'px-3 text-sm' : 'px-4'" title="Dé Gardien : N, E, S, W, X (reste sur place) ou face blanche (disparaît)" @click="roll('guardian')">Lancer le dé Gardien</button>
    <p v-if="last" class="self-center text-sm text-stone-300" role="status">Dernier lancer : {{ name(last) }}</p>
    <p v-if="error" class="w-full text-red-300 text-sm" role="alert">{{ error }}</p>
  </template>
  <Teleport to="body">
    <button
        v-if="shown" type="button"
        class="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/80 text-white"
        aria-live="assertive" @click="shown = null"
    >
      <span class="text-2xl text-stone-300">{{ shown.kind === 'd6' ? 'Dé à six faces' : shown.kind === 'guardian' ? 'Dé Gardien' : 'Jeton' }}</span>
      <span class="flex items-center justify-center border-8 border-white bg-stone-800 font-bold" :class="shown.kind === 'token' ? 'w-72 h-72 rounded-full text-6xl' : 'w-56 h-56 rounded-3xl text-[9rem] leading-none'">
        <span v-if="shown.kind === 'token'" class="flex flex-col items-center gap-2">
          <span class="text-7xl" aria-hidden="true">{{ shown.result === 'grail' ? '🏆' : '💀' }}</span>
          {{ label }}
        </span>
        <template v-else>{{ label }}</template>
      </span>
      <span v-if="shown.bonus" class="text-4xl font-bold text-center px-4">{{ shown.result }} + {{ shown.bonus.value }} = {{ shown.total }}</span>
      <span v-if="shown.bonus" class="text-xl text-stone-300 text-center px-4">{{ source(shown.bonus) }}</span>
      <span v-if="shown.kind === 'guardian'" class="text-3xl font-bold text-center px-4">{{ face(shown).mark }} : {{ face(shown).meaning }}</span>
      <span class="text-sm text-stone-400">Toucher pour fermer</span>
    </button>
  </Teleport>
</template>
