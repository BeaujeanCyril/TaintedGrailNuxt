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
const { tablet } = useTabletMode()
const openNumber = ref('')
const openError = ref('')
// Fin de journée (crépuscule puis aube) : seulement dans les jeux où le Cours du Jour est activé
const dayOpen = ref(false)
const rewardOpen = ref(false)
const groupOpen = ref(false)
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

    <main class="mx-auto px-4" :class="tablet ? 'py-3' : 'container py-6'">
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
          <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Explorer</button>
          <NuxtLink
              v-if="gameLocations[BOOK_OF_SECRETS]"
              :to="`/campaigns/${campaignId}/explore/${BOOK_OF_SECRETS}`"
              class="min-h-[44px] px-4 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg"
          >{{ gameLocations[BOOK_OF_SECRETS].name }}</NuxtLink>
          <button v-if="automationOn(campaign, 'day')" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="dayOpen = true">Fin de journée</button>
          <button v-if="automationOn(campaign, 'group')" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="groupOpen = true">Actions et dons</button>
          <button v-if="automationOn(campaign, 'reward')" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="rewardOpen = true">Récompense</button>
          <TableRolls :campaign-id="campaignId" />
          <CampaignDials v-if="automationOn(campaign, 'dials')" :campaign-id="campaignId" :dials="campaign.dials ?? []" @changed="reload" />
          <CampaignAutomation :campaign="campaign" @changed="reload" />
          <p v-if="openError" class="w-full text-red-300 text-sm">{{ openError }}</p>
        </form>

        <h2 v-if="!tablet" class="text-xl font-bold text-amber-400 mb-2">Plateau</h2>
        <p v-if="!campaign.boardTiles.length" class="text-stone-400 text-sm mb-2">
          Le plateau est vide. Touchez la case du milieu, tapez le numéro de votre carte Lieu et posez-la.
          Touchez-la ensuite pour noter les numéros de ses quatre côtés : les cartes voisines arrivent face cachée,
          et il suffit de les toucher pour les dévoiler le moment venu.
        </p>
        <BoardGrid :campaign="campaign" :game-locations="gameLocations" :links="links" :card-bleed="cardBleed" :overlaps="overlaps" :wyrd="automationOn(campaign, 'wyrd')" editable :height-class="tablet ? 'h-[calc(100dvh-6rem)] min-h-[360px]' : undefined" @changed="reload">
          <template v-if="tablet" #toolbar>
            <form class="pb-2 mb-1 border-b border-stone-700 flex flex-col gap-2" @submit.prevent="open">
              <label for="open-number-tablet" class="text-sm text-stone-300">Ouvrir le lieu</label>
              <input
                  id="open-number-tablet"
                  v-model="openNumber"
                  type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
                  class="w-full min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
              />
              <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Explorer</button>
              <p v-if="openError" class="text-red-300 text-sm">{{ openError }}</p>
            </form>
            <button v-if="automationOn(campaign, 'day')" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" @click="dayOpen = true">Fin de journée</button>
            <button v-if="automationOn(campaign, 'group')" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" @click="groupOpen = true">Actions et dons</button>
            <button v-if="automationOn(campaign, 'reward')" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" @click="rewardOpen = true">Récompense</button>
            <TableRolls :campaign-id="campaignId" compact />
            <CampaignDials v-if="automationOn(campaign, 'dials')" :campaign-id="campaignId" :dials="campaign.dials ?? []" @changed="reload" />
            <CampaignAutomation :campaign="campaign" @changed="reload" />
          </template>
        </BoardGrid>
        <GroupActionPanel v-if="groupOpen" :campaign-id="campaignId" :characters="(campaign.characters as any)" :tiles="campaign.boardTiles" :replacements="campaign.replacements" :location-names="gameLocations" @changed="reload" @close="groupOpen = false" />
        <RewardPanel v-if="rewardOpen" :campaign-id="campaignId" :characters="(campaign.characters as any)" :energy-cap="automationOn(campaign, 'energyCap')" :replacements="campaign.replacements" @changed="reload" @close="rewardOpen = false" />
        <DayCycleModal v-if="dayOpen && automationOn(campaign, 'day')" :campaign-id="campaignId" :characters="campaign.characters" @changed="reload" @close="dayOpen = false" />
      </template>
    </main>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="explore" :own-drawer="!!campaign" />
  </div>
</template>
