// Enregistrement des réglages d'un jeu (marge des illustrations, bandes communes entre cartes voisines).
// Partagé par la page d'administration de la carte et par le panneau d'alignement du plateau.
// Ce sont des données de référence : elles valent pour toutes les campagnes du jeu.
import type { Direction } from '~/utils/directions'

export interface OverlapPatch { number: number; side: Direction; neighbor: number; value: number | null }
export interface GameSettingsChange { cardBleed?: number | null; overlapPatches?: OverlapPatch[] }

export async function saveGameSettings(game: string, change: GameSettingsChange) {
  return $fetch('/api/game-settings', { method: 'PUT', body: { game, ...change } })
}
