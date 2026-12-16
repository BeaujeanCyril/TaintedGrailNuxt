<script setup lang="ts">
// Tient « Fin de partie de chapitre » pour une page de campagne : il connaît le chapitre et la partie en cours,
// les affiche en permanence (bar), et ouvre la fenêtre quand on la demande — par son bouton, ou par le bouton
// ajouté dans un texte après une carte de chapitre citée. Ce dernier est écouté ici, pour toute la page :
// en phase de capture, car il peut se trouver à l'intérieur d'un bouton de choix qu'il ne doit pas déclencher.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { chapterMoveFromEvent } from '~/utils/gameText'
import { getGame, chapterPlace } from '~/utils/games'

const props = defineProps<{ campaignId: number; bar?: boolean; inline?: boolean }>()
const { request, open, close } = useChapterMove()
const campaign = ref<any | null>(null)
const showEnd = ref(false)
const game = computed(() => getGame(campaign.value?.game))

const load = () => $fetch(`/api/campaigns/${props.campaignId}`)
  .then((row) => { campaign.value = row })
  .catch(e => console.error('Erreur chargement campagne:', e))

function onMove(event: Event) {
  if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return
  const target = chapterMoveFromEvent(event)
  if (!target) return
  event.preventDefault()
  event.stopPropagation()
  open(target)
}

let sync: ReturnType<typeof useCampaignSync> | null = null
onMounted(() => {
  close()
  if (isNaN(props.campaignId)) return
  load()
  sync = useCampaignSync(props.campaignId)
  ;['reconnected', 'campaign.updated', 'chapter.updated', 'save.restored'].forEach(t => sync!.on(t, load))
  sync.connect()
  document.addEventListener('click', onMove, true)
  document.addEventListener('keydown', onMove, true)
})
onUnmounted(() => {
  sync?.disconnect()
  document.removeEventListener('click', onMove, true)
  document.removeEventListener('keydown', onMove, true)
  close()
})
</script>

<template>
  <div v-if="bar && campaign && game.chapters.length" :class="inline ? 'flex flex-wrap items-center gap-2 flex-1 min-w-0 justify-between' : 'mb-4 px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-stone-800/60 border border-stone-700 rounded-xl'">
    <p class="text-stone-200 text-sm">Vous jouez : <strong class="text-white">{{ chapterPlace(campaign.currentChapter, campaign.chapterPart) }}</strong></p>
    <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg font-semibold" @click="open()">Fin de partie de chapitre</button>
  </div>
  <ChapterPartModal
      v-if="request && campaign && !showEnd" :campaign="campaign" :target="request.target"
      @close="close" @done="close(); load()" @chapter="showEnd = true"
  />
  <EndChapterModal v-if="showEnd && campaign" :campaign="campaign" @close="showEnd = false; close()" @done="showEnd = false; close(); load()" />
</template>
