// Symboles imprimés sur une carte Lieu. La liste est commune ; chaque jeu nomme à sa façon
// le menhir et le rêve (voir labels dans utils/games.ts).
import type { GameDef } from '~/utils/games'

export type LocationSymbol = 'menhir' | 'dream' | 'friendly' | 'hostile' | 'lightning' | 'sanctuary'

export const LOCATION_SYMBOLS: { key: LocationSymbol; label: string }[] = [
  { key: 'menhir', label: 'Menhir' },
  { key: 'dream', label: 'Rêve' },
  { key: 'friendly', label: 'Communauté amicale' },
  { key: 'hostile', label: 'Communauté hostile' },
  { key: 'lightning', label: 'Éclair' },
  { key: 'sanctuary', label: 'Sanctuaire' }
]

// Les symboles avec le nom que leur donne le jeu
export function locationSymbolsFor(game: GameDef) {
  return LOCATION_SYMBOLS.map(s => ({
    key: s.key,
    label: (s.key === 'menhir' ? game.labels.menhir : s.key === 'dream' ? game.labels.dream : null) ?? s.label
  }))
}

// Ne garde que les symboles connus, sans doublon, dans l'ordre de la liste
export function cleanLocationSymbols(input: unknown): LocationSymbol[] {
  const given = Array.isArray(input) ? input : []
  return LOCATION_SYMBOLS.map(s => s.key).filter(k => given.includes(k))
}
