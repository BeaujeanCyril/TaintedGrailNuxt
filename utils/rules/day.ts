// Cours du Jour de Tainted Grail : La Chute d'Avalon (livret, p. 8-9) : le crépuscule puis l'aube.
// Fonctions pures : elles calculent ce qui change, le serveur l'applique (server/utils/day.ts).
// Les autres boîtes ont des variantes (pénalité du Wyrd, sanctuaires, menhirs renforcés) : leur donner
// leurs propres règles ici, sans toucher à AVALON_DAY. Kings of Ruin n'est pas concerné.
//
// Activé pour les jeux listés dans DAY_GAMES (utils/games.ts).
// Les seuils des pistes (épuisement, folie) sont propres à chaque plateau : voir SupportDef.
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'

export interface DayRules {
  // Repos, si le personnage mange 1 nourriture. Sans manger : aucun gain, aucune perte
  // (règle corrigée par l'éditeur ; le livret imprimé dit autre chose, ne pas le suivre).
  restHealth: number
  restTerror: number // ce que la Terreur perd
  // Énergie : un personnage épuisé ne récupère que ceci ; les autres reviennent à leur énergie de base
  exhaustedRecovery: number
  // Aube : un personnage hors de portée de tout menhir actif
  wyrdHealth: number // Santé perdue
  wyrdTerror: number // Terreur gagnée
}

export const AVALON_DAY: DayRules = {
  restHealth: 1,
  restTerror: 1,
  exhaustedRecovery: 4,
  wyrdHealth: 2,
  wyrdTerror: 2
}

// Pistes du plateau d'un personnage (SupportDef dans utils/games.ts)
export interface Tracks {
  energy: number         // énergie de base, cases bonus non comprises
  energyBonus: number    // cases bonus au-dessus de la base : l'énergie ne va pas plus haut
  exhaustedBelow: number // épuisé sous cette énergie
  health: number         // santé de base ; le repos ne la dépasse pas
  madFrom: number        // folie à partir de cette Terreur : on lit le cauchemar
  terrorMax: number      // dernière case de la piste de Terreur
}

export interface Vitals { energy: number; health: number; terror: number; food: number }

// Les pistes d'un plateau, telles qu'on les fige sur un personnage à sa création
export function tracksOf(support: Tracks): Tracks {
  const { energy, energyBonus, exhaustedBelow, health, madFrom, terrorMax } = support
  return { energy, energyBonus, exhaustedBelow, health, madFrom, terrorMax }
}
// Relit des pistes rangées en base ; null si elles sont absentes ou incomplètes
export function readTracks(stored: unknown): Tracks | null {
  const t = stored as Partial<Tracks> | null
  const keys = ['energy', 'energyBonus', 'exhaustedBelow', 'health', 'madFrom', 'terrorMax'] as const
  return t && keys.every(k => Number.isInteger(t[k])) ? tracksOf(t as Tracks) : null
}
// Dernière case d'une piste : l'énergie s'arrête à sa base plus les bonus, la santé à sa base,
// la terreur au bout de sa piste. null : compteur sans piste (ou personnage sans plateau).
export function trackLimit(stored: unknown, stat: string): number | null {
  const t = readTracks(stored)
  if (!t) return null
  return stat === 'energy' ? t.energy + t.energyBonus : stat === 'health' ? t.health : stat === 'terror' ? t.terrorMax : null
}

// ----- Crépuscule -----

// Étapes 1 et 2 pour un personnage. eat : il mange 1 nourriture (ignoré s'il n'en a pas).
// challenge : mode Défi (livret 2.0 p. 22) : qui ne mange pas voit son énergie tomber à 0, ou perd 1 santé
// si elle y était déjà ; il se relève donc épuisé.
export function rest(v: Vitals, eat: boolean, tracks: Tracks, rules: DayRules, energyCap = true, challenge = false): Vitals & { ate: boolean; exhausted: boolean } {
  const ate = eat && v.food > 0
  const starved = challenge && !ate
  const before = starved ? 0 : v.energy
  const hurt = starved && v.energy <= 0 ? Math.max(v.health - 1, 0) : v.health
  const health = ate ? Math.min(v.health + rules.restHealth, Math.max(tracks.health, v.health)) : hurt
  const terror = ate ? Math.max(v.terror - rules.restTerror, 0) : v.terror
  const exhausted = before < tracks.exhaustedBelow
  // Le repos ne ramène pas sous l'énergie déjà acquise (un personnage peut être dans ses cases bonus)
  const recovered = exhausted ? before + rules.exhaustedRecovery : Math.max(before, tracks.energy)
  // L'énergie ne dépasse jamais la santé, sauf si le groupe a coupé cette règle (energyCap)
  const energy = Math.max(energyCap ? Math.min(recovered, health) : recovered, 0)
  return { energy, health, terror, food: ate ? v.food - 1 : v.food, ate, exhausted }
}

// Étape 5 : ce qu'on lit dans un lieu à symbole Rêve
export function dreamKind(terror: number, tracks: Tracks): 'dream' | 'nightmare' {
  return terror >= tracks.madFrom ? 'nightmare' : 'dream'
}

// ----- Aube -----

// Étapes 1 et 3. Dans l'appli le cadran va de x à 0, où 0 est la dernière journée d'effet
// (c'est le « cadran retiré » du livret : le menhir ne s'éteint qu'à l'aube suivante).
// Étape 1 : un menhir à 0 s'éteint. Étape 3 : les autres baissent de 1.
export function dawnDial(dial: MenhirDial): { dial: MenhirDial; extinguished: boolean } {
  if (!isMenhirActive(dial)) return { dial: null, extinguished: false }
  return dial <= 0 ? { dial: null, extinguished: true } : { dial: dial - 1, extinguished: false }
}

// Étape 2 : pénalité d'un personnage hors de portée de tout menhir actif
export function wyrdPenalty(v: { health: number; terror: number }, tracks: Tracks, rules: DayRules) {
  return { health: Math.max(v.health - rules.wyrdHealth, 0), terror: Math.min(v.terror + rules.wyrdTerror, Math.max(tracks.terrorMax, v.terror)) }
}

interface Tile { number: number; x: number; y: number }

// Étape 2 : le lieu restant le plus proche d'un lieu englouti (à égalité, le plus petit numéro).
// La distance se compte en cartes, diagonales comprises, comme la portée d'un menhir.
// null s'il ne reste aucun lieu éclairé : le dernier menhir s'est éteint, personne ne bouge.
export function nearestLit(from: Tile, tiles: Tile[], lit: Set<number>): number | null {
  let best: { number: number; distance: number } | null = null
  for (const t of tiles) {
    if (!lit.has(t.number)) continue
    const distance = Math.max(Math.abs(t.x - from.x), Math.abs(t.y - from.y))
    if (!best || distance < best.distance || (distance === best.distance && t.number < best.number)) best = { number: t.number, distance }
  }
  return best?.number ?? null
}

// Étape 4 : un cadran Temps baisse de 1 ; s'il ne peut plus baisser (il est à 1), il est retiré du jeu.
// Les cadrans Quête ne bougent pas à l'aube.
export function dawnTimeDial(value: number): number | null {
  return value > 1 ? value - 1 : null
}

// Le dé Gardien (livret p. 12) : six faces, confirmées par Cyril sur le dé (15 déc. 2026) : une par
// point cardinal (N, E, S, W ; W = ouest), une face X « Rien » (le gardien reste sur place), une face
// blanche « Défausse » (le gardien quitte le plateau).
export const GUARDIAN_FACES = ['N', 'E', 'S', 'W', 'none', 'discard'] as const
export type GuardianFace = typeof GUARDIAN_FACES[number]
// Ce qui est gravé sur la face, et ce que cela veut dire
export const GUARDIAN_FACE_LABELS: Record<GuardianFace, { mark: string; meaning: string }> = {
  N: { mark: 'N', meaning: 'vers le nord (le haut)' },
  E: { mark: 'E', meaning: "vers l'est (la droite)" },
  S: { mark: 'S', meaning: 'vers le sud (le bas)' },
  W: { mark: 'W', meaning: "vers l'ouest (la gauche)" },
  none: { mark: 'X', meaning: 'le gardien reste sur place' },
  discard: { mark: 'Face blanche', meaning: 'le gardien disparaît' }
}
// pick(n) : un entier de 0 à n-1 ; le serveur y met son générateur (crypto), comme pour le jeton et le D6
export function rollGuardianDie(pick: (n: number) => number = n => Math.floor(Math.random() * n)): GuardianFace {
  return GUARDIAN_FACES[pick(GUARDIAN_FACES.length)]
}
// Où va le gardien : le lieu relié dans la direction tirée ; si ce n'est pas possible, le lieu relié
// doté du plus grand numéro ; s'il n'y en a aucun, il reste. linked : lieux reliés à celui du gardien.
export function guardianMove(face: GuardianFace, linked: Partial<Record<'N' | 'E' | 'S' | 'W', number>>): number | 'stay' | 'discard' {
  if (face === 'discard') return 'discard'
  if (face === 'none') return 'stay'
  const all = Object.values(linked).filter((n): n is number => typeof n === 'number')
  return linked[face] ?? (all.length ? Math.max(...all) : 'stay')
}

// Ce que l'appli ne peut pas faire à la place de la table : à rappeler à l'aube, dans l'ordre du livret
export const DAWN_REMINDERS = [
  'Réduisez de 1 les cadrans Temps et retirez 1 pion Temps de chaque lieu qui en a (les cadrans Quête ne bougent pas).',
  "Lancez le dé Gardien pour chaque gardien en jeu et déplacez-le (règle 2.0 : avant la carte Événement).",
  'Révélez une nouvelle carte Événement et lisez-la.',
  'Équipement : un seul objet face visible par mot-clé.'
]
export const DUSK_REMINDERS = [
  "Dépensez vos points d'expérience si vous le voulez.",
  'Refaites vos paquets Combat et Diplomatie (15 cartes au moins chacun).'
]
