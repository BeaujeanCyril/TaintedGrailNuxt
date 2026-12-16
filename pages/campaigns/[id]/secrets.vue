<script setup lang="ts">
// Secrets : les cartes Secret détenues et les pages du Livre des Secrets (les statuts ont leur onglet).
// Deux vues, une seule à l'écran ; la vue ouverte est gardée dans l'adresse.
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
// Les noms des personnages de la campagne ressortent dans le Livre des Secrets
provideNameHighlights(() => campaign.value)
// Un statut ou une carte Secret cités disent s'ils sont détenus
provideHoldings(() => campaignId.value)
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

type ViewKey = 'held' | 'book'
const views = computed(() => {
  const list: { key: ViewKey; label: string; count?: number }[] = [{ key: 'held', label: 'Secrets détenus', count: campaign.value?.secrets.length ?? 0 }]
  if (bookName.value) list.push({ key: 'book', label: bookName.value })
  return list
})
const view = computed<ViewKey>(() => views.value.find(v => v.key === route.query.vue)?.key ?? 'held')
const go = (key: ViewKey) => navigateTo({ query: key === 'held' ? {} : { vue: key } }, { replace: true })

// Glisser vers la gauche ouvre la vue suivante, vers la droite la précédente
const { onTouchStart, onTouchEnd } = useSwipe((direction) => {
  const i = views.value.findIndex(v => v.key === view.value) + (direction === 'next' ? 1 : -1)
  // Au bout des vues, le geste passe à la barre du bas : onglet principal voisin
  if (!views.value[i]) return false
  go(views.value[i].key)
})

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

    <!-- Colonne d'onglets à gauche ; au doigt, on glisse d'une vue à l'autre -->
    <div v-if="campaign" class="flex items-stretch" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
      <SideTabs class="side sticky top-0 self-start" :class="tablet ? 'side-tablet' : ''" :items="views" :active="view" label="Secrets" @select="go($event as ViewKey)" />
      <main class="flex-1 min-w-0 px-4" :class="tablet ? 'py-4' : 'py-6'">
        <div class="mx-auto max-w-4xl">
          <CampaignSecrets v-if="view === 'held'" :campaign="campaign" :secret-names="secretNames" @changed="load" />
          <template v-else>
            <!-- Chapitre et partie en cours : le livre y renvoie souvent (« Si vous jouez le chapitre 6, 3e partie ») -->
            <ChapterMoveHost :campaign-id="campaignId" bar />
            <JournalReader :campaign-id="campaignId" :game="campaign.game" :location="BOOK_OF_SECRETS" trail />
          </template>
        </div>
      </main>
    </div>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="secrets" />
  </div>
</template>

<style scoped>
/* La colonne tient toute la hauteur visible ; en mode tablette, moins la barre du bas */
.side { height: 100dvh; }
.side-tablet { height: calc(100dvh - 3.5rem - 2px - env(safe-area-inset-bottom)); }
</style>
