<script setup lang="ts">
// Symboles d'une carte Lieu, affichés à côté de son numéro.
// Le menhir se colore quand un menhir actif s'y trouve, avec son cadran (voir utils/rules/menhirs.ts).
// Sur l'écran du lecteur (clickable), trois symboles ouvrent une fenêtre : exploration, menhir, rêve.
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'
import type { LocationSymbol } from '~/utils/locationSymbols'

export type TileAction = 'explore' | 'menhir' | 'dream'

const props = defineProps<{
  symbols: LocationSymbol[]                          // symboles imprimés sur la carte
  labels: { key: LocationSymbol; label: string }[]   // leur nom dans ce jeu
  dials: MenhirDial[]                                // cadrans des menhirs posés sur ce lieu
  showInactive: boolean                              // faux : on ne garde que les menhirs actifs (carte « immaculée »)
  clickable?: boolean
  menhirClickable?: boolean                          // le jeu a une fenêtre de menhir
}>()
const emit = defineEmits<{ open: [action: TileAction] }>()

const COLORS: Record<LocationSymbol, string> = {
  menhir: 'text-stone-300',
  dream: 'text-indigo-200',
  friendly: 'text-emerald-300',
  hostile: 'text-red-400',
  lightning: 'text-yellow-300'
}

const active = computed(() => props.dials.filter(isMenhirActive))
const menhirLabel = computed(() => props.labels.find(l => l.key === 'menhir')?.label ?? 'Menhir')
// Un menhir actif remplace le symbole gris ; un menhir posé le fait apparaître même si la carte ne le porte pas
const shown = computed(() => props.labels.filter(l =>
  l.key === 'menhir'
    ? !active.value.length && (props.symbols.includes('menhir') || props.dials.length > 0)
    : props.symbols.includes(l.key)))

function actionOf(key: LocationSymbol): TileAction | null {
  if (!props.clickable) return null
  if (key === 'menhir') return props.menhirClickable ? 'menhir' : null
  return key === 'dream' ? 'dream' : null
}
</script>

<template>
  <button
      v-if="clickable && showInactive"
      type="button"
      class="symbol symbol-button bg-amber-600 text-white"
      title="Explorer ce lieu"
      @click.stop="emit('open', 'explore')"
  >
    <svg class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 1a9 9 0 100 18 9 9 0 000-18zm4 5l-2.5 5.5L6 14l2.5-5.5z" fill-rule="evenodd" />
    </svg>
    <span class="sr-only">Explorer ce lieu</span>
  </button>
  <component
      :is="actionOf('menhir') ? 'button' : 'span'"
      v-for="(dial, i) in active"
      :key="`a${i}`"
      :type="actionOf('menhir') ? 'button' : undefined"
      class="symbol bg-emerald-600 text-white border border-white/80"
      :class="actionOf('menhir') ? 'symbol-button' : ''"
      :title="`${menhirLabel} actif, cadran ${dial}`"
      @click="actionOf('menhir') && ($event.stopPropagation(), emit('open', 'menhir'))"
  >
    <LocationSymbolIcon symbol="menhir" />
    <span>{{ dial }}</span>
    <span class="sr-only">{{ menhirLabel }} actif</span>
  </component>
  <template v-if="showInactive">
    <component
        :is="actionOf(s.key) ? 'button' : 'span'"
        v-for="s in shown"
        :key="s.key"
        :type="actionOf(s.key) ? 'button' : undefined"
        class="symbol bg-black/70"
        :class="[COLORS[s.key], actionOf(s.key) ? 'symbol-button' : '']"
        :title="s.key === 'menhir' ? `${s.label} inactif` : s.label"
        @click="actionOf(s.key) && ($event.stopPropagation(), emit('open', actionOf(s.key)!))"
    >
      <LocationSymbolIcon :symbol="s.key" />
      <span class="sr-only">{{ s.label }}</span>
    </component>
  </template>
</template>

<style scoped>
.symbol {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  height: 1.25rem;
  padding: 0 0.25rem;
  border-radius: 0.25rem;
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1;
}
/* Symbole cliquable : un peu plus grand, et une zone de toucher élargie autour */
.symbol-button {
  position: relative;
  height: 1.75rem;
  padding: 0 0.4rem;
  cursor: pointer;
  outline: 1px solid rgb(255 255 255 / 0.5);
}
.symbol-button::before {
  content: '';
  position: absolute;
  inset: -0.4rem;
}
.symbol-button:hover {
  outline-color: rgb(251 191 36);
}
</style>
