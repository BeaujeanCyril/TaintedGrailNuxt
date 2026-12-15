<script setup lang="ts">
// Plateau : ce qui est posé sur la table (précurseurs, gardiens, menhirs) et les cadrans de la campagne.
import { automationOn } from '~/utils/automation'
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame } from '~/utils/games'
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
const hasDials = computed(() => !!campaign.value && automationOn(campaign.value as any, 'dials'))
const locationNames = ref<Record<string, string>>({})
// Lieu saisi qui est retiré de la partie : on dit où il mène
const notice = ref('')

onMounted(async () => {
  await load()
  const query = { game: campaign.value?.game }
  const names = await $fetch<Record<string, string>>('/api/references', { query: { kind: 'location', ...query } }).catch(() => ({} as Record<string, string>))
  const rows = await $fetch<{ number: number; name: string }[]>('/api/game-locations', { query }).catch(() => [])
  locationNames.value = { ...names, ...Object.fromEntries(rows.map(r => [r.number, r.name])) }
  ;['reconnected', 'campaign.updated', 'menhir.updated', 'menhir.deleted', 'replacement.updated', 'replacement.deleted'].forEach(t => sync.on(t, () => load()))
  sync.connect()
})
onUnmounted(() => sync.disconnect())
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <TableRolls :campaign-id="campaignId" display />
    <CampaignHeader :campaign-id="campaignId" :campaign="campaign" active="board" />
    <main v-if="campaign" class="container mx-auto px-4 py-6">
      <p v-if="notice" class="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm flex items-start justify-between gap-3" role="status">
        <span>{{ notice }}</span>
        <button type="button" class="min-w-[44px] min-h-[44px] -my-2 text-red-200 hover:text-white" title="Fermer" @click="notice = ''">✕</button>
      </p>
      <p v-if="!game.hasGuardians && !hasDials" class="text-stone-300">Ce jeu n'a rien à suivre sur le plateau.</p>
    <!-- PLATEAU : ce qui est posé sur la table -->
    <section aria-label="Plateau" class="grid gap-6 lg:grid-cols-2 items-start">
      <div v-if="game.hasGuardians">
        <h2 class="mb-3 text-xl font-bold text-amber-400">Précurseurs, gardiens et menhirs</h2>
        <CampaignMarkers :campaign="campaign" :location-names="locationNames" @changed="load" @notice="notice = $event" />
      </div>
      <div v-if="hasDials">
        <h2 class="mb-3 text-xl font-bold text-amber-400">Cadrans</h2>
        <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
          <CampaignDials :campaign-id="campaignId" :dials="(campaign as any).dials ?? []" @changed="load" />
        </div>
      </div>
    </section>
    </main>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="board" />
  </div>
</template>
