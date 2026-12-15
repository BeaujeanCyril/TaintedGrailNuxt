<script setup lang="ts">
// Barre du bas du mode tablette : les trois usages de la tablette à table, le plein écran,
// et le retour à la vue classique. Fond opaque et filet marqué : on doit voir où finit la page.
import { useFullscreen } from '~/composables/useFullscreen'
import { useTabletMode } from '~/composables/useTabletMode'

const props = defineProps<{ campaignId: number; active: 'save' | 'explore' | 'table' }>()
const { setTablet } = useTabletMode()
const { fullscreen, supported, toggleFullscreen } = useFullscreen()

const tabs = computed(() => [
  { key: 'table', label: 'Plateau', to: `/campaigns/${props.campaignId}/table`, icon: 'M9 20l-5.4-2.7A1 1 0 013 16.4V5.6a1 1 0 011.4-.9L9 7m0 13l6-3m-6 3V7m6 10l4.6 2.3a1 1 0 001.4-.9V7.6a1 1 0 00-.6-.9L15 4m0 13V4m0 0L9 7' },
  { key: 'explore', label: 'Exploration', to: `/campaigns/${props.campaignId}/explore`, icon: 'M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13C19.8 18.5 18.2 18 16.5 18s-3.3.5-4.5 1.25' },
  { key: 'save', label: 'Fiche', to: `/campaigns/${props.campaignId}`, icon: 'M17 20h5v-2a3 3 0 00-5.4-1.9M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.9M7 20H2v-2a3 3 0 015.4-1.9M7 20v-2c0-.7.1-1.3.4-1.9m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' }
])
</script>

<template>
  <!-- Réserve la place de la barre en bas de la page, pour que rien ne reste dessous -->
  <div class="tablet-bar-space" aria-hidden="true" />
  <nav class="tablet-bar fixed bottom-0 inset-x-0 z-40 bg-stone-900 border-t-2 border-amber-700 shadow-[0_-6px_16px_rgba(0,0,0,0.6)]" aria-label="Mode tablette">
    <ul class="grid" :class="supported ? 'grid-cols-5' : 'grid-cols-4'">
      <li v-for="t in tabs" :key="t.key">
        <NuxtLink
            :to="t.to"
            class="h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold"
            :class="active === t.key ? 'text-amber-400 bg-amber-900/30' : 'text-stone-300'"
            :aria-current="active === t.key ? 'page' : undefined"
        >
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path :d="t.icon" /></svg>
          {{ t.label }}
        </NuxtLink>
      </li>
      <li v-if="supported">
        <button type="button" class="w-full h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-stone-300" :aria-pressed="fullscreen" @click="toggleFullscreen">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="fullscreen ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'" />
          </svg>
          {{ fullscreen ? 'Réduire' : 'Plein écran' }}
        </button>
      </li>
      <li>
        <button type="button" class="w-full h-14 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-stone-300" @click="setTablet(false)">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          Vue classique
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
/* 3.5rem de barre, 2px de filet, et l'encoche basse des tablettes sans bouton */
.tablet-bar { padding-bottom: env(safe-area-inset-bottom); }
.tablet-bar-space { height: calc(3.5rem + 2px + env(safe-area-inset-bottom)); flex: none; }
</style>
