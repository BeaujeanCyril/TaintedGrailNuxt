<script setup lang="ts">
// Pictogrammes sobres de la barre du haut : reconnaissables à leur forme, jamais à leur couleur.
// L'élément qui les porte donne le nom accessible (aria-label et title).
defineProps<{ name: 'refresh' | 'fullscreen' | 'fullscreen-exit' | 'd6' | 'guardian' | 'token' | 'actions' | 'gains' | 'day' | 'history' | 'automation' | 'dials'; small?: boolean }>()
</script>

<template>
  <svg :class="small ? 'w-5 h-5' : 'w-7 h-7'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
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
    <!-- Dé Gardien : cube en perspective dont la face avant porte le bouclier du gardien (celui du plateau) -->
    <template v-else-if="name === 'guardian'">
      <rect x="3" y="8" width="13" height="13" rx="1.5" />
      <path d="M7 8V5.5A1.5 1.5 0 0 1 8.5 4H19a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 1-1.5 1.5H16" />
      <path d="M16 8l4.5-4" />
      <path transform="translate(9.5 10) scale(0.5) translate(-10 -1)" d="M10 1l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V4z" fill="currentColor" stroke="none" />
    </template>
    <!-- Pièce de monnaie : disque épais, anneau intérieur, couronne au centre, tranche en dessous -->
    <template v-else-if="name === 'token'">
      <circle cx="12" cy="10.5" r="8" />
      <path d="M4 10.5v2.5a8 8 0 0 0 16 0v-2.5" />
      <circle cx="12" cy="10.5" r="5" />
      <path d="M9.3 12.4v-3.2l1.4 1.1 1.3-1.9 1.3 1.9 1.4-1.1v3.2z" fill="currentColor" stroke-width="1" />
    </template>
    <!-- Actions et dons : éclair -->
    <template v-else-if="name === 'actions'">
      <path d="M13.5 2.5L5 13.5h6.2L10 21.5l9-11.5h-6.4z" />
    </template>
    <!-- Fin de journée : soleil qui se lève ou se couche sur l'horizon, avec ses rayons -->
    <template v-else-if="name === 'day'">
      <path d="M3 18h18" />
      <path d="M7 18a5 5 0 0 1 10 0" />
      <path d="M12 6.5V9M4.6 11.2l1.8 1.5M19.4 11.2l-1.8 1.5" />
      <path d="M8.5 21h7" />
    </template>
    <!-- Historique : horloge dont la flèche circulaire revient en arrière -->
    <template v-else-if="name === 'history'">
      <path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v5h5" />
      <path d="M12 7.5V12l3 2" />
    </template>
    <!-- Automatismes : trois curseurs réglables -->
    <template v-else-if="name === 'automation'">
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="9" cy="7" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="8" cy="17" r="2" fill="currentColor" />
    </template>
    <!-- Cadrans : disque gradué dont l'aiguille pointe vers une valeur -->
    <template v-else-if="name === 'dials'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12l3.5-4.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <path d="M12 3.5v1.8M20.5 12h-1.8M12 20.5v-1.8M3.5 12h1.8" />
    </template>
    <!-- Gains et pertes : plus et moins dans un cadre arrondi, séparés par une diagonale -->
    <template v-else>
      <rect x="3" y="3" width="18" height="18" rx="4.5" />
      <path d="M8.5 6.5v5M6 9h5" />
      <path d="M13 15.5h5" />
      <path d="M6 18.5L18 5.5" />
    </template>
  </svg>
</template>
