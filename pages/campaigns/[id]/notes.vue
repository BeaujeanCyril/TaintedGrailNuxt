<script setup lang="ts">
// Notes du groupe sur les lieux : entrées relevées et notes libres, et les lieux retirés de la partie.
// Le contenu des cartes (nom, rêve, menhir…) vient du référentiel du jeu, tenu dans l'administration.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame } from '~/utils/games'
import type { Campaign, Location, Replacement } from '~/types/campaign'

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<Campaign | null>(null)
const game = computed(() => getGame(campaign.value?.game))
const replacements = computed<Replacement[]>(() => campaign.value?.replacements ?? [])
const locationNames = ref<Record<string, string>>({})
const locationImages = ref<Record<string, string>>({})

const showModal = ref(false)
const modalMode = ref<'create' | 'edit' | 'view'>('create')
const editingLocation = ref<Location | null>(null)
const showReplacementModal = ref(false)
function open(mode: 'create' | 'edit' | 'view', location: Location | null = null) {
  modalMode.value = mode
  editingLocation.value = location
  showModal.value = true
}

async function load() {
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement campagne:', e)
  }
}

const sync = useCampaignSync(campaignId.value)
onMounted(async () => {
  await load()
  const query = { game: campaign.value?.game }
  // Le référentiel saisi à la main d'abord, les lieux du jeu par-dessus
  const names = await $fetch<Record<string, string>>('/api/references', { query: { kind: 'location', ...query } }).catch(() => ({} as Record<string, string>))
  const rows = await $fetch<{ number: number; name: string; image: string | null }[]>('/api/game-locations', { query }).catch(() => [])
  locationNames.value = { ...names, ...Object.fromEntries(rows.map(r => [r.number, r.name])) }
  locationImages.value = Object.fromEntries(rows.filter(r => r.image).map(r => [r.number, r.image as string]))
  ;['reconnected', 'campaign.updated', 'location.created', 'location.updated', 'location.deleted', 'entry.created', 'entry.updated', 'entry.deleted', 'replacement.updated', 'replacement.deleted']
    .forEach(t => sync.on(t, () => load()))
  sync.connect()
})
onUnmounted(() => sync.disconnect())
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <TableRolls :campaign-id="campaignId" display />
    <header v-if="!tablet" class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/" class="min-h-[44px] inline-flex items-center gap-1 text-stone-300 hover:text-amber-400 text-sm"><span aria-hidden="true">←</span> Toutes les campagnes</NuxtLink>
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 class="text-3xl font-bold text-amber-400">{{ campaign?.name || 'Chargement…' }}</h1>
          <p class="text-stone-300">{{ game.title }}</p>
        </div>
        <CampaignTabs :campaign-id="campaignId" active="notes" />
      </div>
    </header>

    <main v-if="campaign" class="container mx-auto px-4" :class="tablet ? 'py-4' : 'py-6'">
      <div class="mb-4 flex flex-wrap gap-2">
        <button type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="open('create')">+ Noter un lieu</button>
        <button v-if="game.hasReplacements" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showReplacementModal = true">
          Lieux retirés<span class="ml-2 px-2 py-0.5 rounded bg-black/40 text-sm font-normal">{{ replacements.length }}</span>
        </button>
      </div>
      <CampaignLocationsList :campaign="campaign" :game="game" :location-names="locationNames" :location-images="locationImages" @view="open('view', $event)" @edit="open('edit', $event)" @changed="load" />
    </main>

    <CampaignLocationModal :open="showModal" :campaign-id="campaignId" :game="game" :location-names="locationNames" :mode="modalMode" :location="editingLocation" @close="showModal = false" @changed="load" />
    <CampaignReplacementsModal :open="showReplacementModal" :campaign-id="campaignId" :campaign="campaign" :location-names="locationNames" @close="showReplacementModal = false" @changed="load" />
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="notes" />
  </div>
</template>
