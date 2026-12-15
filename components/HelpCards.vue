<script setup lang="ts">
// Aides de jeu : les cartes Référence de la boîte, à consulter sans quitter l'appli.
// La liste vient de la définition du jeu (helpCards) ; les images sont servies par /content/aides/.
import type { HelpCard } from '~/utils/helpCards'

const props = defineProps<{ cards: HelpCard[] }>()
const emit = defineEmits<{ close: [] }>()
const current = ref(props.cards[0]?.slug ?? '')
const card = computed(() => props.cards.find(c => c.slug === current.value) ?? props.cards[0])
const large = ref(false) // pleine largeur, à faire défiler : pour lire les petites lignes
const missing = ref<string[]>([])
useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/80 flex items-stretch justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="help-title" @click.self="emit('close')">
      <div class="w-full max-w-5xl flex flex-col bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white overflow-hidden">
        <div class="flex items-center justify-between gap-2 p-3 border-b border-stone-600">
          <h2 id="help-title" class="text-lg font-bold text-amber-400">Aides de jeu</h2>
          <div class="flex gap-2">
            <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" :aria-pressed="large" @click="large = !large">{{ large ? 'Réduire' : 'Agrandir' }}</button>
            <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Fermer</button>
          </div>
        </div>
        <div class="flex-1 min-h-0 flex flex-col md:flex-row">
          <nav class="flex md:flex-col gap-2 p-3 overflow-auto md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-stone-600" aria-label="Cartes Référence">
            <button
                v-for="c in cards" :key="c.slug" type="button"
                class="min-h-[44px] px-3 rounded-lg border-2 text-left text-sm whitespace-nowrap md:whitespace-normal"
                :class="c.slug === current ? 'bg-stone-600 border-white font-semibold underline' : 'bg-stone-700 border-transparent'"
                :aria-current="c.slug === current ? 'true' : undefined"
                @click="current = c.slug"
            >{{ c.label }}</button>
          </nav>
          <div v-if="card" class="flex-1 min-h-0 overflow-auto p-3 flex flex-col items-center">
            <p v-if="missing.includes(card.slug)" class="p-3 rounded-lg border border-stone-500 text-sm" role="status">
              Image absente du serveur. {{ card.summary }}
            </p>
            <img
                v-else
                :key="card.slug" :src="`/content/aides/${card.slug}.jpg`" :alt="`${card.label} : ${card.summary}`"
                class="rounded-lg" :class="large ? 'w-full max-w-none' : 'max-h-full w-auto object-contain'"
                @error="missing.push(card.slug)"
            >
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
