<script setup lang="ts">
// Fiche d'un lieu telle que le jeu la définit : illustration, nom, rêve, cauchemar, menhir.
// Les textes restent cachés tant qu'on ne les demande pas : ils se lisent à un moment précis du jeu.
import { getGame } from '~/utils/games'
import { gameLinkFromClick, renderGameText } from '~/utils/gameText'
import type { VerseTarget } from '~/utils/journal'
import { useTabletMode } from '~/composables/useTabletMode'

interface GameLocation {
  game: string
  number: number
  name: string
  dream: string | null
  nightmare: string | null
  menhirCost: string | null
  image: string | null
}

const props = defineProps<{ game: string; number: number }>()
// Les noms des personnages de la campagne ressortent dans le texte
const characterNames = useNameHighlights()
// Un statut ou une carte Secret cités portent un repère : détenu par la campagne, ou non
const holdings = useHoldings()
const rich = (text: string | null | undefined) => renderGameText(text, characterNames.value, { links: true, holdings: holdings.value })
// Un renvoi du texte (« allez à l'entrée 734 du Livre des Secrets ») ouvre l'entrée dans une fenêtre
const entry = ref<VerseTarget | null>(null)
function openLink(event: Event) {
  const target = gameLinkFromClick(event)
  if (target) entry.value = target
}

const location = ref<GameLocation | null>(null)
const opened = ref<Record<string, boolean>>({})
const zoomed = ref(false) // illustration affichée en grand
const { tablet } = useTabletMode()
const banner = computed(() => tablet.value && !expanded.value) // tablette : bandeau d'environ 120 px, un toucher déplie la fiche
const expanded = ref(false)
const labels = computed(() => getGame(props.game).labels)

const sections = computed(() => {
  const l = location.value
  if (!l) return []
  return [
    { key: 'menhir', title: `Activer : ${labels.value.menhir}`, text: l.menhirCost, tone: 'emerald' },
    { key: 'dream', title: labels.value.dream, text: l.dream, tone: 'blue' },
    { key: 'nightmare', title: labels.value.nightmare || 'Cauchemar', text: l.nightmare, tone: 'purple' }
  ].filter(s => s.text)
})

const TONES: Record<string, string> = {
  emerald: 'border-emerald-800 bg-emerald-900/20 text-emerald-400',
  blue: 'border-blue-800 bg-blue-900/20 text-blue-400',
  purple: 'border-purple-800 bg-purple-900/20 text-purple-400'
}

async function load() {
  opened.value = {}
  zoomed.value = false
  expanded.value = false
  try {
    location.value = await $fetch<GameLocation>(`/api/game-locations/${props.number}`, { query: { game: props.game } })
  } catch {
    location.value = null // lieu absent du référentiel : on n'affiche rien
  }
}

watch(() => [props.game, props.number], load, { immediate: true })
</script>

<template>
  <!-- Tablette : bandeau compact (vignette, numéro, nom) pour laisser le texte et les choix à l'écran -->
  <div v-if="location && banner" class="mb-3 bg-stone-800/60 border border-stone-700 rounded-xl overflow-hidden flex items-center gap-3 min-h-[88px]">
    <img v-if="location.image" :src="`/content/${location.image}.jpg`" :alt="`Illustration du lieu ${location.number}`" loading="lazy" class="h-[88px] w-28 flex-shrink-0 object-cover" />
    <div class="flex-1 min-w-0 py-2">
      <p class="text-xs uppercase tracking-wide text-stone-400">Lieu {{ location.number }}</p>
      <h2 class="text-lg font-bold text-white truncate">{{ location.name }}</h2>
    </div>
    <button type="button" class="min-h-[44px] px-4 mr-3 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm" :aria-expanded="false" @click="expanded = true">▸ Agrandir la fiche</button>
  </div>
  <div v-else-if="location" class="mb-6 bg-stone-800/60 border border-stone-700 rounded-xl overflow-hidden md:flex">
    <button
        v-if="location.image"
        type="button"
        class="block w-full md:w-64 md:flex-shrink-0 cursor-zoom-in"
        title="Agrandir l'illustration"
        @click="zoomed = true"
    >
      <img
          :src="`/content/${location.image}.jpg`"
          :alt="`Illustration du lieu ${location.number}`"
          loading="lazy"
          class="w-full h-56 md:h-full object-cover"
      />
    </button>
    <LocationImageModal
        v-if="zoomed && location.image"
        :number="location.number"
        :name="location.name"
        :image="location.image"
        @close="zoomed = false"
    />
    <div class="p-4 flex-1 min-w-0">
      <div class="flex items-start justify-between gap-2">
        <div>
          <p class="text-xs uppercase tracking-wide text-stone-400">Lieu {{ location.number }}</p>
          <h2 class="text-xl font-bold text-white mb-3">{{ location.name }}</h2>
        </div>
        <button v-if="tablet" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm" :aria-expanded="true" @click="expanded = false">▾ Réduire</button>
      </div>
      <p v-if="!sections.length" class="text-sm text-stone-400">Ni menhir ni rêve dans ce lieu.</p>
      <div v-for="s in sections" :key="s.key" class="mb-2 border rounded-lg" :class="TONES[s.tone]">
        <button
            type="button"
            class="w-full min-h-[44px] px-3 flex items-center justify-between text-left font-semibold"
            :aria-expanded="!!opened[s.key]"
            @click="opened[s.key] = !opened[s.key]"
        >
          <span>{{ s.title }}</span>
          <span class="text-sm font-normal">{{ opened[s.key] ? 'Masquer' : 'Lire' }}</span>
        </button>
        <!-- eslint-disable-next-line vue/no-v-html : renderGameText échappe tout sauf son propre balisage -->
        <div v-if="opened[s.key]" class="game-text px-3 pb-3 text-stone-200 leading-relaxed" @click="openLink" v-html="rich(s.text)" />
      </div>
    </div>
    <VerseModal v-if="entry" :game="game" :location="number" :start="entry" @close="entry = null" @end="entry = null" />
  </div>
</template>

<style scoped>
.game-text :deep(.game-token) {
  font-weight: 600;
  color: rgb(252 211 77);
}
</style>
