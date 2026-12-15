// Icônes officielles du jeu, extraites de l'appli de l'éditeur et servies depuis /content/icones
// (hors dépôt, comme le reste du contenu). Une icône n'est jamais seule : elle porte toujours son nom
// (texte à côté, ou infobulle et texte de remplacement).
export const GAME_ICONS = [
  'aggression', 'courage', 'pragmatism', 'empathy', 'caution', 'spirituality',
  'health', 'energy', 'terror', 'menhir', 'dream', 'friendly', 'encounter',
  'cube', 'cube2', 'cube3', 'cube5', 'woundregular', 'woundred',
  'arrowup', 'arrowdown', 'thunder', 'greenoutcome', 'grayoutcome', 'redoutcome', 'lighttt', 'darktt'
] as const
export type GameIconName = typeof GAME_ICONS[number]

// Les textes du jeu écrivent parfois ces noms autrement (ou avec une faute)
const ALIASES: Record<string, GameIconName> = {
  practicality: 'pragmatism', agression: 'aggression', agrression: 'aggression',
  empathie: 'empathy', prudence: 'caution', heath: 'health', lightning: 'thunder'
}
export function gameIcon(name: string): GameIconName | null {
  const key = name.toLowerCase()
  const found = ALIASES[key] ?? key
  return (GAME_ICONS as readonly string[]).includes(found) ? (found as GameIconName) : null
}
// Les images sont gardées un mois par le navigateur : augmenter ce numéro quand un fichier est remplacé
const ICONS_VERSION = 2
export const gameIconUrl = (name: GameIconName) => `/content/icones/${name}.png?v=${ICONS_VERSION}`
