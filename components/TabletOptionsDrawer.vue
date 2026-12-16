<script setup lang="ts">
// Volet « Options » du mode tablette : s'ouvre à droite depuis la barre du bas, sans masquer
// la page, pour qu'on voie la carte changer pendant qu'on règle. Chaque écran y glisse ses
// propres réglages ; le plein écran et le changement de campagne y sont toujours.
import { useFullscreen } from '~/composables/useFullscreen'
import { useTabletMode } from '~/composables/useTabletMode'
import { PORTAL_URL } from '~/utils/portal'
import { getGame } from '~/utils/games'

const { optionsOpen, topVisible } = useTabletMode()
const { fullscreen, supported, toggleFullscreen } = useFullscreen()
const reload = () => window.location.reload()
// Chapitre, sauvegardes et automatismes : la page Campagne, rangée ici plutôt que dans la barre
const route = useRoute()
// Recours si le geste ne passe pas : la barre du haut n'existe qu'en plein écran, dans Exploration et sur la page d'un lieu.
// Elle se replie d'elle-même après un moment, comme quand elle vient d'un balayage.
const topBarAvailable = computed(() => fullscreen.value && /\/campaigns\/\d+\/explore(\/|$)/.test(route.path))
function showTopBar() { optionsOpen.value = false; topVisible.value = true }
const campaignLink = computed(() => (/^\d+$/.test(String(route.params.id ?? '')) ? `/campaigns/${route.params.id}/campaign` : null))

// Aides de jeu : les cartes Référence du jeu de la campagne ouverte (le jeu vient de la liste des campagnes, gardée en mémoire)
const campaignGames = useState<Record<string, string>>('campaign-games', () => ({}))
const campaignId = computed(() => String(route.params.id ?? ''))
onMounted(async () => {
  if (!/^\d+$/.test(campaignId.value) || campaignGames.value[campaignId.value]) return
  try {
    const rows = await $fetch<{ id: number; game: string }[]>('/api/campaigns')
    campaignGames.value = Object.fromEntries(rows.map(r => [String(r.id), r.game]))
  } catch {}
})
const helpCards = computed(() => getGame(campaignGames.value[campaignId.value]).helpCards)
const helpOpen = ref(false)

useEscape(() => { optionsOpen.value = false }, () => optionsOpen.value)
</script>

<template>
  <aside
      v-show="optionsOpen"
      class="tablet-options fixed top-0 right-0 z-30 w-72 max-w-full flex flex-col bg-stone-900 border-l border-stone-600 shadow-2xl text-white"
      aria-label="Options"
  >
    <header class="flex items-center justify-between gap-2 px-4 py-3 border-b border-stone-700">
      <h2 class="text-lg font-bold text-amber-400">Options</h2>
      <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="optionsOpen = false">Fermer</button>
    </header>
    <div class="flex-1 overflow-y-auto p-4">
      <div class="options-list">
        <slot />
        <button v-if="helpCards.length" type="button" class="option" @click="helpOpen = true; optionsOpen = false">Aides de jeu</button>
        <NuxtLink v-if="campaignLink" :to="campaignLink" class="option option-link" @click="optionsOpen = false">Campagne : chapitre, sauvegardes, automatismes</NuxtLink>
        <button v-if="topBarAvailable" type="button" class="option" title="Fait descendre la barre du haut (dés, jeton, fin de journée, historique…)" @click="showTopBar">Afficher la barre du haut</button>
        <button v-if="supported" type="button" class="option" :aria-pressed="fullscreen" @click="toggleFullscreen">
          {{ fullscreen ? 'Quitter le plein écran' : 'Plein écran' }}
        </button>
        <button type="button" class="option" title="Recharger la page (équivalent de F5)" @click="reload">Rafraîchir la page</button>
        <InstallApp />
        <NuxtLink to="/diagnostic" class="option option-link" title="Résolution, densité et zone utile de cet écran" @click="optionsOpen = false">Diagnostic de l'écran</NuxtLink>
        <NuxtLink to="/" class="option option-link" @click="optionsOpen = false">Changer de campagne</NuxtLink>
        <!-- Lien normal : on quitte l'appli sans se déconnecter -->
        <a :href="PORTAL_URL" class="option option-link">← Retour au portail Cyrion Games</a>
        <AccountBadge class="mt-2" />
      </div>
    </div>
  </aside>
  <HelpCards v-if="helpOpen" :cards="helpCards" @close="helpOpen = false" />
</template>

<style scoped>
/* S'arrête au-dessus de la barre du bas (3.5rem, son filet, l'encoche basse) */
.tablet-options { bottom: calc(3.5rem + 2px + env(safe-area-inset-bottom)); }
.options-list { display: flex; flex-direction: column; gap: 0.5rem; }
/* Dans le volet, tous les boutons (ceux de l'écran comme les nôtres) prennent la largeur */
.options-list :deep(button) { width: 100%; text-align: left; }
.option {
  min-height: 44px;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  background: rgb(68 64 60);
  font-size: 0.875rem;
}
.option-link { display: flex; align-items: center; padding-top: 0.5rem; padding-bottom: 0.5rem; font-weight: 600; }
.option:hover { background: rgb(87 83 78); }
</style>
