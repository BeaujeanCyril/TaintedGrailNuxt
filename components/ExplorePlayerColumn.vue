<script setup lang="ts">
// Colonne étroite au bord du plateau d'Exploration : jusqu'à deux personnages l'un sous l'autre,
// réduits à leur nom et à leurs trois jauges. On lit, on ne modifie pas : la fiche complète est dans « Joueurs ».
import { findCharacter, type GameDef } from '~/utils/games'
import { readTracks, trackLimit } from '~/utils/rules/day'
import { characterStates } from '~/utils/rules/states'

interface Gauged { id: number; characterType: string; playerName?: string; energy: number; health: number; terror: number; tracks?: unknown }
const props = defineProps<{ characters: Gauged[]; game: GameDef; states?: boolean }>()

function gauges(c: Gauged) {
  const base = readTracks(c.tracks)?.energy ?? null
  return [
    // Énergie : sur sa base ; au-dessus, c'est du bonus, dit à part
    { label: 'Énergie', value: c.energy, max: base, extra: base !== null && c.energy > base ? `dont +${c.energy - base} bonus` : '' },
    { label: 'Santé', value: c.health, max: trackLimit(c.tracks, 'health'), extra: '' },
    { label: 'Terreur', value: c.terror, max: trackLimit(c.tracks, 'terror'), extra: '' }
  ]
}
const color = (c: Gauged) => findCharacter(props.game, c.characterType)?.color ?? 'from-stone-600 to-stone-800'
</script>

<template>
  <div class="shrink-0 w-28 flex flex-col gap-2">
    <article
        v-for="c in characters" :key="c.id"
        class="flex-1 min-h-0 flex flex-col justify-center gap-1 p-2 rounded-xl border border-white/20 bg-gradient-to-br text-white overflow-hidden"
        :class="color(c)"
        :aria-label="`${c.characterType} : énergie ${c.energy}, santé ${c.health}, terreur ${c.terror}`"
    >
      <h3 class="font-bold text-base leading-tight break-words">{{ c.characterType }}</h3>
      <p v-if="c.playerName" class="text-xs text-white/80 truncate">{{ c.playerName }}</p>
      <p v-if="states && characterStates(c).length" class="flex flex-wrap gap-1">
        <span v-for="s in characterStates(c)" :key="s.key" class="px-1 rounded border border-white bg-black/50 text-xs font-bold uppercase" :title="s.hint">{{ s.label }}</span>
      </p>
      <dl class="mt-1 space-y-1">
        <div v-for="g in gauges(c)" :key="g.label" class="px-2 py-1 rounded bg-black/30">
          <dt class="text-xs text-white/80">{{ g.label }}</dt>
          <dd class="text-2xl font-bold leading-none">{{ g.value }}<span v-if="g.max !== null" class="text-sm font-normal text-white/70">/{{ g.max }}</span></dd>
          <dd v-if="g.extra" class="text-xs text-white/80">{{ g.extra }}</dd>
        </div>
      </dl>
    </article>
  </div>
</template>
