<script setup lang="ts">
// Pictogrammes des ressources d'un personnage : dessins maison sobres, reconnaissables à leur forme
// (jamais à leur couleur). L'élément qui les porte donne le nom accessible (aria-label et title).
defineProps<{ name: 'food' | 'wealth' | 'reputation' | 'experience' | 'magic' | 'prosperity' }>()
</script>

<template>
  <svg fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <!-- Nourriture : une pomme et sa feuille -->
    <template v-if="name === 'food'">
      <path d="M12 8.5c-1.5-1.3-6-1.5-6 3.5 0 4 2.5 8 6 8s6-4 6-8c0-5-4.5-4.8-6-3.5z" />
      <path d="M12 8.5c0-2 .5-3.5 2.5-4.5" />
    </template>
    <!-- Richesse : une bourse nouée -->
    <template v-else-if="name === 'wealth'">
      <path d="M9 3.5l1.5 2.5h3L15 3.5" />
      <path d="M8.5 6.5h7" />
      <path d="M9.5 6.5C5 9.5 4 12.5 4 15a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5c0-2.5-1-5.5-5.5-8.5" />
    </template>
    <!-- Réputation : un fanion sur sa hampe -->
    <template v-else-if="name === 'reputation'">
      <path d="M6 21V3" />
      <path d="M6 4h12l-3 4 3 4H6" />
    </template>
    <!-- Expérience : un livre ouvert -->
    <template v-else-if="name === 'experience'">
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
      <path d="M12 6.5v13" />
    </template>
    <!-- Magie : une fiole -->
    <template v-else-if="name === 'magic'">
      <path d="M9.5 3h5" />
      <path d="M10.5 3v5.5L5.5 17a2.5 2.5 0 0 0 2.2 3.5h8.6a2.5 2.5 0 0 0 2.2-3.5l-5-8.5V3" />
      <path d="M8 15h8" />
    </template>
    <!-- Prospérité : une jeune pousse -->
    <template v-else>
      <path d="M12 21v-9" />
      <path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6z" />
      <path d="M12 14c0-3 2.5-5 6-5 0 3-2.5 5-6 5z" />
    </template>
  </svg>
</template>
