<script setup lang="ts">
// Secrets : les pages du Livre des Secrets (les cartes détenues sont sur la page Joueurs, les statuts ont leur onglet).
import { useCampaignSync } from '~/composables/useCampaignSync'
import { getGame } from '~/utils/games'
import { BOOK_OF_SECRETS } from '~/utils/journal'
import type { Campaign } from '~/types/campaign'

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<Campaign | null>(null)
const game = computed(() => getGame(campaign.value?.game))
// Les noms des personnages de la campagne ressortent dans le Livre des Secrets
provideNameHighlights(() => campaign.value)
// Un statut ou une carte Secret cités disent s'ils sont détenus
provideHoldings(() => campaignId.value)

// Le jeu a-t-il un Livre des Secrets importé ? Sinon, un mot le dit à la place d'une page vide.
const hasBook = ref<boolean | null>(null)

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
  $fetch<{ number: number }[]>('/api/game-locations', { query: { game: campaign.value?.game } })
    .then(rows => { hasBook.value = rows.some(r => r.number === BOOK_OF_SECRETS) })
    .catch(e => { hasBook.value = true; console.error('Erreur chargement lieux du jeu:', e) })
  ;['reconnected', 'campaign.updated', 'character.created', 'character.deleted'].forEach(t => sync.on(t, () => load()))
  sync.connect()
})
onUnmounted(() => sync.disconnect())
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <TableRolls :campaign-id="campaignId" display />
    <main v-if="campaign" class="px-4 py-4">
      <div class="mx-auto max-w-4xl">
        <!-- Chapitre et partie en cours : le livre y renvoie souvent (« Si vous jouez le chapitre 6, 3e partie ») -->
        <p v-if="hasBook === false" class="py-8 text-center text-stone-300">Ce jeu n'a pas de Livre des Secrets dans l'application. Les cartes Secret détenues sont sur la page Joueurs.</p>
        <template v-else>
          <ChapterMoveHost :campaign-id="campaignId" bar />
          <JournalReader :campaign-id="campaignId" :game="campaign.game" :location="BOOK_OF_SECRETS" trail />
        </template>
      </div>
    </main>
    <TabletBar :campaign-id="campaignId" active="secrets" />
  </div>
</template>
