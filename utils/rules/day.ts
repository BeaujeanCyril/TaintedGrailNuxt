// Cours du Jour de Tainted Grail : La Chute d'Avalon (livret, p. 8-9) : le crépuscule puis l'aube.
// Fonctions pures : elles calculent ce qui change, le serveur l'applique (server/utils/day.ts).
// Les autres boîtes ont des variantes (pénalité du Wyrd, sanctuaires, menhirs renforcés) : leur donner
// leurs propres règles ici, sans toucher à AVALON_DAY. Kings of Ruin n'est pas concerné.
//
// PAS ENCORE ACTIVÉ : aucun jeu n'est dans DAY_GAMES (utils/games.ts), et deux valeurs manquent
// (voir exhaustedBelow et madFrom). Tant qu'elles manquent, dayRulesReady() répond faux.
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'

export interface DayRules {
  // Repos, si le personnage mange 1 nourriture. Sans manger : aucun gain, aucune perte
  // (règle corrigée par l'éditeur ; le livret imprimé dit autre chose, ne pas le suivre).
  restHealth: number
  restTerror: number // ce que la Terreur perd
  // Énergie : sous ce seuil le personnage est épuisé et ne récupère que exhaustedRecovery ;
  // au seuil ou au-dessus il revient à son énergie de départ (sans les cases bonus).
  // null = valeur pas encore donnée par Cyril.
  exhaustedBelow: number | null
  exhaustedRecovery: number
  // Rêve : à partir de cette Terreur (zone rouge, « Vous Devenez Fou ») on lit le cauchemar.
  // null = valeur pas encore donnée.
  madFrom: number | null
  // Aube : un personnage hors de portée de tout menhir actif
  wyrdHealth: number // Santé perdue
  wyrdTerror: number // Terreur gagnée
}

export const AVALON_DAY: DayRules = {
  restHealth: 1,
  restTerror: 1,
  exhaustedBelow: null,
  exhaustedRecovery: 4,
  madFrom: null,
  wyrdHealth: 2,
  wyrdTerror: 2
}

export function dayRulesReady(rules: DayRules | null): rules is DayRules & { exhaustedBelow: number; madFrom: number } {
  return !!rules && rules.exhaustedBelow !== null && rules.madFrom !== null
}

export interface Vitals { energy: number; health: number; terror: number; food: number }

// ----- Crépuscule -----

// Étapes 1 et 2 pour un personnage. eat : il mange 1 nourriture (ignoré s'il n'en a pas).
// startEnergy : énergie de départ du personnage, cases bonus non comprises.
// maxHealth : santé de départ ; le repos ne la dépasse pas.
export function rest(v: Vitals, eat: boolean, startEnergy: number, maxHealth: number, rules: DayRules): Vitals & { ate: boolean; exhausted: boolean } {
  const ate = eat && v.food > 0
  const health = ate ? Math.min(v.health + rules.restHealth, Math.max(maxHealth, v.health)) : v.health
  const terror = ate ? Math.max(v.terror - rules.restTerror, 0) : v.terror
  const exhausted = rules.exhaustedBelow !== null && v.energy < rules.exhaustedBelow
  // Le repos ne fait jamais baisser l'énergie (un personnage peut être dans ses cases bonus)
  const recovered = exhausted ? v.energy + rules.exhaustedRecovery : Math.max(v.energy, startEnergy)
  // L'énergie ne dépasse jamais la santé
  const energy = Math.max(Math.min(recovered, health), 0)
  return { energy, health, terror, food: ate ? v.food - 1 : v.food, ate, exhausted }
}

// Étape 5 : ce qu'on lit dans un lieu à symbole Rêve
export function dreamKind(terror: number, rules: DayRules): 'dream' | 'nightmare' {
  return rules.madFrom !== null && terror >= rules.madFrom ? 'nightmare' : 'dream'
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
export function wyrdPenalty(v: { health: number; terror: number }, rules: DayRules) {
  return { health: Math.max(v.health - rules.wyrdHealth, 0), terror: v.terror + rules.wyrdTerror }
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

// Ce que l'appli ne peut pas faire à la place de la table : à rappeler à l'aube, dans l'ordre du livret
export const DAWN_REMINDERS = [
  'Réduisez de 1 les cadrans Temps et retirez 1 pion Temps de chaque lieu qui en a (les cadrans Quête ne bougent pas).',
  'Révélez une nouvelle carte Événement et lisez-la.',
  'Lancez le dé Gardien pour chaque gardien en jeu et déplacez-le.',
  'Équipement : un seul objet face visible par mot-clé.'
]
export const DUSK_REMINDERS = [
  "Dépensez vos points d'expérience si vous le voulez.",
  'Refaites vos paquets Combat et Diplomatie (15 cartes au moins chacun).'
]
