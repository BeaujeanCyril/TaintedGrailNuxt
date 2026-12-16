<script setup lang="ts">
// Retour au portail Cyrion Games, depuis n'importe quelle page. Lien normal (on quitte l'appli) :
// il ne déconnecte pas. Pastille flottante en haut à droite, hors du flux : aucune hauteur prise.
// Elle disparaît avec le reste en plein écran ; le volet Options garde alors le lien.
import { PORTAL_URL } from '~/utils/portal'
import { useTabletMode } from '~/composables/useTabletMode'

const route = useRoute()
const { tablet, barHidden } = useTabletMode()
const { fullscreen } = useFullscreen()
// La barre du bas cachée (plein écran de l'appli) ne concerne qu'Exploration et Carte en mode tablette
const appFull = computed(() => tablet.value && barHidden.value && /^\/campaigns\/\d+\/(explore|table)(\/|$)/.test(route.path))
// L'accueil porte déjà son propre lien dans son en-tête
const shown = computed(() => route.path !== '/' && !fullscreen.value && !appFull.value)
</script>

<template>
  <a v-if="shown" :href="PORTAL_URL" class="portal-link fixed right-2 z-20 min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-stone-900/90 border border-stone-500 text-stone-100 text-sm font-semibold shadow-lg hover:bg-stone-700" title="Retour au portail Cyrion Games" aria-label="Retour au portail Cyrion Games">
    <span aria-hidden="true">←</span>
    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" /></svg>
    Portail
  </a>
</template>

<style scoped>
.portal-link { top: calc(0.25rem + env(safe-area-inset-top)); }
</style>
