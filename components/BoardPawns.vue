<script setup lang="ts">
// Ce qui se trouve sur une carte du plateau : personnages (et leur joueur), menhirs
// actifs ou inactifs, gardien, précurseur. Chaque sorte a sa forme et sa couleur,
// en plus de son texte, pour se reconnaître d'un coup d'œil même de loin.
export interface PawnCharacter { id: number; characterType: string; playerName?: string; color: string }
export interface PawnMenhir { id: number; intensity: number | null }

import { formatMenhirDial, isMenhirActive } from '~/utils/rules/menhirs'

defineProps<{
  characters: PawnCharacter[]
  menhirs: PawnMenhir[]
  guardian: string | null   // nom du gardien présent, '' s'il n'a pas de nom, null s'il n'est pas là
  precursor: boolean
  menhirLabel: string
  editable?: boolean
  large?: boolean           // carte assez grande pour écrire le nom du joueur
}>()
const emit = defineEmits<{ dragCharacter: [id: number, event: DragEvent] }>()
</script>

<template>
  <div class="flex flex-wrap justify-center gap-1 pointer-events-none">
    <!-- Personnages : pastille ronde à la couleur du personnage -->
    <span
        v-for="p in characters"
        :key="`c${p.id}`"
        class="pawn rounded-full bg-gradient-to-br pointer-events-auto"
        :class="p.color"
        :draggable="editable"
        :title="p.playerName ? `${p.characterType}, joué par ${p.playerName}` : p.characterType"
        @dragstart.stop="emit('dragCharacter', p.id, $event)"
    >
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <circle cx="10" cy="6" r="3.5" /><path d="M3 18a7 7 0 0114 0z" />
      </svg>
      <span>{{ p.characterType }}<template v-if="large && p.playerName"> · {{ p.playerName }}</template></span>
    </span>

    <!-- Menhirs : pierre dressée, verte avec son cadran si actif (0 compris), grise et « - » si inactif -->
    <span
        v-for="m in menhirs"
        :key="`m${m.id}`"
        class="pawn rounded-md"
        :class="isMenhirActive(m.intensity) ? 'bg-emerald-600' : 'bg-stone-600 border-dashed'"
        :title="isMenhirActive(m.intensity) ? `${menhirLabel} actif, cadran ${m.intensity}` : `${menhirLabel} inactif`"
    >
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M7 2h5l3 5-1 11H5L4 8z" />
      </svg>
      <span>{{ menhirLabel }} {{ formatMenhirDial(m.intensity) }}</span>
    </span>

    <!-- Gardien : bouclier rouge -->
    <span v-if="guardian !== null" class="pawn rounded-md bg-red-700" :title="guardian ? `Gardien : ${guardian}` : 'Gardien'">
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M10 1l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V4z" />
      </svg>
      <span>{{ guardian || 'Gardien' }}</span>
    </span>

    <!-- Précurseur : losange violet -->
    <span v-if="precursor" class="pawn rounded-md bg-violet-700" title="Précurseur">
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M10 1l8 9-8 9-8-9z" />
      </svg>
      <span>Précurseur</span>
    </span>
  </div>
</template>

<style scoped>
.pawn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 28px;
  padding: 0 0.5rem;
  border-width: 2px;
  border-color: rgb(255 255 255 / 0.85);
  color: white;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.1;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.7);
}
</style>
