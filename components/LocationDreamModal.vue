<script setup lang="ts">
// Fenêtre ouverte depuis le symbole Rêve d'une carte : le rêve et le cauchemar du lieu.
// Chaque texte reste fermé tant qu'on ne demande pas à le lire.
import { getGame } from '~/utils/games'
import { gameLinkFromClick, renderGameText } from '~/utils/gameText'
import type { VerseTarget } from '~/utils/journal'

const props = defineProps<{ game: string; number: number; name: string }>()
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
const emit = defineEmits<{ close: [] }>()

const labels = computed(() => getGame(props.game).labels)
const texts = ref<{ label: string; text: string }[]>([])
const loading = ref(true)

useEscape(() => emit('close'))

onMounted(async () => {
  try {
    const l = await $fetch<{ dream: string | null; nightmare: string | null }>(`/api/game-locations/${props.number}`, { query: { game: props.game } })
    texts.value = [
      { label: labels.value.dream, text: l.dream },
      { label: labels.value.nightmare, text: l.nightmare }
    ].filter((t): t is { label: string; text: string } => !!t.label && !!t.text)
  } catch {
    texts.value = []
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dream-title"
        @click.self="emit('close')"
    >
      <div class="w-full max-w-2xl max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl">
        <div class="flex items-start justify-between gap-3 mb-3">
          <div>
            <p class="text-sm uppercase tracking-wide text-stone-400">Lieu {{ number }}</p>
            <h2 id="dream-title" class="text-lg font-bold text-amber-400">{{ name }}</h2>
          </div>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white font-semibold" @click="emit('close')">Fermer</button>
        </div>
        <p v-if="loading" class="text-stone-400">Chargement…</p>
        <p v-else-if="!texts.length" class="text-stone-400">Aucun texte connu pour ce lieu. Il se note dans l'administration des cartes Lieu.</p>
        <details v-for="t in texts" :key="t.label" class="mb-2 rounded-lg border border-indigo-800 bg-indigo-900/20">
          <summary class="min-h-[44px] px-3 flex items-center cursor-pointer font-semibold text-indigo-200">{{ t.label }} : lire</summary>
          <div class="game-text px-3 pb-3 text-stone-100 leading-relaxed" @click="openLink" v-html="rich(t.text)" />
        </details>
      </div>
    </div>
    <VerseModal v-if="entry" :game="game" :location="number" :start="entry" @close="entry = null" @end="entry = null" />
  </Teleport>
</template>
