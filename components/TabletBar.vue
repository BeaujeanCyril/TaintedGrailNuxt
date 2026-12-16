<script setup lang="ts">
// Barre du bas du mode tablette : les trois usages de la tablette à table, et le volet
// « Options » (réglages de l'écran, plein écran, changement de campagne).
// Fond opaque et filet marqué : on doit voir où finit la page.
import { useTabletMode } from '~/composables/useTabletMode'

// ownDrawer : l'écran fournit lui-même le volet Options (il y met ses réglages)
// overlay : la barre se superpose à la page au lieu de lui réserver sa place (la page garde alors toute sa hauteur)
const props = defineProps<{ campaignId: number; active: 'save' | 'explore' | 'secrets' | 'notes' | 'statuses' | 'campaign' | 'table'; ownDrawer?: boolean; overlay?: boolean }>()
const { optionsOpen, barHidden, topVisible } = useTabletMode()

// Dans Exploration seulement, la barre se cache d'elle-même après un moment sans y toucher. Elle ne revient
// pas par un simple toucher : seul un vrai geste la rappelle, un balayage de bas en haut qui part du bas de
// l'écran. Rien n'est affiché ni réservé pour cela et aucun toucher n'est capturé : le geste est seulement
// écouté (écouteurs passifs), le plateau reçoit ses touchers comme d'habitude. Ailleurs la barre reste toujours
// visible, de même qu'hors plein écran du navigateur (pris à l'ouverture de la campagne).
const HIDE_AFTER_MS = 2500
// Juste après être revenue, la barre ne reçoit aucun toucher : celui qui l'a fait revenir ne doit pas, en
// finissant, appuyer sur un onglet qui venait d'apparaître sous le doigt
const REVEAL_GUARD_MS = 400
// Gestes de la barre du bas et de la barre du haut, en plein écran : un balayage vertical (≥ 50 px, surtout droit,
// en moins de 700 ms) qui part d'une fiche de personnage ou d'une des deux barres. Le sens décide, l'état de la barre aussi.
//  - moitié basse (fiche du bas ou barre du bas) : de bas en haut montre la barre du bas, de haut en bas la cache
//  - moitié haute (fiche du haut ou barre du haut) : de haut en bas montre la barre du haut, de bas en haut la cache
const SWIPE_PX = 50
const SWIPE_MAX_MS = 700
// Sans fiches à l'écran (masquées, aucun personnage, page d'un lieu), deux bandes de bord, à gauche et à droite,
// tiennent lieu de colonne de fiches pour les mêmes gestes : sans elles les barres cachées ne reviendraient jamais.
// Elles commencent un peu à l'intérieur du bord (le bord extrême appartient au geste « retour » d'Android) et
// ne capturent rien : le geste est seulement écouté.
const EDGE_INSET_PX = 24
const EDGE_WIDTH_PX = 48
function inEdgeBand(x: number) {
  const w = window.innerWidth
  return (x >= EDGE_INSET_PX && x <= EDGE_INSET_PX + EDGE_WIDTH_PX) || (x <= w - EDGE_INSET_PX && x >= w - EDGE_INSET_PX - EDGE_WIDTH_PX)
}
const noSheetOnScreen = () => !document.querySelector('[data-player-column]')
// Le repli et le balayage ne valent qu'en plein écran du navigateur ; en dehors, la barre reste toujours
// visible, comme sur les autres pages. L'état suit le plein écran en direct (entrée ou sortie, sans rechargement).
const { fullscreen } = useFullscreen()
const autoHide = computed(() => props.active === 'explore' && fullscreen.value)
const hidden = computed(() => autoHide.value && barHidden.value)
const guarded = ref(false)
let hideTimer: ReturnType<typeof setTimeout> | null = null
let guardTimer: ReturnType<typeof setTimeout> | null = null

function armTimer() {
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    // Le volet Options ouvert garde la barre : il s'arrête juste au-dessus d'elle
    if (optionsOpen.value) return armTimer()
    barHidden.value = true
  }, HIDE_AFTER_MS)
}
function wake() {
  if (!autoHide.value) return
  if (barHidden.value) {
    barHidden.value = false
    guarded.value = true
    if (guardTimer) clearTimeout(guardTimer)
    guardTimer = setTimeout(() => { guarded.value = false }, REVEAL_GUARD_MS)
  }
  armTimer()
}
watch(optionsOpen, wake)
// Toucher la barre elle-même (elle est visible) repousse son repli
function keepAwake() {
  if (autoHide.value && !barHidden.value) armTimer()
}
// Les fiches et les barres ne sont pas le plateau : aucun geste du plateau n'est concerné
type Seat = 'bottom' | 'top'
let swipe: { x: number; y: number; t: number; seat: Seat; scroller: HTMLElement | null; scrollTop: number } | null = null
// La fiche défile-t-elle vraiment ? (contenu plus haut que la fiche) : on suit son défilement pour ne pas le prendre pour un balayage
function scrollerOf(el: Element): HTMLElement | null {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const h = n as HTMLElement
    if (h.scrollHeight > h.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(h).overflowY)) return h
    if (h.hasAttribute('data-player-column')) break
  }
  return null
}
function onTouchBegin(e: TouchEvent) {
  swipe = null
  if (e.touches.length !== 1) return
  const t = e.touches[0]
  const target = e.target as Element | null
  if (!target?.closest) return
  const inBottomBar = !!target.closest('nav.tablet-bar')
  const inTopBar = !!target.closest('header.tablet-top')
  const onSheet = !!target.closest('[data-player-column]')
  // Bande de bord : seulement sans fiches à l'écran, et jamais sur un volet ou une fenêtre ouverts
  const onEdge = !onSheet && !target.closest('aside, [role="dialog"]') && noSheetOnScreen() && inEdgeBand(t.clientX)
  if (!inBottomBar && !inTopBar && !onSheet && !onEdge) return
  const seat: Seat = inBottomBar ? 'bottom' : inTopBar ? 'top' : t.clientY >= window.innerHeight / 2 ? 'bottom' : 'top'
  const scroller = onSheet ? scrollerOf(target) : null
  swipe = { x: t.clientX, y: t.clientY, t: Date.now(), seat, scroller, scrollTop: scroller?.scrollTop ?? 0 }
}
function hideBottom() { if (!optionsOpen.value) barHidden.value = true }
function onTouchTrack(e: TouchEvent) {
  if (!swipe) return
  if (e.touches.length !== 1) { swipe = null; return }
  if (swipe.scroller && swipe.scroller.scrollTop !== swipe.scrollTop) { swipe = null; return }
  const t = e.touches[0]
  const up = swipe.y - t.clientY // > 0 : vers le haut
  const dx = Math.abs(t.clientX - swipe.x)
  if (Date.now() - swipe.t > SWIPE_MAX_MS) { swipe = null; return }
  if (Math.abs(up) < SWIPE_PX) return
  if (Math.abs(up) > 1.5 * dx) {
    if (swipe.seat === 'bottom') { if (up > 0) { if (barHidden.value) wake() } else if (!barHidden.value) hideBottom() }
    else if (up < 0) { if (!topVisible.value) topVisible.value = true } else if (topVisible.value) topVisible.value = false
  }
  swipe = null
}
function onTouchStop() { swipe = null }
// Recours au clavier, hors d'un champ de saisie. Flèche haut : cache la barre du haut si elle est visible, sinon
// montre la barre du bas. Flèche bas : cache la barre du bas si elle est visible, sinon montre la barre du haut.
function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  const el = e.target as HTMLElement | null
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
  if (e.key === 'ArrowUp') { if (topVisible.value) topVisible.value = false; else if (barHidden.value) wake() }
  else if (!barHidden.value) hideBottom()
  else topVisible.value = true
}
// Le clic qui termine le toucher de réveil est avalé : il tombait sur un onglet apparu sous le doigt
function onNavClick(e: Event) {
  if (!guarded.value) return
  e.preventDefault()
  e.stopPropagation()
}
// Le volet ne suit pas d'un écran à l'autre
onMounted(() => { optionsOpen.value = false })

// Glisser le doigt de côté passe à l'onglet voisin de la barre. Écouté sur toute la fenêtre ;
// le plateau, les fenêtres et les champs de saisie gardent leurs propres gestes (voir useSwipe).
const { onTouchStart, onTouchEnd } = useSwipe((direction) => {
  // Le toucher qui vient de faire revenir la barre n'est pas un geste de navigation
  if (guarded.value) return false
  const i = tabs.value.findIndex(t => t.key === props.active) + (direction === 'next' ? 1 : -1)
  if (!tabs.value[i]) return false
  navigateTo(tabs.value[i].to)
})
// Écouteurs du balayage de rappel : posés seulement quand le repli automatique est actif (plein écran, Exploration)
function enableAutoHide() {
  // Passifs et en capture : on ne bloque rien, le toucher atteint le plateau normalement
  window.addEventListener('touchstart', onTouchBegin, { passive: true, capture: true })
  window.addEventListener('touchmove', onTouchTrack, { passive: true, capture: true })
  window.addEventListener('touchend', onTouchStop, { passive: true, capture: true })
  window.addEventListener('touchcancel', onTouchStop, { passive: true, capture: true })
  window.addEventListener('keydown', onKey)
  armTimer()
}
function disableAutoHide() {
  window.removeEventListener('touchstart', onTouchBegin, { capture: true })
  window.removeEventListener('touchmove', onTouchTrack, { capture: true })
  window.removeEventListener('touchend', onTouchStop, { capture: true })
  window.removeEventListener('touchcancel', onTouchStop, { capture: true })
  window.removeEventListener('keydown', onKey)
  if (hideTimer) clearTimeout(hideTimer)
  if (guardTimer) clearTimeout(guardTimer)
  hideTimer = guardTimer = null
  swipe = null
  guarded.value = false
  barHidden.value = false
  topVisible.value = false
}
watch(autoHide, (on) => { if (on) enableAutoHide(); else disableAutoHide() })
onMounted(() => {
  window.addEventListener('touchstart', onTouchStart, { passive: true })
  window.addEventListener('touchend', onTouchEnd, { passive: true })
  barHidden.value = false
  if (autoHide.value) enableAutoHide()
})
onBeforeUnmount(() => {
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchend', onTouchEnd)
  disableAutoHide()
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
  <!-- Réserve la place de la barre en bas de la page, pour que rien ne reste dessous (sauf si elle se superpose) -->
  <div v-if="!overlay" class="tablet-bar-space" aria-hidden="true" />
  <!-- Le volet reste disponible en plein écran : le bouton « Options » de la barre l'ouvre -->
  <TabletOptionsDrawer v-if="!ownDrawer" />
  <!-- La page Campagne (chapitre, sauvegardes, automatismes) se trouve dans le volet Options -->
  <nav
      @pointerdown.capture="keepAwake" @keydown.capture="keepAwake"
      class="tablet-bar fixed bottom-0 inset-x-0 z-40 bg-stone-900 border-t-2 border-amber-700 shadow-[0_-6px_16px_rgba(0,0,0,0.6)]"
      @click.capture="onNavClick"
      :class="{ 'bar-hidden': hidden }"
      :aria-hidden="hidden ? 'true' : undefined"
      :inert="hidden"
      aria-label="Navigation de la campagne"
  >
    <!-- Écran étroit : les entrées gardent une largeur lisible (texte 12 px) et la barre défile de côté -->
    <ul class="flex overflow-x-auto">
      <li v-for="t in tabs" :key="t.key" class="flex-1 min-w-[76px]">
        <NuxtLink
            :to="t.to"
            class="h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold border-t-4"
            :class="active === t.key ? 'text-amber-400 bg-amber-900/30 border-white font-bold' : 'text-stone-300 border-transparent'"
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
            :class="optionsOpen || active === 'campaign' ? 'text-amber-400 bg-amber-900/30 border-white font-bold' : 'text-stone-300 border-transparent'"
            :aria-expanded="optionsOpen"
            @click="optionsOpen = !optionsOpen"
        >
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10m4 0h2M4 12h2m4 0h10M4 18h10m4 0h2M14 4v4M6 10v4M14 16v4" /></svg>
          Options
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
/* 3.5rem de barre, 2px de filet, et l'encoche basse des tablettes sans bouton */
.tablet-bar { padding-bottom: env(safe-area-inset-bottom); transition: transform 0.25s ease, visibility 0s linear 0s; }
/* Cachée : sortie sous l'écran, puis hors du toucher et de la lecture d'écran (aucune zone fantôme) */
.tablet-bar.bar-hidden { transform: translateY(110%); visibility: hidden; transition: transform 0.25s ease, visibility 0s linear 0.25s; }
@media (prefers-reduced-motion: reduce) {
  .tablet-bar, .tablet-bar.bar-hidden { transition: none; }
}
.tablet-bar-space { height: calc(3.5rem + 2px + env(safe-area-inset-bottom)); flex: none; }
</style>
