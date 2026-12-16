<script setup lang="ts">
// Plein écran du navigateur : la barre se replie d'elle-même et se superpose au plateau ; sinon elle est toujours
// visible et le plateau comme les fiches lui laissent sa place
const { fullscreen } = useFullscreen()
// Espace Exploration : la partie en cours. Le plateau n'y montre que les lieux éclairés par un
// menhir actif (dans les jeux qui ont la règle du Wyrd), puis l'accès direct à un lieu par son numéro.
import { getGame, resolveLocation } from '~/utils/games'
import { useBoardData } from '~/composables/useBoardData'
import { useTabletMode } from '~/composables/useTabletMode'
import { automationOn } from '~/utils/automation'

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const { campaign, gameLocations, links, loading, reload, cardBleed, overlaps } = useBoardData(campaignId)
const game = computed(() => getGame(campaign.value?.game))
const { optionsOpen } = useTabletMode()
// « Fin de partie de chapitre » : la fenêtre est tenue par le plateau (ChapterMoveHost)
const chapterMove = useChapterMove()
// Fiches réduites des personnages sur les côtés du plateau : deux à gauche, deux à droite.
// Le choix d'affichage est propre à l'appareil.
const SHEETS_KEY = 'tg-explore-sheets'
const sheets = ref(false)
// Fiches visibles par défaut ; seul un « Masquer les fiches » explicite (« 0 ») les cache : sans fiches, les gestes
// des barres ne partent que des bandes de bord
onMounted(() => { try { sheets.value = localStorage.getItem(SHEETS_KEY) !== '0' } catch { sheets.value = true } })
function setSheets(on: boolean) {
  sheets.value = on
  try { localStorage.setItem(SHEETS_KEY, on ? '1' : '0') } catch {}
}
const sheetsLabel = computed(() => (sheets.value ? 'Masquer les fiches' : 'Afficher les fiches'))
const team = computed(() => (campaign.value?.characters ?? []) as any[])
// Fiche complète d'un personnage (volet), ouverte en touchant le nom de sa fiche réduite
const sheetId = ref<number | null>(null)
const openNumber = ref('')
const openError = ref('')
import { BOOK_OF_SECRETS } from '~/utils/journal'

async function open() {
  openError.value = ''
  const number = parseInt(openNumber.value.trim())
  if (!Number.isInteger(number) || number < 1) {
    openError.value = 'Indiquez un numéro de lieu'
    return
  }
  // Un lieu retiré est toujours remplacé par son successeur
  await navigateTo(`/campaigns/${campaignId.value}/explore/${resolveLocation(number, campaign.value?.replacements ?? [])}`)
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <main class="mx-auto p-2">
      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else-if="campaign">
        <p v-if="!campaign.boardTiles.length" class="text-stone-400 text-sm mb-2">
          Le plateau est vide. Touchez la case du milieu, tapez le numéro de votre carte Lieu et posez-la.
          Touchez-la ensuite pour noter les numéros de ses quatre côtés : les cartes voisines arrivent face cachée,
          et il suffit de les toucher pour les dévoiler le moment venu.
        </p>
        <!-- Le plateau, entre les fiches réduites : deux personnages à gauche, deux à droite -->
        <div class="flex items-stretch gap-2">
          <ExplorePlayerColumn v-if="sheets && team.length" :characters="team.slice(0, 2)" :team="team" :game="game" :states="automationOn(campaign, 'states')" :campaign="campaign" :reserve-bar="!fullscreen" :replacements="campaign.replacements" :location-names="gameLocations" @changed="reload" @open-sheet="sheetId = $event" />
          <BoardGrid class="flex-1 min-w-0" :campaign="campaign" :game-locations="gameLocations" :links="links" :card-bleed="cardBleed" :overlaps="overlaps" :wyrd="automationOn(campaign, 'wyrd')" editable :height-class="fullscreen ? 'h-[calc(100dvh-1rem)] min-h-[360px]' : 'h-[calc(100dvh-4.5rem-2px)] min-h-[360px]'" @changed="reload">
            <template #toolbar>
              <form class="pb-2 mb-1 border-b border-stone-700 flex flex-col gap-2" @submit.prevent="open">
                <label for="open-number-tablet" class="text-sm text-stone-300">Ouvrir le lieu</label>
                <input
                    id="open-number-tablet"
                    v-model="openNumber"
                    type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
                    class="w-full min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
                />
                <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Ouvrir</button>
                <p v-if="openError" class="text-red-300 text-sm">{{ openError }}</p>
              </form>
              <button v-if="team.length" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" :aria-pressed="sheets" @click="setSheets(!sheets)">{{ sheetsLabel }}</button>
              <button v-if="game.chapters.length && (campaign as any).currentChapter" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" @click="optionsOpen = false; chapterMove.open()">Fin de partie de chapitre</button>
            <CampaignTools :campaign="campaign" :location-names="gameLocations" compact @changed="reload" />
            </template>
          </BoardGrid>
          <ExplorePlayerColumn v-if="sheets && team.length > 2" :characters="team.slice(2, 4)" :team="team" :game="game" :states="automationOn(campaign, 'states')" :campaign="campaign" :reserve-bar="!fullscreen" :replacements="campaign.replacements" :location-names="gameLocations" @changed="reload" @open-sheet="sheetId = $event" />
        </div>
      </template>
    </main>
    <CampaignCharacterSheetDrawer v-if="campaign && sheetId !== null" :campaign="(campaign as any)" :character-id="sheetId" :above-bar="!fullscreen" @close="sheetId = null" @changed="reload" />
    <!-- La barre se superpose au plateau et se cache d'elle-même : la mise en page ne bouge jamais. Un balayage de bas en haut la rappelle -->
    <!-- Barre du haut : plein écran seulement, descend d'un balayage de haut en bas sur une fiche du haut -->
    <TabletTopBar v-if="fullscreen && campaign" :campaign="campaign" :location-names="gameLocations" @changed="reload" />
    <TabletBar :campaign-id="campaignId" active="explore" :own-drawer="!!campaign" :overlay="fullscreen" />
  </div>
</template>

