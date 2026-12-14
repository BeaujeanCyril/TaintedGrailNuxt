<script setup lang="ts">
// Symboles d'une carte Lieu, affichés à côté de son numéro.
// Le menhir se colore quand un menhir actif s'y trouve, avec son cadran (voir utils/rules/menhirs.ts).
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'
import type { LocationSymbol } from '~/utils/locationSymbols'

const props = defineProps<{
  symbols: LocationSymbol[]                          // symboles imprimés sur la carte
  labels: { key: LocationSymbol; label: string }[]   // leur nom dans ce jeu
  dials: MenhirDial[]                                // cadrans des menhirs posés sur ce lieu
  showInactive: boolean                              // faux : on ne garde que les menhirs actifs (carte « immaculée »)
}>()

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
</script>

<template>
  <span
      v-for="(dial, i) in active"
      :key="`a${i}`"
      class="symbol bg-emerald-600 text-white border border-white/80"
      :title="`${menhirLabel} actif, cadran ${dial}`"
  >
    <LocationSymbolIcon symbol="menhir" />
    <span>{{ dial }}</span>
    <span class="sr-only">{{ menhirLabel }} actif</span>
  </span>
  <template v-if="showInactive">
    <span v-for="s in shown" :key="s.key" class="symbol bg-black/70" :class="COLORS[s.key]" :title="s.key === 'menhir' ? `${s.label} inactif` : s.label">
      <LocationSymbolIcon :symbol="s.key" />
      <span class="sr-only">{{ s.label }}</span>
    </span>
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
</style>
