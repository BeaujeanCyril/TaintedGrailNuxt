<script setup lang="ts">
// Les deux espaces d'une campagne : l'état de la partie, et ce qu'on fait pendant la partie
import { useTabletMode } from '~/composables/useTabletMode'

defineProps<{ campaignId: number; active: 'save' | 'explore' | 'table' | 'secrets' | 'notes' | 'board' | 'campaign' }>()
const { setTablet } = useTabletMode()
</script>

<template>
  <nav class="mt-4 flex flex-wrap gap-2" aria-label="Espaces de la campagne">
    <NuxtLink
        :to="`/campaigns/${campaignId}`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'save' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'save' ? 'page' : undefined"
    >Joueurs</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/explore`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'explore' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'explore' ? 'page' : undefined"
    >Exploration</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/secrets`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'secrets' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'secrets' ? 'page' : undefined"
    >Secrets et statuts</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/notes`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'notes' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'notes' ? 'page' : undefined"
    >Notes</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/board`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'board' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'board' ? 'page' : undefined"
    >Plateau</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/campaign`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'campaign' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'campaign' ? 'page' : undefined"
    >Campagne</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/table`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'table' ? 'bg-amber-600 text-white underline ring-2 ring-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'table' ? 'page' : undefined"
    >Écran du groupe</NuxtLink>
    <button
        type="button"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold border border-stone-500 text-stone-200 hover:bg-stone-700"
        title="Tablette posée sur la table : barre de navigation en bas, en-têtes masqués"
        @click="setTablet(true)"
    >Mode tablette</button>
  </nav>
</template>
