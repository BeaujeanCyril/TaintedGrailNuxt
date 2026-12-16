<script setup lang="ts">
// Campagne : chapitre, sauvegardes et automatismes.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, chapterPlace } from '~/utils/games'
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

onMounted(async () => {
  await load()
  ;['reconnected', 'campaign.updated', 'chapter.updated', 'save.created', 'save.deleted', 'save.restored'].forEach(t => sync.on(t, () => load()))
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
      <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl lg:col-span-2">
        <h2 class="text-xl font-bold text-amber-400">Automatismes</h2>
        <p class="mt-1 mb-3 text-sm text-stone-300">Les règles que l'appli applique seule. Chacune peut être coupée si le groupe préfère la gérer à la main.</p>
        <CampaignAutomation :campaign="(campaign as any)" @changed="load" />
      </div>
    </section>
    </main>
    <ChapterPartModal v-if="showChapterPart && campaign" :campaign="campaign" @close="showChapterPart = false" @done="showChapterPart = false; load()" @chapter="showChapterPart = false; showEndChapter = true" />
    <EndChapterModal v-if="showEndChapter && campaign" :campaign="campaign" @close="showEndChapter = false" @done="showEndChapter = false; load()" />
    <CampaignSavesModal :open="showSaveModal" :campaign-id="campaignId" :campaign="campaign" @close="showSaveModal = false" @changed="load" />
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="campaign" />
  </div>
</template>
