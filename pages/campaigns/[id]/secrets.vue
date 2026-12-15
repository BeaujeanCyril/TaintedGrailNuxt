<script setup lang="ts">
// Secrets et statuts : les pages du Livre des Secrets, les cartes Secret détenues, les statuts de la campagne.
// Trois vues, une seule à l'écran ; la vue ouverte est gardée dans l'adresse.
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame } from '~/utils/games'
import { BOOK_OF_SECRETS } from '~/utils/journal'
import type { Campaign } from '~/types/campaign'

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<Campaign | null>(null)
const game = computed(() => getGame(campaign.value?.game))
const secretNames = ref<Record<string, string>>({})
// Le jeu a-t-il un Livre des Secrets importé ? Son nom vient du référentiel.
const bookName = ref('')

async function load() {
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement campagne:', e)
  }
}

type ViewKey = 'held' | 'book' | 'statuses'
const views = computed(() => {
  const list: { key: ViewKey; label: string; count?: number }[] = [{ key: 'held', label: 'Secrets détenus', count: campaign.value?.secrets.length ?? 0 }]
  if (bookName.value) list.push({ key: 'book', label: bookName.value })
  list.push({ key: 'statuses', label: 'Statuts' })
  return list
})
const view = computed<ViewKey>(() => views.value.find(v => v.key === route.query.vue)?.key ?? 'held')
const go = (key: ViewKey) => navigateTo({ query: key === 'held' ? {} : { vue: key } }, { replace: true })

const sync = useCampaignSync(campaignId.value)
onMounted(async () => {
  await load()
  const query = { game: campaign.value?.game }
  $fetch<Record<string, string>>('/api/references', { query: { kind: 'secret', ...query } })
    .then(names => { secretNames.value = names })
    .catch(e => console.error('Erreur chargement noms de secrets:', e))
  $fetch<{ number: number; name: string }[]>('/api/game-locations', { query })
    .then(rows => { bookName.value = rows.find(r => r.number === BOOK_OF_SECRETS)?.name ?? '' })
    .catch(e => console.error('Erreur chargement lieux du jeu:', e))
  ;['reconnected', 'campaign.updated', 'secret.updated', 'secret.deleted', 'character.created', 'character.deleted'].forEach(t => sync.on(t, () => load()))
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
        <CampaignTabs :campaign-id="campaignId" active="secrets" />
      </div>
    </header>

    <nav v-if="campaign" class="sticky top-0 z-30 bg-stone-900 border-b border-stone-700" aria-label="Secrets et statuts">
      <div class="container mx-auto px-4 flex gap-1 overflow-x-auto">
        <button
            v-for="v in views" :key="v.key" type="button"
            class="shrink-0 min-h-[48px] px-4 font-semibold border-b-4 whitespace-nowrap"
            :class="view === v.key ? 'border-white text-white underline bg-stone-800' : 'border-transparent text-stone-300 hover:bg-stone-800'"
            :aria-current="view === v.key ? 'page' : undefined"
            @click="go(v.key)"
        >{{ v.label }}<span v-if="v.count !== undefined" class="ml-2 px-2 py-0.5 rounded bg-black/40 text-sm font-normal">{{ v.count }}</span></button>
      </div>
    </nav>

    <main v-if="campaign" class="container mx-auto px-4 max-w-4xl" :class="tablet ? 'py-4' : 'py-6'">
      <CampaignSecrets v-if="view === 'held'" :campaign="campaign" :secret-names="secretNames" @changed="load" />
      <JournalReader v-else-if="view === 'book'" :campaign-id="campaignId" :game="campaign.game" :location="BOOK_OF_SECRETS" />
      <CampaignStatusesModal v-else inline open :campaign-id="campaignId" />
    </main>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="secrets" />
  </div>
</template>
