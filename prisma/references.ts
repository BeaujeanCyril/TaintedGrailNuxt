import type { LocationFamily } from '../utils/games'

// Référentiels des noms de ce qui est numéroté. Un numéro n'existe qu'une fois dans
// toutes les boîtes Tainted Grail, mais Kings of Ruin a sa propre numérotation
// (le lieu 101 existe dans les deux). Chargés en base par `npm run db:seed`.
// Une ligne par élément : [numéro, nom].

export type ReferenceKind = 'location' | 'secret'

// TODO: à remplir avec les référentiels fournis par Cyril.
export const REFERENCES: Record<ReferenceKind, Record<LocationFamily, [number, string][]>> = {
  location: {
    'tainted-grail': [],
    'kings-of-ruin': []
  },
  secret: {
    'tainted-grail': [],
    'kings-of-ruin': []
  }
}
