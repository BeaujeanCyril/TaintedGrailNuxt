// État du passage entre deux cartes posées côte à côte, d'après les clés de direction du jeu.
// Une seule règle pour le plateau (dessin des passages) et le voyage (utils/rules/travelPath.ts, server/utils/travel.ts) :
//  - ouvert  : une des deux cartes désigne l'autre sur ce côté (livret p. 8) ;
//  - fermé   : au moins un des deux côtés est connu et ne désigne pas l'autre carte (autre carte, ou « aucune carte ») ;
//  - inconnu : nos données ne disent rien sur ces deux côtés. Ce n'est PAS un passage fermé :
//              la table des liens est très incomplète pour certains jeux (Âge des Légendes, Mort Rouge).
import { DIRECTIONS, effectiveSides, type Direction, type LinkMap } from '~/utils/directions'

export type PassageState = 'open' | 'closed' | 'unknown'
interface Replacement { fromNumber: number; toNumber: number }

// `a` et `b` : numéros de lieu ; `side` : côté de `a` par lequel il touche `b`
export function passageState(a: number, b: number, side: Direction, links: LinkMap, replacements: Replacement[]): PassageState {
  const opposite = DIRECTIONS.find(d => d.key === side)!.opposite
  const mine = effectiveSides(a, links, replacements)[side]
  const theirs = effectiveSides(b, links, replacements)[opposite]
  if (mine === b || theirs === a) return 'open'
  if (mine !== undefined || theirs !== undefined) return 'closed'
  return 'unknown'
}
