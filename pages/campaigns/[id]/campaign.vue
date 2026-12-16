<script setup lang="ts">
// Campagne : chapitre, sauvegardes et automatismes.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, chapterPlace, resolveLocation } from '~/utils/games'
import type { Campaign } from '~/types/campaign'

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<Campaign | null>(null)
const game = computed(() => getGame(campaign.value?.game))

async function load() {
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement campagne:', e)
  }
}
const sync = useCampaignSync(campaignId.value)
const showEndChapter = ref(false)
const showChapterPart = ref(false)
const showSaveModal = ref(false)
// Lieux retirés de la partie : leur liste est ici, le retrait se fait sur le lieu (Exploration)
const showReplacements = ref(false)
const locationNames = ref<Record<string, string>>({})
const replacements = computed(() => campaign.value?.replacements ?? [])
const placeName = (n: number) => campaign.value?.locations.find(l => l.number === n)?.name || locationNames.value[n] || ''
const finalPlace = (n: number) => resolveLocation(n, replacements.value)

onMounted(async () => {
  await load()
  if (game.value.hasReplacements) {
    const rows = await $fetch<{ number: number; name: string }[]>('/api/game-locations', { query: { game: campaign.value?.game } }).catch(() => [])
    locationNames.value = Object.fromEntries(rows.map(r => [r.number, r.name]))
  }
  ;['reconnected', 'campaign.updated', 'chapter.updated', 'save.created', 'save.deleted', 'save.restored', 'replacement.updated', 'replacement.deleted'].forEach(t => sync.on(t, () => load()))
  sync.connect()
})
onUnmounted(() => sync.disconnect())
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <TableRolls :campaign-id="campaignId" display />
    <CampaignHeader :campaign-id="campaignId" :campaign="campaign" active="campaign" />
    <main v-if="campaign" class="container mx-auto px-4 py-6">
    <!-- CAMPAGNE : chapitre, sauvegardes, réglages -->
    <section aria-label="Campagne" class="grid gap-4 lg:grid-cols-2 items-start">
      <div v-if="game.chapters.length" class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
        <h2 class="text-xl font-bold text-amber-400">Chapitre</h2>
        <p class="mt-1 text-stone-300">En cours : <strong class="text-white">{{ campaign.currentChapter ? chapterPlace(campaign.currentChapter, campaign.chapterPart) : 'aucun' }}</strong></p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button v-if="campaign.currentChapter" type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="showChapterPart = true">Fin de partie de chapitre</button>
          <button type="button" class="min-h-[44px] px-4 rounded-lg font-semibold" :class="campaign.currentChapter ? 'bg-stone-700 hover:bg-stone-600 border border-stone-400' : 'bg-amber-600 hover:bg-amber-500'" @click="showEndChapter = true">{{ campaign.currentChapter ? 'Fin de chapitre' : 'Choisir le chapitre' }}</button>
          <NuxtLink :to="`/campaigns/${campaignId}/chapters`" class="min-h-[44px] px-4 inline-flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold">Suivi des chapitres</NuxtLink>
        </div>
      </div>
      <div v-else class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
        <h2 class="text-xl font-bold text-amber-400">Chapitres</h2>
        <NuxtLink :to="`/campaigns/${campaignId}/chapters`" class="mt-3 min-h-[44px] px-4 inline-flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold">Suivi des chapitres</NuxtLink>
      </div>
      <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
        <h2 class="text-xl font-bold text-amber-400">Sauvegardes</h2>
        <p class="mt-1 text-sm text-stone-300">Garder l'état de la partie, ou revenir à un état gardé.</p>
        <button type="button" class="mt-3 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showSaveModal = true">Ouvrir les sauvegardes</button>
      </div>
      <div v-if="game.hasReplacements" class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl lg:col-span-2">
        <h2 class="text-xl font-bold text-amber-400">Lieux retirés <span class="ml-1 px-2 py-0.5 rounded bg-black/40 text-sm font-normal text-white">{{ replacements.length }}</span></h2>
        <p class="mt-1 text-sm text-stone-300">Un lieu retiré est remplacé par un autre chaque fois qu'il est demandé. Le retrait se fait sur le lieu lui-même, dans Exploration (« Gérer le plateau », ou la page du lieu).</p>
        <p v-if="!replacements.length" class="mt-3 text-stone-300">Aucun lieu retiré.</p>
        <ul v-else class="mt-3 divide-y divide-stone-700">
          <li v-for="r in replacements" :key="r.id" class="py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="text-white">
              <span aria-hidden="true">✕ </span><span class="line-through">{{ r.fromNumber }}</span><span v-if="placeName(r.fromNumber)" class="text-stone-300"> {{ placeName(r.fromNumber) }}</span>
              <span class="text-stone-300"> remplacé par </span>
              <strong class="text-amber-400">{{ finalPlace(r.fromNumber) }}</strong><span v-if="placeName(finalPlace(r.fromNumber))" class="text-stone-300"> {{ placeName(finalPlace(r.fromNumber)) }}</span>
            </span>
            <NuxtLink :to="`/campaigns/${campaignId}/explore/${r.fromNumber}`" class="min-h-[44px] px-3 inline-flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg text-sm">Voir le lieu {{ r.fromNumber }}</NuxtLink>
          </li>
        </ul>
        <button type="button" class="mt-3 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showReplacements = true">Gérer les lieux retirés</button>
      </div>
      <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl lg:col-span-2">
        <h2 class="text-xl font-bold text-amber-400">Automatismes</h2>
        <p class="mt-1 mb-3 text-sm text-stone-300">Les règles que l'appli applique seule. Chacune peut être coupée si le groupe préfère la gérer à la main.</p>
        <CampaignAutomation :campaign="(campaign as any)" @changed="load" />
      </div>
      <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl lg:col-span-2">
        <h2 class="text-xl font-bold text-amber-400">Compte</h2>
        <AccountBadge class="mt-2" />
      </div>
    </section>
    </main>
    <ChapterPartModal v-if="showChapterPart && campaign" :campaign="campaign" @close="showChapterPart = false" @done="showChapterPart = false; load()" @chapter="showChapterPart = false; showEndChapter = true" />
    <EndChapterModal v-if="showEndChapter && campaign" :campaign="campaign" @close="showEndChapter = false" @done="showEndChapter = false; load()" />
    <CampaignReplacementsModal :open="showReplacements" :campaign-id="campaignId" :campaign="campaign" :location-names="locationNames" @close="showReplacements = false" @changed="load" />
    <CampaignSavesModal :open="showSaveModal" :campaign-id="campaignId" :campaign="campaign" @close="showSaveModal = false" @changed="load" />
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="campaign" />
  </div>
</template>
