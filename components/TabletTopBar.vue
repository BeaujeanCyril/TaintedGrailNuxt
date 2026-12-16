<script setup lang="ts">
// Barre du haut d'Exploration, en plein écran seulement : elle descend d'un balayage de haut en bas parti d'une
// fiche de personnage de la moitié haute de l'écran (voir TabletBar), puis se replie d'elle-même après un moment
// sans y toucher. Elle reste tant qu'un panneau (fenêtre) est ouvert. Elle réutilise les outils existants :
// Fin de journée, Actions et dons, Gains et pertes, jeton et dé, Historique, Automatismes et Cadrans (CampaignTools en mode barre, les deux derniers dans un panneau), plein écran.
import { useTabletMode } from '~/composables/useTabletMode'
import { useFullscreen } from '~/composables/useFullscreen'

defineProps<{ campaign: any; locationNames?: Record<number, { name: string }> }>()
const emit = defineEmits<{ changed: [] }>()
const { topVisible, optionsOpen } = useTabletMode()
const { toggleFullscreen, supported: fsSupported } = useFullscreen()

const HIDE_AFTER_MS = 2500
const el = ref<HTMLElement | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

// Un panneau ouvert la garde affichée. Les fenêtres (role dialog) et les volets latéraux (Historique…) sont
// téléportés dans le body : on les cherche dans la page
function hasOpenPanel() {
  return !!document.querySelector('[role="dialog"], body > aside')
}
function arm() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    if (optionsOpen.value || hasOpenPanel()) return arm()
    topVisible.value = false
  }, HIDE_AFTER_MS)
}
// La barre ne recouvre pas les fiches : elle s'arrête entre les deux colonnes, pour qu'on puisse encore balayer dessus
const insets = ref({ left: '0px', right: '0px' })
function measure() {
  const cols = [...document.querySelectorAll('[data-player-column]')].map(c => c.getBoundingClientRect())
  const mid = window.innerWidth / 2
  const left = Math.max(0, ...cols.filter(r => r.right <= mid).map(r => r.right))
  const right = Math.max(0, ...cols.filter(r => r.left > mid).map(r => window.innerWidth - r.left))
  insets.value = { left: `${Math.round(left)}px`, right: `${Math.round(right)}px` }
}
watch(topVisible, (on) => { if (on) { measure(); arm() } else if (timer) clearTimeout(timer) })
onBeforeUnmount(() => { if (timer) clearTimeout(timer); topVisible.value = false })
const reload = () => window.location.reload()
// Même style que les boutons d'outils (CampaignTools) : pictogramme et court libellé de 12 px dessous
const ibtn = 'min-h-[48px] min-w-[72px] px-2 shrink-0 flex flex-col items-center justify-center gap-0 bg-stone-700 hover:bg-stone-600 rounded-lg text-white text-xs font-semibold leading-tight whitespace-nowrap'
</script>

<template>
  <header
      ref="el"
      class="tablet-top fixed top-0 z-40 bg-stone-900 border-b-2 border-amber-700 shadow-[0_6px_16px_rgba(0,0,0,0.6)]"
      :class="{ 'top-hidden': !topVisible }"
      :style="insets"
      :aria-hidden="topVisible ? undefined : 'true'"
      :inert="!topVisible"
      aria-label="Outils de la partie"
      @pointerdown.capture="topVisible && arm()" @keydown.capture="topVisible && arm()"
  >
    <div class="flex flex-nowrap items-center gap-2 px-2 py-1 overflow-x-auto">
      <button type="button" :class="ibtn" aria-label="Rafraîchir la page" title="Rafraîchir la page (équivalent de F5)" @click="reload"><PictoIcon name="refresh" small />Rafraîchir</button>
      <button v-if="fsSupported" type="button" :class="ibtn" aria-label="Quitter le plein écran" title="Quitter le plein écran" @click="toggleFullscreen"><PictoIcon name="fullscreen-exit" small />Quitter</button>
      <CampaignTools :campaign="campaign" :location-names="locationNames" compact play bar @changed="emit('changed')" />
    </div>
  </header>
</template>

<style scoped>
.tablet-top { transition: transform 0.25s ease, visibility 0s linear 0s; }
/* Cachée : remontée hors de l'écran puis retirée du toucher et de la lecture d'écran. Le transform n'existe que
   cachée : visible, il ne devient pas le repère des fenêtres fixes que la barre ouvre. */
.tablet-top.top-hidden { transform: translateY(-110%); visibility: hidden; transition: transform 0.25s ease, visibility 0s linear 0.25s; }
@media (prefers-reduced-motion: reduce) {
  .tablet-top, .tablet-top.top-hidden { transition: none; }
}
</style>
