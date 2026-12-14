<script setup lang="ts">
// Les deux espaces d'une campagne : l'état de la partie, et ce qu'on fait pendant la partie
defineProps<{ campaignId: number; active: 'save' | 'explore' | 'table' }>()
</script>

<template>
  <nav class="mt-4 flex flex-wrap gap-2" aria-label="Espaces de la campagne">
    <NuxtLink
        :to="`/campaigns/${campaignId}`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'save' ? 'bg-amber-600 text-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'save' ? 'page' : undefined"
    >Fiche de sauvegarde</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/explore`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'explore' ? 'bg-amber-600 text-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'explore' ? 'page' : undefined"
    >Exploration</NuxtLink>
    <NuxtLink
        :to="`/campaigns/${campaignId}/table`"
        class="min-h-[44px] px-4 flex items-center rounded-lg font-semibold transition-colors"
        :class="active === 'table' ? 'bg-amber-600 text-white' : 'bg-stone-700/60 text-stone-300 hover:bg-stone-700'"
        :aria-current="active === 'table' ? 'page' : undefined"
    >Écran du groupe</NuxtLink>
  </nav>
</template>
