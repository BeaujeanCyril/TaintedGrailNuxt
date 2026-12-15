// États d'un personnage de Tainted Grail, déduits de ses compteurs (livret p. 10, 13, 16) :
// rien à saisir, ils apparaissent et disparaissent avec les pistes.
import { readTracks } from '~/utils/rules/day'

export interface CharacterState { key: 'exhausted' | 'panic' | 'dying' | 'mad'; label: string; hint: string }

const STATES: Record<CharacterState['key'], Omit<CharacterState, 'key'>> = {
  exhausted: { label: 'Épuisé', hint: "Énergie dans les cases rouges : au repos, il ne récupère que 4 d'énergie." },
  panic: { label: 'Panique', hint: 'Terreur supérieure à la santé : en rencontre, la première carte du tour vient du dessus du paquet, et on ne pioche pas en fin de tour.' },
  dying: { label: 'Mourant', hint: 'Santé à 0 : attachez la carte « Vous êtes Mourant » et fuyez la rencontre en cours.' },
  mad: { label: 'Fou', hint: 'Terreur dans les cases rouges : attachez la carte « Vous Devenez Fou » ; au crépuscule, le cauchemar remplace le rêve.' }
}

export function characterStates(c: { energy: number; health: number; terror: number; tracks?: unknown }): CharacterState[] {
  const tracks = readTracks(c.tracks)
  if (!tracks) return []
  const keys: CharacterState['key'][] = []
  if (c.health <= 0) keys.push('dying')
  if (c.energy < tracks.exhaustedBelow) keys.push('exhausted')
  if (c.terror >= tracks.madFrom) keys.push('mad')
  if (c.terror > c.health) keys.push('panic')
  return keys.map(key => ({ key, ...STATES[key] }))
}
