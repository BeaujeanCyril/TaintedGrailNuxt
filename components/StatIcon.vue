<script setup lang="ts">
// Une grandeur du jeu (énergie, santé, terreur, ressources, caractéristiques…) montrée par son seul
// pictogramme, sans texte visible : Cyril a levé pour elles la règle « jamais l'icône seule ».
// Le nom reste lu par les lecteurs d'écran et montré en infobulle. size : côté en pixels.
import { gameIcon } from '~/utils/gameIcons'
const RESOURCES = ['food', 'wealth', 'reputation', 'experience', 'magic', 'prosperity'] as const
type ResourceName = typeof RESOURCES[number]
const props = withDefaults(defineProps<{ name: string; label: string; size?: number }>(), { size: 24 })
const resource = computed(() => (RESOURCES as readonly string[]).includes(props.name) ? (props.name as ResourceName) : null)
const game = computed(() => gameIcon(props.name))
const px = computed(() => `${props.size}px`)
</script>

<template>
  <span class="inline-flex items-center align-middle" :title="label" role="img" :aria-label="label">
    <ResourceIcon v-if="resource" :name="resource" class="flex-shrink-0" :style="{ width: px, height: px }" />
    <GameIcon v-else-if="game" :name="game" class="flex-shrink-0" :style="{ width: px, height: px }" />
    <span v-else>{{ label }}</span>
  </span>
</template>
