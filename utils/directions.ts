// Les 4 côtés d'une carte Lieu. x croît vers la droite, y vers le bas.
export type Direction = 'N' | 'W' | 'E' | 'S'

export const DIRECTIONS: { key: Direction; dx: number; dy: number; label: string; opposite: Direction }[] = [
  { key: 'N', dx: 0, dy: -1, label: 'Haut', opposite: 'S' },
  { key: 'W', dx: -1, dy: 0, label: 'Gauche', opposite: 'E' },
  { key: 'E', dx: 1, dy: 0, label: 'Droite', opposite: 'W' },
  { key: 'S', dx: 0, dy: 1, label: 'Bas', opposite: 'N' }
]

// Dans GameLocationLink.neighbor : "on sait qu'il n'y a pas de carte de ce côté"
export const NO_NEIGHBOR = 0
