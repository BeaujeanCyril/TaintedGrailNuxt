<script setup lang="ts">
// Une icône officielle du jeu (utils/gameIcons.ts). label : son nom, lu par un lecteur d'écran et montré
// en infobulle ; laissez-le vide quand le nom est déjà écrit à côté. Si l'image manque, rien ne s'affiche.
import { gameIconUrl, type GameIconName } from '~/utils/gameIcons'
defineProps<{ name: GameIconName; label?: string }>()
const broken = ref(false)
</script>

<template>
  <img v-if="!broken" :src="gameIconUrl(name)" :alt="label ?? ''" :title="label || undefined" class="inline-block w-5 h-5 object-contain flex-shrink-0" loading="lazy" @error="broken = true" />
  <span v-else-if="label" class="sr-only">{{ label }}</span>
</template>
