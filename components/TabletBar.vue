<script setup lang="ts">
// Barre du bas du mode tablette : les trois usages de la tablette à table, et le volet
// « Options » (réglages de l'écran, plein écran, changement de campagne).
// Fond opaque et filet marqué : on doit voir où finit la page.
import { useTabletMode } from '~/composables/useTabletMode'

// ownDrawer : l'écran fournit lui-même le volet Options (il y met ses réglages)
const props = defineProps<{ campaignId: number; active: 'save' | 'explore' | 'secrets' | 'notes' | 'statuses' | 'campaign' | 'table'; ownDrawer?: boolean }>()
const { optionsOpen, barHidden, setBarHidden } = useTabletMode()
const { fullscreen, supported, toggleFullscreen } = useFullscreen()
// Plein écran : sur Exploration et Carte, la barre peut disparaître. Il ne reste alors que deux boutons
// flottants, l'autre vue et le retour de la barre. Le choix tient d'une vue à l'autre et d'une visite à l'autre.
const canHide = computed(() => props.active === 'explore' || props.active === 'table')
const hidden = computed(() => canHide.value && barHidden.value)
// Les vues où aller : l'autre des deux, et Exploration elle-même quand on est dans un lieu ouvert depuis elle
const route = useRoute()
const others = computed(() => [
  { label: 'Exploration', to: `/campaigns/${props.campaignId}/explore` },
  { label: 'Carte', to: `/campaigns/${props.campaignId}/table` }
].filter(o => o.to !== route.path.replace(/\/$/, '')))
// Le plein écran du navigateur suit quand l'appareil le permet (il exige un geste : ce bouton en est un)
async function setFull(on: boolean) {
  setBarHidden(on)
  if (supported.value && fullscreen.value !== on) await toggleFullscreen()
}
// Le volet ne suit pas d'un écran à l'autre
onMounted(() => { optionsOpen.value = false })

// Glisser le doigt de côté passe à l'onglet voisin de la barre. Écouté sur toute la fenêtre ;
// le plateau, les fenêtres et les champs de saisie gardent leurs propres gestes (voir useSwipe).
const { onTouchStart, onTouchEnd } = useSwipe((direction) => {
  // Barre cachée : on reste entre Exploration et Carte
  if (hidden.value) return false
  const i = tabs.value.findIndex(t => t.key === props.active) + (direction === 'next' ? 1 : -1)
  if (!tabs.value[i]) return false
  navigateTo(tabs.value[i].to)
})
onMounted(() => {
  window.addEventListener('touchstart', onTouchStart, { passive: true })
  window.addEventListener('touchend', onTouchEnd, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchend', onTouchEnd)
})

const tabs = computed(() => [
  { key: 'table', label: 'Carte', to: `/campaigns/${props.campaignId}/table`, icon: 'M9 20l-5.4-2.7A1 1 0 013 16.4V5.6a1 1 0 011.4-.9L9 7m0 13l6-3m-6 3V7m6 10l4.6 2.3a1 1 0 001.4-.9V7.6a1 1 0 00-.6-.9L15 4m0 13V4m0 0L9 7' },
  { key: 'explore', label: 'Exploration', to: `/campaigns/${props.campaignId}/explore`, icon: 'M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13C19.8 18.5 18.2 18 16.5 18s-3.3.5-4.5 1.25' },
  // Livre des Secrets, secrets détenus et statuts : consultés à tout moment, sans passer par un lieu
  { key: 'secrets', label: 'Secrets', to: `/campaigns/${props.campaignId}/secrets`, icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
  // Statuts : cochés très souvent pendant la lecture
  { key: 'statuses', label: 'Statuts', to: `/campaigns/${props.campaignId}/statuses`, icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  // Ce que le groupe note sur les lieux
  { key: 'notes', label: 'Notes', to: `/campaigns/${props.campaignId}/notes`, icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z' },
  { key: 'save', label: 'Joueurs', to: `/campaigns/${props.campaignId}`, icon: 'M17 20h5v-2a3 3 0 00-5.4-1.9M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.9M7 20H2v-2a3 3 0 015.4-1.9M7 20v-2c0-.7.1-1.3.4-1.9m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' }
])
</script>

<template>
  <!-- Réserve la place de la barre en bas de la page, pour que rien ne reste dessous -->
  <div v-if="!hidden" class="tablet-bar-space" aria-hidden="true" />
  <!-- Le volet reste disponible en plein écran : le bouton flottant « Options » l'ouvre -->
  <TabletOptionsDrawer v-if="!ownDrawer" />
  <!-- Plein écran : plus de barre, seulement l'autre vue et le bouton qui la ramène -->
  <div v-if="hidden" class="full-buttons fixed right-2 z-40 flex gap-2" role="group" aria-label="Plein écran">
    <!-- Boutons propres à l'écran (par exemple « Afficher les fiches ») -->
    <slot name="full" />
    <!-- Ce que la barre cachée emporte avec elle (outils de jeu, chapitre, historique) reste à portée -->
    <button type="button" class="min-h-[44px] px-4 flex items-center gap-2 rounded-lg bg-stone-900 border-2 text-white font-semibold shadow-lg" :class="optionsOpen ? 'border-white underline' : 'border-stone-400'" :aria-expanded="optionsOpen" @click="optionsOpen = !optionsOpen">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10m4 0h2M4 12h2m4 0h10M4 18h10m4 0h2M14 4v4M6 10v4M14 16v4" /></svg>
      Options
    </button>
    <NuxtLink v-for="o in others" :key="o.to" :to="o.to" class="min-h-[44px] px-4 flex items-center rounded-lg bg-stone-900 border-2 border-white text-white font-semibold shadow-lg">{{ o.label }}</NuxtLink>
    <button type="button" class="min-h-[44px] px-4 rounded-lg bg-stone-900 border-2 border-stone-400 text-white font-semibold shadow-lg" aria-pressed="true" @click="setFull(false)">Quitter le plein écran</button>
  </div>
  <!-- La page Campagne (chapitre, sauvegardes, automatismes) se trouve dans le volet Options -->
  <nav v-if="!hidden" class="tablet-bar fixed bottom-0 inset-x-0 z-40 bg-stone-900 border-t-2 border-amber-700 shadow-[0_-6px_16px_rgba(0,0,0,0.6)]" aria-label="Navigation de la campagne">
    <!-- Écran étroit : les entrées gardent une largeur lisible (texte 12 px) et la barre défile de côté -->
    <ul class="flex overflow-x-auto">
      <li v-for="t in tabs" :key="t.key" class="flex-1 min-w-[76px]">
        <NuxtLink
            :to="t.to"
            class="h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold border-t-4"
            :class="active === t.key ? 'text-amber-400 bg-amber-900/30 border-white underline' : 'text-stone-300 border-transparent'"
            :aria-current="active === t.key ? 'page' : undefined"
        >
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path :d="t.icon" /></svg>
          {{ t.label }}
        </NuxtLink>
      </li>
      <li class="flex-1 min-w-[76px]">
        <button
            type="button"
            class="w-full h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold border-t-4"
            :class="optionsOpen || active === 'campaign' ? 'text-amber-400 bg-amber-900/30 border-white underline' : 'text-stone-300 border-transparent'"
            :aria-expanded="optionsOpen"
            @click="optionsOpen = !optionsOpen"
        >
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10m4 0h2M4 12h2m4 0h10M4 18h10m4 0h2M14 4v4M6 10v4M14 16v4" /></svg>
          Options
        </button>
      </li>
      <li v-if="canHide" class="flex-1 min-w-[76px]">
        <button type="button" class="w-full h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold border-t-4 border-transparent text-stone-300" aria-pressed="false" title="Cache cette barre : il ne reste que l'autre vue et le bouton pour revenir" @click="setFull(true)">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          Plein écran
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
/* 3.5rem de barre, 2px de filet, et l'encoche basse des tablettes sans bouton */
.full-buttons { bottom: calc(0.5rem + env(safe-area-inset-bottom)); }
.tablet-bar { padding-bottom: env(safe-area-inset-bottom); }
.tablet-bar-space { height: calc(3.5rem + 2px + env(safe-area-inset-bottom)); flex: none; }
</style>
