// Règle des menhirs de Tainted Grail (les quatre boîtes). Kings of Ruin a sa propre règle :
// ne pas l'ajouter ici, lui donner son module.
//
// Un menhir actif porte un cadran de x à 0 : 0 est sa dernière journée d'effet.
// Ensuite il est inactif (neutre) : on le note « - », et son cadran vaut null.
export type MenhirDial = number | null

export const MENHIR_INACTIVE = '-'

export function isMenhirActive(dial: MenhirDial | undefined): dial is number {
  return typeof dial === 'number'
}

export function formatMenhirDial(dial: MenhirDial | undefined): string {
  return isMenhirActive(dial) ? String(dial) : MENHIR_INACTIVE
}

// Lit une saisie : « - » ou rien = inactif (null), un entier de 0 à x = actif.
// Renvoie undefined quand la saisie n'est ni l'un ni l'autre.
export function parseMenhirDial(raw: string): MenhirDial | undefined {
  const text = raw.trim()
  if (text === '' || text === MENHIR_INACTIVE || text === '—') return null
  return /^[0-9]+$/.test(text) ? parseInt(text) : undefined
}

// Cadran d'un menhir qu'on vient d'activer : 8 à un joueur, 7 à deux, 6 à trois, 5 à quatre (livret, mise en place).
// Activer un menhir déjà actif le ramène simplement à cette valeur : les durées ne se cumulent pas.
export function menhirStartDial(characters: number): number {
  return 9 - Math.min(Math.max(characters, 1), 4)
}
