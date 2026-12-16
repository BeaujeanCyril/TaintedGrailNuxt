<script setup lang="ts">
// Exploration d'un lieu : sa fiche, puis son journal
import { getGame, resolveLocation } from '~/utils/games'
import { useTabletMode } from '~/composables/useTabletMode'
import { BOOK_OF_SECRETS } from '~/utils/journal'

interface Campaign {
  id: number
  name: string
  game: string
  replacements: { id?: number; fromNumber: number; toNumber: number }[]
  characters: { characterType: string }[]
}

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const number = computed(() => parseInt(route.params.number as string))
const { tablet, optionsOpen } = useTabletMode()
const chapterMove = useChapterMove()
const campaign = ref<Campaign | null>(null)
const game = computed(() => getGame(campaign.value?.game))
const removalOpen = ref(false) // volet « Lieu retiré de la partie ? », ouvert depuis la ligne d'outils
// Les noms des personnages de la campagne ressortent dans la fiche et le journal
provideNameHighlights(() => campaign.value)
// Un statut ou une carte Secret cités disent s'ils sont détenus
provideHoldings(() => campaignId.value)

// Si ce lieu a été retiré de la partie, le lieu à prendre à sa place
const replacedBy = computed(() => {
  const to = resolveLocation(number.value, campaign.value?.replacements ?? [])
  return to !== number.value ? to : null
})

async function load() {
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement campagne:', e)
  }
}
onMounted(load)
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <!-- Jeton et dé lancés depuis un autre écran : le résultat s'affiche ici aussi -->
    <TableRolls :campaign-id="campaignId" display />
    <header v-if="!tablet" class="bg-stone-800/50 border-b border-stone-700 py-6">
      <div class="container mx-auto px-4">
        <NuxtLink :to="`/campaigns/${campaignId}/explore`" class="text-stone-400 hover:text-amber-400 text-sm">← Exploration</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-2">{{ campaign?.name || 'Chargement…' }}</h1>
        <p class="text-stone-400 mt-1">{{ game.title }} · lieu {{ number }}</p>
        <CampaignTabs :campaign-id="campaignId" active="explore" />
      </div>
    </header>

    <main v-if="campaign && !isNaN(number)" class="container mx-auto px-4" :class="tablet ? 'py-4 max-w-4xl xl:max-w-[1100px]' : 'py-8 max-w-4xl'">
      <div v-if="replacedBy" class="mb-6 p-4 bg-red-900/30 border border-red-700 rounded-xl flex flex-wrap items-center justify-between gap-3">
        <p class="text-red-200">
          <span class="font-semibold">Lieu retiré.</span>
          Chaque fois que le lieu {{ number }} est demandé, prenez le lieu
          <span class="font-bold text-amber-400">{{ replacedBy }}</span>.
        </p>
        <NuxtLink
            :to="`/campaigns/${campaignId}/explore/${replacedBy}`"
            class="min-h-[44px] px-4 flex items-center bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold"
        >Aller au lieu {{ replacedBy }}</NuxtLink>
      </div>
      <!-- Une seule ligne d'outils : lieu retiré de la partie ?, chapitre et partie en cours, « Fin de partie de chapitre » -->
      <div class="mb-3 px-3 py-1 flex flex-wrap items-center gap-2 bg-stone-800/60 border border-stone-700 rounded-xl">
        <!-- Retirer ce lieu de la partie, ou le remettre en jeu : sur le lieu lui-même -->
        <button
            v-if="game.hasReplacements && number !== BOOK_OF_SECRETS" type="button"
            class="min-h-[44px] px-3 bg-stone-800 hover:bg-stone-700 border border-stone-500 rounded-lg text-sm text-stone-200"
            :aria-expanded="removalOpen || !!replacedBy" @click="removalOpen = !removalOpen"
        >{{ removalOpen || replacedBy ? '▾' : '▸' }} Lieu retiré de la partie ?</button>
        <!-- Chapitre et partie en cours ; écoute aussi les cartes de chapitre citées dans les textes -->
        <ChapterMoveHost :campaign-id="campaignId" bar inline />
      </div>
      <div v-if="game.hasReplacements && number !== BOOK_OF_SECRETS && (removalOpen || replacedBy)" class="mb-3 p-3 bg-stone-800/60 border border-stone-700 rounded-lg">
        <CampaignLocationRemoval :campaign-id="campaignId" :number="number" :replacements="campaign.replacements" @changed="load" />
      </div>
      <!-- Le Livre des Secrets n'est pas un lieu : pas de fiche ni d'illustration -->
      <GameLocationCard v-if="number !== BOOK_OF_SECRETS" :game="campaign.game" :number="number" />
      <JournalReader :campaign-id="campaignId" :game="campaign.game" :location="number" />
    </main>
    <!-- Volet Options de la tablette : les outils de jeu restent à portée pendant la lecture, y compris en plein écran -->
    <TabletOptionsDrawer v-if="tablet && campaign">
      <button v-if="game.chapters.length && (campaign as any).currentChapter" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" @click="optionsOpen = false; chapterMove.open()">Fin de partie de chapitre</button>
      <CampaignTools :campaign="(campaign as any)" compact play @changed="load" />
    </TabletOptionsDrawer>
    <TabletBar v-if="tablet" :campaign-id="campaignId" :active="number === BOOK_OF_SECRETS ? 'secrets' : 'explore'" own-drawer />
  </div>
</template>
