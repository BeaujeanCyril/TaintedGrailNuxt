<script setup lang="ts">
// Colonne étroite au bord du plateau d'Exploration : jusqu'à deux personnages l'un sous l'autre,
// réduits à leur nom, leurs trois jauges et leurs caractéristiques. On lit, on ne modifie pas : la fiche complète est dans « Joueurs ».
import { findCharacter, TRAITS, type GameDef, type TraitKey } from '~/utils/games'
import { TRAIT_PAIRS } from '~/utils/rules/progression'
import { gameIcon, type GameIconName } from '~/utils/gameIcons'
import { readTracks, trackLimit } from '~/utils/rules/day'
import { characterStates } from '~/utils/rules/states'

type Gauged = { id: number; characterType: string; playerName?: string; energy: number; health: number; terror: number; tracks?: unknown } & Partial<Record<TraitKey, number>>
// Les six caractéristiques, rangées par paires opposées : une paire par ligne
const short = (k: TraitKey) => TRAITS.find(t => t.key === k)?.short ?? k
const full = (k: TraitKey) => TRAITS.find(t => t.key === k)?.label ?? k
const props = defineProps<{ characters: Gauged[]; game: GameDef; states?: boolean }>()

// Une alerte par jauge, visible de toute la table : un fond franc, un filet épais et le mot en toutes lettres.
// Les trois fonds diffèrent d'abord par leur clarté (clair, moyen, sombre), pas seulement par leur teinte,
// et chacun a son filet (plein, double, tirets) : on les distingue sans percevoir les couleurs.
const ALERTS = {
  exhausted: { word: 'ÉPUISÉ', cls: 'bg-yellow-300 text-black border-4 border-solid border-black' },
  dying: { word: 'MOURANT', cls: 'bg-red-700 text-white border-4 border-double border-white' },
  mad: { word: 'FOU', cls: 'bg-purple-950 text-white border-4 border-dashed border-white' },
  panic: { word: 'PANIQUE', cls: 'bg-purple-950 text-white border-4 border-dotted border-white' }
} as const
function gauges(c: Gauged) {
  const base = readTracks(c.tracks)?.energy ?? null
  const on = new Set(props.states ? characterStates(c).map(s => s.key) : [])
  const alert = (...keys: (keyof typeof ALERTS)[]) => keys.filter(k => on.has(k)).map(k => ALERTS[k])
  return [
    // Énergie : sur sa base ; au-dessus, c'est du bonus, dit à part
    { icon: 'energy' as GameIconName, label: 'Énergie', value: c.energy, max: base, extra: base !== null && c.energy > base ? `dont +${c.energy - base} bonus` : '', alerts: alert('exhausted') },
    { icon: 'health' as GameIconName, label: 'Santé', value: c.health, max: trackLimit(c.tracks, 'health'), extra: '', alerts: alert('dying') },
    // Fou l'emporte sur Panique pour le fond ; les deux mots restent écrits
    { icon: 'terror' as GameIconName, label: 'Terreur', value: c.terror, max: trackLimit(c.tracks, 'terror'), extra: '', alerts: alert('mad', 'panic') }
  ]
}
const color = (c: Gauged) => findCharacter(props.game, c.characterType)?.color ?? 'from-stone-600 to-stone-800'
</script>

<template>
  <div class="shrink-0 w-28 flex flex-col gap-2">
    <article
        v-for="c in characters" :key="c.id"
        class="flex-1 min-h-0 flex flex-col gap-1 p-2 rounded-xl border border-white/20 bg-gradient-to-br text-white overflow-hidden"
        :class="color(c)"
        :aria-label="`${c.characterType} : énergie ${c.energy}, santé ${c.health}, terreur ${c.terror}`"
    >
      <h3 class="font-bold text-base leading-tight break-words">{{ c.characterType }}</h3>
      <p v-if="c.playerName" class="text-xs text-white/80 truncate">{{ c.playerName }}</p>
      <dl class="flex-1 min-h-0 mt-1 flex flex-col gap-1">
        <div v-for="g in gauges(c)" :key="g.label" class="flex-1 min-h-0 flex flex-col justify-center px-2 py-1 rounded" :class="g.alerts.length ? g.alerts[0].cls : 'bg-black/30 border-4 border-transparent'">
          <dt class="flex items-center gap-1 text-xs" :class="g.alerts.length ? 'font-bold' : 'text-white/80'"><GameIcon :name="g.icon" />{{ g.label }}</dt>
          <dd class="text-3xl font-bold leading-none">{{ g.value }}<span v-if="g.max !== null" class="text-sm font-normal opacity-80">/{{ g.max }}</span></dd>
          <dd v-if="g.extra" class="text-xs opacity-90">{{ g.extra }}</dd>
          <dd v-for="x in g.alerts" :key="x.word" class="text-sm font-extrabold tracking-wide" role="status">{{ x.word }}</dd>
        </div>
      </dl>
      <!-- Caractéristiques (jeux qui en ont) : une paire opposée par ligne, libellés abrégés -->
      <dl v-if="game.hasTraits" class="mt-1 grid grid-cols-2 gap-x-1 gap-y-0.5 px-1 py-1 rounded bg-black/30 text-xs" aria-label="Caractéristiques">
        <template v-for="pair in TRAIT_PAIRS" :key="pair[0]">
          <div v-for="k in pair" :key="k" class="flex items-baseline justify-between gap-1" :title="full(k)">
            <dt class="flex items-center text-white/80"><GameIcon v-if="gameIcon(k)" :name="gameIcon(k)!" :label="full(k)" /><template v-else>{{ short(k) }}</template></dt>
            <dd class="text-sm font-bold">{{ c[k] ?? 0 }}</dd>
          </div>
        </template>
      </dl>
    </article>
  </div>
</template>
