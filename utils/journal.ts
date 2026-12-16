// Le journal range sous ce numéro le Livre des Secrets : ce n'est pas un lieu du plateau.
export const BOOK_OF_SECRETS = 999

// Les jeux rangent leurs livres (Livre des Secrets et suites) à partir de ce numéro : aucun n'est un lieu du plateau.
export function isBookLocation(location: number | null | undefined): boolean {
  return typeof location === 'number' && location >= BOOK_OF_SECRETS
}

// Entrée à ouvrir dans la fenêtre de lecture : par son identifiant, ou par son numéro
// (dans le lieu en cours, ou dans le livre quand book est vrai).
export type VerseTarget = { id: number } | { number: number; book: boolean }
