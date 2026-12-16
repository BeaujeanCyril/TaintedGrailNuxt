<script setup lang="ts">
// Symboles d'une carte Lieu, affichés à côté de son numéro.
// Le menhir se colore quand un menhir actif s'y trouve, avec son cadran (voir utils/rules/menhirs.ts).
// Sur l'écran du lecteur (clickable), deux symboles ouvrent une fenêtre : menhir et rêve.
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'
import type { LocationSymbol } from '~/utils/locationSymbols'

export type TileAction = 'menhir' | 'dream'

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
  lightning: 'text-yellow-300',
  sanctuary: 'text-sky-300'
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
  inset: calc(-0.5rem - 1px); /* 28 px + 2 × 8 px = 44 px de zone tactile ; le 1 px compense la bordure du menhir actif (mesuré 42 px sans lui) */
}
.symbol-button:hover {
  outline-color: rgb(251 191 36);
}
</style>
