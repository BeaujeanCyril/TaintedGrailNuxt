<script setup lang="ts">
// Pictogrammes sobres de la barre du haut : reconnaissables à leur forme, jamais à leur couleur.
// L'élément qui les porte donne le nom accessible (aria-label et title).
defineProps<{ name: 'refresh' | 'fullscreen' | 'fullscreen-exit' | 'd6' | 'guardian' | 'token' }>()
</script>

<template>
  <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <!-- Rafraîchir : flèche en cercle -->
    <template v-if="name === 'refresh'">
      <path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v5h-5" />
    </template>
    <!-- Plein écran : quatre coins qui s'écartent -->
    <template v-else-if="name === 'fullscreen'">
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    </template>
    <!-- Quitter le plein écran : quatre coins qui se rapprochent -->
    <template v-else-if="name === 'fullscreen-exit'">
      <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
    </template>
    <!-- Dé à six faces : carré, cinq points -->
    <template v-else-if="name === 'd6'">
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
    </template>
    <!-- Dé Gardien : hexagone et croix des points cardinaux -->
    <template v-else-if="name === 'guardian'">
      <path d="M12 2.5l8 4.5v10l-8 4.5-8-4.5V7z" />
      <path d="M12 7v10M7 12h10" /><path d="M10.2 8.8L12 7l1.8 1.8" />
    </template>
    <!-- Jeton : disque à bord double, entaille au centre -->
    <template v-else>
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" />
      <path d="M12 8.5v7M9 12h6" />
    </template>
  </svg>
</template>
