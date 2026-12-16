<script setup lang="ts">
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
const { tablet, barHidden, optionsOpen } = useTabletMode()
// « Fin de partie de chapitre » : la fenêtre est tenue par le plateau (ChapterMoveHost)
const chapterMove = useChapterMove()
// Fiches réduites des personnages sur les côtés du plateau : deux à gauche, deux à droite.
// Le choix d'affichage est propre à l'appareil.
const SHEETS_KEY = 'tg-explore-sheets'
const sheets = ref(false)
onMounted(() => { try { sheets.value = localStorage.getItem(SHEETS_KEY) === '1' } catch {} })
function setSheets(on: boolean) {
  sheets.value = on
  try { localStorage.setItem(SHEETS_KEY, on ? '1' : '0') } catch {}
}
const sheetsLabel = computed(() => (sheets.value ? 'Masquer les fiches' : 'Afficher les fiches'))
const team = computed(() => (campaign.value?.characters ?? []) as any[])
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
    <header v-if="!tablet" class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/" class="text-stone-400 hover:text-amber-400 text-sm">← Campagnes</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">{{ campaign?.name || 'Chargement…' }}</h1>
        <p class="text-stone-400">{{ game.title }}</p>
        <CampaignTabs :campaign-id="campaignId" active="explore" />
      </div>
    </header>

    <main class="mx-auto" :class="tablet ? (barHidden ? 'p-2' : 'px-4 py-3') : 'container px-4 py-6'">
      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else-if="campaign">
        <!-- Vue classique : au-dessus du plateau. En mode tablette, « Ouvrir le lieu » est dans le volet Options
             et le Livre des Secrets dans la barre du bas. -->
        <form v-if="!tablet" class="mb-4 flex flex-wrap items-center gap-2" @submit.prevent="open">
          <label for="open-number" class="text-stone-300">Ouvrir le lieu</label>
          <input
              id="open-number"
              v-model="openNumber"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
              class="w-24 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
          />
          <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Ouvrir</button>
          <NuxtLink
              v-if="gameLocations[BOOK_OF_SECRETS]"
              :to="`/campaigns/${campaignId}/secrets?vue=book`"
              class="min-h-[44px] px-4 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg"
          >{{ gameLocations[BOOK_OF_SECRETS].name }}</NuxtLink>
          <button v-if="team.length" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" :aria-pressed="sheets" @click="setSheets(!sheets)">{{ sheetsLabel }}</button>
          <p v-if="openError" class="w-full text-red-300 text-sm">{{ openError }}</p>
        </form>
        <CampaignTools v-if="!tablet" class="mb-4" :campaign="campaign" :location-names="gameLocations" @changed="reload" />

        <h2 v-if="!tablet" class="text-xl font-bold text-amber-400 mb-2">Plateau</h2>
        <p v-if="!campaign.boardTiles.length" class="text-stone-400 text-sm mb-2">
          Le plateau est vide. Touchez la case du milieu, tapez le numéro de votre carte Lieu et posez-la.
          Touchez-la ensuite pour noter les numéros de ses quatre côtés : les cartes voisines arrivent face cachée,
          et il suffit de les toucher pour les dévoiler le moment venu.
        </p>
        <!-- Le plateau, entre les fiches réduites : deux personnages à gauche, deux à droite -->
        <div class="flex items-stretch gap-2">
          <ExplorePlayerColumn v-if="sheets && team.length" :characters="team.slice(0, 2)" :game="game" :states="automationOn(campaign, 'states')" />
          <BoardGrid class="flex-1 min-w-0" :campaign="campaign" :game-locations="gameLocations" :links="links" :card-bleed="cardBleed" :overlaps="overlaps" :wyrd="automationOn(campaign, 'wyrd')" editable :height-class="tablet ? (barHidden ? 'h-[calc(100dvh-1rem)] min-h-[360px]' : 'h-[calc(100dvh-6rem)] min-h-[360px]') : undefined" @changed="reload">
            <template v-if="tablet" #toolbar>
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
          <ExplorePlayerColumn v-if="sheets && team.length > 2" :characters="team.slice(2, 4)" :game="game" :states="automationOn(campaign, 'states')" />
        </div>
      </template>
    </main>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="explore" :own-drawer="!!campaign">
      <template #full>
        <button v-if="team.length" type="button" class="min-h-[44px] px-4 rounded-lg bg-stone-900 border-2 border-stone-400 text-white font-semibold shadow-lg" :aria-pressed="sheets" @click="setSheets(!sheets)">{{ sheetsLabel }}</button>
      </template>
    </TabletBar>
  </div>
</template>

