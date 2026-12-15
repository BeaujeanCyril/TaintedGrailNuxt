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

// Cadran de départ lu dans le texte d'activation du lieu (La Chute d'Avalon). Deux tournures :
//   « réglez son cadran sur 8 (-1 par joueur) »                      → 8 moins le nombre de joueurs
//   « sur 6 (1 ou 2 joueurs), 5 (3 joueurs) ou 4 (4 joueurs) »       → la valeur du nombre de joueurs
// Renvoie null quand le texte ne donne pas de valeur (autre boîte, ou lieu qui renvoie au journal).
export function menhirDialFromText(text: string | null | undefined, characters: number): { value: number; base: number | null } | null {
  if (!text) return null
  const players = Math.min(Math.max(characters, 1), 4)
  const plain = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
  const after = /cadran[^.]*? sur (.*)/i.exec(plain)?.[1]
  if (!after) return null
  const perPlayer = /^(\d+) ?\(-1 par joueur\)/i.exec(after)
  if (perPlayer) {
    const base = parseInt(perPlayer[1])
    return { value: Math.max(base - players, 0), base }
  }
  // Liste par nombre de joueurs : « 6 (1 ou 2 joueurs), 5 (3 joueurs) ou 4 (4 joueurs) »
  for (const m of after.matchAll(/(\d+) ?\(([^)]*?) joueurs?\)/gi)) {
    if ((m[2].match(/\d+/g) ?? []).map(Number).includes(players)) return { value: parseInt(m[1]), base: null }
  }
  return null
}

// Coût d'activation lu dans le texte du lieu : « Payez 2 @Energy@, 1 <cb>Rich</cb> et 2 <cb>Mag</cb> (par joueur) : … »
// Renvoie le coût par joueur, ou null si le texte n'a pas cette forme ou contient un élément non reconnu
// (mieux vaut ne rien proposer qu'un coût incomplet).
const COST_WORDS: Record<string, 'energy' | 'health' | 'food' | 'wealth' | 'magic'> = {
  '@energy@': 'energy', '@health@': 'health', nour: 'food', rich: 'wealth', mag: 'magic'
}
export function menhirCostFromText(text: string | null | undefined): Partial<Record<'energy' | 'health' | 'food' | 'wealth' | 'magic', number>> | null {
  if (!text) return null
  const plain = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
  const list = /Payez (.*?)\(par (?:joueur|personnage)\) ?:/i.exec(plain)?.[1]
  if (!list) return null
  const cost: Record<string, number> = {}
  for (const part of list.split(/,| et | and /i).map(p => p.trim()).filter(Boolean)) {
    const m = /^(\d+) (\S+)$/.exec(part)
    const key = m && COST_WORDS[m[2].toLowerCase()]
    if (!m || !key) return null
    cost[key] = (cost[key] ?? 0) + parseInt(m[1])
  }
  return Object.keys(cost).length ? cost : null
}
