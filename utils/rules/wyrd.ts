// Le Wyrd de Tainted Grail : un menhir actif éclaire son lieu et les huit qui l'entourent
// (le carré de 9 cartes). Hors de portée de tout menhir actif, un lieu est recouvert par le Wyrd
// et ne se voit plus ; il reste connu, et revient dès qu'un menhir l'éclaire de nouveau.
// Vérifié pour La Chute d'Avalon seulement : les jeux concernés portent hasWyrd dans utils/games.ts.
import { isMenhirActive, type MenhirDial } from '~/utils/rules/menhirs'

interface Tile { number: number; x: number; y: number }
interface Menhir { intensity: MenhirDial; locationNumber: number | null }

// Numéros des lieux éclairés. resolve ramène un lieu retiré à celui qui le remplace.
export function litLocations(tiles: Tile[], menhirs: Menhir[], resolve: (n: number) => number): Set<number> {
  const active = new Set(menhirs.filter(m => isMenhirActive(m.intensity) && m.locationNumber).map(m => resolve(m.locationNumber!)))
  const sources = tiles.filter(t => active.has(t.number))
  return new Set(tiles.filter(t => sources.some(s => Math.abs(s.x - t.x) <= 1 && Math.abs(s.y - t.y) <= 1)).map(t => t.number))
}
