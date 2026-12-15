<script setup lang="ts">
// Onglets en colonne étroite sur le bord gauche, libellés écrits à la verticale (de bas en haut) :
// ils ne prennent presque rien à la largeur et rien à la hauteur. L'onglet ouvert se reconnaît à son
// filet blanc, son fond et son soulignement, pas à sa couleur.
defineProps<{ items: { key: string; label: string; count?: number }[]; active: string; label: string }>()
defineEmits<{ select: [key: string] }>()
</script>

<template>
  <nav class="side-tabs shrink-0 w-12 flex flex-col bg-stone-900 border-r border-stone-700" :aria-label="label">
    <button
        v-for="i in items" :key="i.key" type="button"
        class="flex-1 min-h-[6rem] w-12 flex flex-col items-center justify-center gap-2 border-l-4 font-semibold text-sm"
        :class="active === i.key ? 'border-white bg-stone-800 text-white underline' : 'border-transparent text-stone-300 hover:bg-stone-800'"
        :aria-current="active === i.key ? 'page' : undefined"
        @click="$emit('select', i.key)"
    >
      <span v-if="i.count !== undefined" class="px-1.5 rounded bg-black/50 text-xs font-normal no-underline">{{ i.count }}</span>
      <span class="vertical whitespace-nowrap">{{ i.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.vertical { writing-mode: vertical-rl; transform: rotate(180deg); }
</style>
