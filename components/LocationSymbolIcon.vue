<script setup lang="ts">
// Dessin d'un symbole de carte Lieu (voir utils/locationSymbols.ts)
import type { LocationSymbol } from '~/utils/locationSymbols'
defineProps<{ symbol: LocationSymbol }>()
</script>

<template>
  <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path v-if="symbol === 'menhir'" d="M7 2h5l3 5-1 11H5L4 8z" />
    <path v-else-if="symbol === 'dream'" d="M15.5 13.5A7 7 0 018 3a7.5 7.5 0 109.5 9.6 7 7 0 01-2 .9z" />
    <path v-else-if="symbol === 'friendly'" d="M10 2l8 7h-2v9h-4v-5H8v5H4V9H2z" />
    <path v-else-if="symbol === 'hostile'" d="M10 2l8 7h-2v9H4V9H2zM7 10l2 2-2 2 1 1 2-2 2 2 1-1-2-2 2-2-1-1-2 2-2-2z" fill-rule="evenodd" />
    <path v-else-if="symbol === 'sanctuary'" d="M10 1l8 5v2H2V6zM4 9h2v7H4zm5 0h2v7H9zm5 0h2v7h-2zM2 17h16v2H2z" />
    <path v-else d="M11 1L4 11h5l-1 8 8-11h-5z" />
  </svg>
</template>
