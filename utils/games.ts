import { AVALON_DAY, type DayRules } from '~/utils/rules/day'
import { TG_HELP_CARDS, TG_GAME_HELP_CARDS, type HelpCard } from '~/utils/helpCards'
// Définition des jeux pris en charge. Partagé entre le serveur et les pages :
// tout ce qui différencie Kings of Ruin des quatre parties de Tainted Grail
// passe par ici, jamais par un nom écrit en dur ailleurs.

export type GameId =
  | 'kings-of-ruin'
  | 'tg-chute-avalon'
  | 'tg-age-legendes'
  | 'tg-dernier-chevalier'
  | 'tg-mort-rouge'

// Numérotation des lieux et des secrets : commune aux quatre boîtes Tainted Grail, propre à Kings of Ruin
export type LocationFamily = 'tainted-grail' | 'kings-of-ruin'

export type ResourceKey = 'food' | 'wealth' | 'reputation' | 'magic' | 'experience' | 'prosperity'
export const RESOURCE_KEYS: ResourceKey[] = ['food', 'wealth', 'reputation', 'magic', 'experience', 'prosperity']

export type TraitKey = 'aggression' | 'courage' | 'pragmatism' | 'empathy' | 'caution' | 'spirituality'

// Caractéristiques des personnages de Tainted Grail, dans l'ordre de la fiche
export const TRAITS: { key: TraitKey; label: string; short: string }[] = [
  { key: 'aggression', label: 'Agression', short: 'Agr.' },
  { key: 'courage', label: 'Courage', short: 'Cour.' },
  { key: 'pragmatism', label: 'Pragmatisme', short: 'Prag.' },
  { key: 'empathy', label: 'Empathie', short: 'Emp.' },
  { key: 'caution', label: 'Prudence', short: 'Prud.' },
  { key: 'spirituality', label: 'Spiritualité', short: 'Spir.' }
]

// Tous les compteurs d'un personnage, tels qu'ils sont en base
export const CHARACTER_STATS = [
  'food', 'wealth', 'reputation', 'magic', 'experience', 'prosperity',
  'energy', 'health', 'terror',
  'aggression', 'courage', 'pragmatism', 'empathy', 'caution', 'spirituality'
] as const
export type CharacterStat = typeof CHARACTER_STATS[number]

// Ne garde que les compteurs entiers d'un objet (corps de requête, personnage…)
export function pickStats(source: Record<string, unknown>): Partial<Record<CharacterStat, number>> {
  const out: Partial<Record<CharacterStat, number>> = {}
  for (const key of CHARACTER_STATS) {
    const v = source?.[key]
    if (typeof v === 'number' && Number.isInteger(v)) out[key] = v
  }
  return out
}

export interface CharacterDef {
  name: string
  // null = valeur de départ pas encore renseignée (le personnage démarre à 0)
  energy: number | null
  health: number | null
  traits?: Partial<Record<TraitKey, number>>
  start?: Partial<Record<ResourceKey, number>> // ressources de départ
  // Support physique (Tainted Grail) : il fixe l'énergie, la santé et la couleur.
  // Deux personnages du même support ne peuvent pas être dans la même équipe.
  support?: string
  // Personnage sans plateau à lui : il se joue sur un plateau libre, choisi pour chaque campagne
  // (Character.support). hardSupports : plateaux déconseillés, plus difficiles à jouer avec lui.
  anySupport?: boolean
  hardSupports?: string[]
  color: string // classes Tailwind du dégradé de la carte
}

export interface SupportDef {
  id: string
  label: string
  letter: string // lettre imprimée sur le support : elle le désigne sans dépendre de la couleur
  energy: number        // énergie de base : là où le repos ramène le marqueur
  energyBonus: number   // cases bonus au-dessus de la base (+1, +2…), jamais rendues par le repos
  exhaustedBelow: number // épuisé sous cette énergie (cases rouges du bas)
  health: number
  terror: number
  madFrom: number       // folie à partir de cette Terreur (cases rouges du haut)
  terrorMax: number     // dernière case de la piste de Terreur
  color: string
}

export interface ChapterDef {
  label: string // "1", "3A", "3B"…
  parts: number // nombre de parts du fromage
}

export interface GameDef {
  id: GameId
  title: string
  short: string
  locationFamily: LocationFamily
  // Libellés des champs d'un lieu. null = champ absent dans ce jeu.
  labels: {
    dream: string
    nightmare: string | null
    menhir: string
  }
  resources: { key: ResourceKey; label: string }[]
  hasTraits: boolean
  // Ligne « Précurseur / Gardien » sous les personnages (Tainted Grail)
  hasGuardians: boolean
  // Le Wyrd recouvre les lieux hors de portée d'un menhir actif (utils/rules/wyrd.ts)
  hasWyrd: boolean
  // Cours du Jour géré par l'appli (crépuscule, aube) : ses règles, ou null si ce n'est pas activé
  dayCycle: DayRules | null
  characters: CharacterDef[]
  // Chapitres dans l'ordre. Vide = pas encore renseigné.
  chapters: ChapterDef[]
  // Lieux retirés : « au lieu du lieu X, prendre le lieu Y ».
  hasReplacements: boolean
  // Marge d'impression des illustrations de lieu, en part de la largeur, rognée sur chaque bord
  // pour que les cartes se raccordent sur le plateau. À régler par jeu.
  cardBleed: number
  // Cartes Référence consultables dans l'appli (utils/helpCards.ts). Vide = aucune.
  helpCards: HelpCard[]
  // Nom d'un statut tel que les textes l'écrivent → son nom dans l'appli (utils/requirements.ts)
  statusAliases: Record<string, string>
  // L'appli juge les prérequis des choix (utils/verdicts.ts). Kings of Ruin a ses propres règles : pas encore.
  verdicts: boolean
}

export const MIN_CHARACTERS = 2
export const MAX_CHARACTERS = 4

const PALETTE = [
  'from-blue-600 to-blue-800',
  'from-emerald-600 to-emerald-800',
  'from-purple-600 to-purple-800',
  'from-orange-600 to-orange-800',
  'from-rose-600 to-rose-800',
  'from-cyan-600 to-cyan-800',
  'from-lime-600 to-lime-800',
  'from-fuchsia-600 to-fuchsia-800',
  'from-amber-600 to-amber-800',
  'from-teal-600 to-teal-800',
  'from-indigo-600 to-indigo-800',
  'from-red-600 to-red-800',
  'from-sky-600 to-sky-800',
  'from-violet-600 to-violet-800',
  'from-green-600 to-green-800'
]

function withColors(list: Omit<CharacterDef, 'color'>[]): CharacterDef[] {
  return list.map((c, i) => ({ ...c, color: PALETTE[i % PALETTE.length] }))
}

// Supports de Tainted Grail : un par couleur, valeurs de base communes à ses personnages.
// Valeurs d'origine : l'administration peut les remplacer (utils/roster.ts).
// Lettres confirmées par Cyril (15 déc. 2026) : V = vert, M = marron, B = bleu, G = gris, et Beor est sur le B.
// Ailei V, Larve M, Arev G : déduits, jugés bons par Cyril (16 déc. 2026) ; il les corrigera dans l'administration au besoin.
// Pistes relevées par Cyril sur les quatre plateaux le même jour.
export const TG_SUPPORTS: SupportDef[] = [
  { id: 'support-1', label: 'Support vert', letter: 'V', energy: 7, energyBonus: 1, exhaustedBelow: 2, health: 7, terror: 0, madFrom: 5, terrorMax: 6, color: 'from-green-600 to-green-800' },
  { id: 'support-2', label: 'Support bleu', letter: 'B', energy: 6, energyBonus: 3, exhaustedBelow: 2, health: 9, terror: 0, madFrom: 5, terrorMax: 6, color: 'from-blue-600 to-blue-800' },
  { id: 'support-3', label: 'Support marron', letter: 'M', energy: 6, energyBonus: 2, exhaustedBelow: 2, health: 8, terror: 0, madFrom: 5, terrorMax: 6, color: 'from-yellow-800 to-stone-800' },
  { id: 'support-4', label: 'Support gris', letter: 'G', energy: 6, energyBonus: 2, exhaustedBelow: 2, health: 8, terror: 0, madFrom: 6, terrorMax: 7, color: 'from-slate-500 to-slate-700' }
]

// Personnage joué sur un support : il en prend l'énergie, la santé et la couleur
function onSupport(supportId: string, c: Omit<CharacterDef, 'color' | 'energy' | 'health' | 'support'>): CharacterDef {
  const s = TG_SUPPORTS.find(x => x.id === supportId)!
  return { ...c, support: s.id, energy: s.energy, health: s.health, color: s.color }
}

export function findSupport(id: string | undefined): SupportDef | undefined {
  return TG_SUPPORTS.find(s => s.id === id)
}

// Caractéristiques dans l'ordre Agression, Courage, Pragmatisme, Empathie, Prudence, Spiritualité
function traits(...values: number[]): Partial<Record<TraitKey, number>> {
  return Object.fromEntries(TRAITS.map((t, i) => [t.key, values[i] ?? 0]))
}

// Chapitres numérotés simplement : chapters(6, 6, 6) -> 1, 2, 3
function numbered(...parts: number[]): ChapterDef[] {
  return parts.map((p, i) => ({ label: String(i + 1), parts: p }))
}

// Personnages de Tainted Grail : liste commune aux quatre parties, tous jouables partout.
// La mort rouge n'a pas de personnages à elle : on y reprend ceux d'une autre campagne.
const TG_CHARACTERS: CharacterDef[] = [
  // La chute d'Avalon
  onSupport('support-2', { name: 'Beor', traits: traits(2, 1, 1, 0, 1, 0), start: { food: 3, wealth: 1 } }),
  onSupport('support-1', { name: 'Ailei', traits: traits(0, 1, 1, 2, 1, 0), start: { food: 3, reputation: 1 } }),
  onSupport('support-3', { name: 'Larve', traits: traits(1, 1, 0, 0, 1, 2), start: { food: 2, magic: 2 } }),
  onSupport('support-4', { name: 'Arev', traits: traits(1, 1, 1, 1, 1, 0), start: { food: 2, wealth: 1, magic: 1 } }),
  // L'âge des légendes
  onSupport('support-2', { name: 'Caolin', traits: traits(1, 0, 1, 2, 1, 0), start: { food: 4 } }),
  onSupport('support-3', { name: 'Duana', traits: traits(1, 1, 1, 1, 0, 1), start: { food: 2, magic: 2 } }),
  onSupport('support-1', { name: 'Naazir', traits: traits(1, 1, 1, 1, 1, 0), start: { food: 2, wealth: 2 } }),
  onSupport('support-4', { name: 'Thébalt', traits: traits(1, 2, 0, 1, 0, 1), start: { food: 2, wealth: 1, magic: 1 } }),
  // Le dernier chevalier
  onSupport('support-2', { name: 'Dagan', traits: traits(2, 0, 1, 0, 1, 1), start: { food: 2, wealth: 1, reputation: 1 } }),
  onSupport('support-3', { name: 'Mabd', traits: traits(1, 2, 0, 1, 0, 1), start: { food: 1, reputation: 3, magic: 1 } }),
  onSupport('support-1', { name: 'Fyul', traits: traits(0, 1, 1, 1, 2, 0), start: { food: 2, magic: 2 } }),
  onSupport('support-4', { name: 'Sloan', traits: traits(0, 2, 0, 0, 2, 1), start: { food: 1, wealth: 3, magic: 1 } }),
  // Jouable dans toutes les parties, sur le plateau libre de son choix (le bleu est déconseillé :
  // plus difficile). Trouvé par Cyril sur internet le 15 déc. 2026, pas dans un livret.
  { name: 'Niamh', energy: null, health: null, anySupport: true, hardSupports: ['support-2'], traits: traits(1, 1, 1, 1, 1, 1), start: { food: 1, wealth: 1 }, color: 'from-red-600 to-red-800' }
]

// Marge d'impression des illustrations de lieu : 2 % mesurés sur La Chute d'Avalon (101, 103, 104, 105).
// Une boîte dont les cartes se raccordent autrement reçoit ici sa propre valeur.
const DEFAULT_CARD_BLEED = 0.02
const TG_CARD_BLEED: Partial<Record<GameId, number>> = {
  // Mesuré sur 215 | 214 : le meilleur raccord est vers 47 px de recouvrement sur 900
  'tg-dernier-chevalier': 0.026
}

// Jeux où la règle du Wyrd est vérifiée. Les autres boîtes y entreront une fois leur livret relu.
const WYRD_GAMES: GameId[] = ['tg-chute-avalon']

// Jeux où l'appli gère le Cours du Jour (utils/rules/day.ts) : bouton « Fin de journée » de l'exploration.
// Les autres boîtes ont leurs variantes : leur écrire leurs règles avant de les ajouter ici.
const DAY_GAMES: GameId[] = ['tg-chute-avalon']

// Nombre de parties de chaque chapitre : VALEURS DONNÉES PAR CYRIL, RÉFÉRENCE. Ce sont des données de départ,
// chargées telles quelles : ne jamais les déduire des textes ni les corriger d'après un verset. Si un texte
// cite une partie au-delà (La Mort Rouge 999/116 et 999/415 citent une « 4e partie » du chapitre 1), on le
// signale à Cyril ; la fenêtre « Fin de partie de chapitre » accepte de toute façon une partie hors liste.
const TG_CHAPTERS: Record<string, ChapterDef[]> = {
  'tg-chute-avalon': [
    { label: '1', parts: 6 },
    { label: '2', parts: 3 },
    { label: '3A', parts: 5 },
    { label: '3B', parts: 2 },
    { label: '4A', parts: 3 },
    { label: '4B', parts: 4 },
    ...[3, 2, 2, 2, 2, 3, 2, 1, 2, 1, 1].map((parts, i) => ({ label: String(i + 5), parts }))
  ],
  'tg-age-legendes': numbered(6, 3, 4, 2, 1, 3, 1, 4, 1, 3, 1, 3, 2, 3, 1),
  'tg-dernier-chevalier': numbered(5, 5, 3, 4, 3, 4, 1, 2, 1, 3, 1, 3, 6, 3, 3),
  'tg-mort-rouge': numbered(1, 3, 4, 2, 2, 3, 2)
}

// Les textes n'écrivent pas toujours un statut comme la feuille de statuts de l'appli : pluriels, mots
// inversés, restes d'anglais. Un statut absent de l'appli n'a pas sa place ici : il reste « inconnu ».
const STATUS_ALIASES: Partial<Record<GameId, Record<string, string>>> = {
  'kings-of-ruin': {
    'Complots et manigances': 'Conspirations et manigances',
    'Face à la Ruine': 'Faire face à la Ruine',
    'Personal Matters': 'Affaires personnelles'
  },
  'tg-age-legendes': { 'Étranges Rencontres': 'Rencontres Étranges' },
  'tg-dernier-chevalier': {
    'Moyens de Survie': 'Moyen de survie',
    'Rencontres Sauvages': 'Rencontre sauvage',
    'Richesses du Passé': 'Richesse du passé',
    'Sauvés par la Déesse': 'Sauvé par la déesse'
  },
  'tg-mort-rouge': { 'Llys-iaith': 'Lys-iaith' }
}

function tainted(id: GameId, subtitle: string): GameDef {
  return {
    id,
    title: `Tainted Grail : ${subtitle}`,
    short: subtitle,
    locationFamily: 'tainted-grail',
    labels: { dream: 'Rêve', nightmare: 'Cauchemar', menhir: 'Menhir' },
    resources: [
      { key: 'food', label: 'Nourr.' },
      { key: 'wealth', label: 'Richesse' },
      { key: 'reputation', label: 'Réput.' },
      { key: 'experience', label: 'Exp.' },
      { key: 'magic', label: 'Magie' }
    ],
    hasTraits: true,
    hasGuardians: true,
    hasWyrd: WYRD_GAMES.includes(id),
    dayCycle: DAY_GAMES.includes(id) ? AVALON_DAY : null,
    characters: TG_CHARACTERS,
    chapters: TG_CHAPTERS[id] ?? [],
    hasReplacements: true,
    cardBleed: TG_CARD_BLEED[id] ?? DEFAULT_CARD_BLEED,
    helpCards: [...TG_HELP_CARDS, ...(TG_GAME_HELP_CARDS[id] ?? [])],
    statusAliases: STATUS_ALIASES[id] ?? {},
    verdicts: true
  }
}

export const GAMES: GameDef[] = [
  {
    id: 'kings-of-ruin',
    title: 'Tainted Grail : Kings of Ruin',
    short: 'Kings of Ruin',
    locationFamily: 'kings-of-ruin',
    labels: { dream: 'Vision', nightmare: null, menhir: 'Pierre' },
    resources: [
      { key: 'food', label: 'Nourr.' },
      { key: 'wealth', label: 'Richesse' },
      { key: 'experience', label: 'Exp.' },
      { key: 'magic', label: 'Magie' }
    ],
    hasTraits: false,
    hasGuardians: false,
    hasWyrd: false,
    dayCycle: null,
    characters: withColors([
      { name: 'Iunis', energy: 6, health: 9 },
      { name: 'Gerdwyn', energy: 6, health: 8 },
      { name: 'Elgan', energy: 6, health: 7 },
      { name: 'Osbert', energy: 7, health: 5 }
    ]),
    chapters: numbered(6, 6, 6, 6, 6, 6, 6, 6, 6, 6),
    hasReplacements: false,
    cardBleed: DEFAULT_CARD_BLEED,
    helpCards: [],
    statusAliases: STATUS_ALIASES['kings-of-ruin'] ?? {},
    verdicts: false
  },
  tainted('tg-chute-avalon', "La chute d'Avalon"),
  tainted('tg-age-legendes', "L'âge des légendes"),
  tainted('tg-dernier-chevalier', 'Le dernier chevalier'),
  tainted('tg-mort-rouge', 'La mort rouge')
]

export const DEFAULT_GAME: GameId = 'kings-of-ruin'

export function getGame(id: string | null | undefined): GameDef {
  return GAMES.find(g => g.id === id) ?? GAMES.find(g => g.id === DEFAULT_GAME)!
}

export function isGameId(id: unknown): id is GameId {
  return typeof id === 'string' && GAMES.some(g => g.id === id)
}

export function findCharacter(game: GameDef, name: string): CharacterDef | undefined {
  return game.characters.find(c => c.name === name)
}

// Résumé court d'un personnage pour les listes de choix : "É 6 · S 9" ou "Agr. 2 · Cour. 1…"
export function describeCharacter(c: CharacterDef): string {
  const parts: string[] = []
  const support = findSupport(c.support)
  if (support) parts.push(support.label)
  if (c.energy !== null) parts.push(`É ${c.energy}`)
  if (c.health !== null) parts.push(`S ${c.health}`)
  if (c.traits) parts.push(TRAITS.map(t => `${t.short} ${c.traits![t.key] ?? 0}`).join(' '))
  return parts.join(' · ')
}

// ===== Suivi des chapitres (le « fromage ») =====
// Campaign.chapterSlices : une valeur par chapitre, séparées par des virgules.
// - Ancien format, un nombre : « 2 » = deux parts allumées, sans savoir lesquelles. On le lit comme les
//   parties 1 et 2 (parcours linéaire), faute de mieux.
// - Format actuel, « p » suivi des numéros des parties jouées : « p1.3 » = parties 1 et 3 ; « p » = aucune.
//   Il garde aussi une partie que la définition du jeu ne connaît pas (« Autre partie… »).
// Un chapitre ne passe au format actuel qu'à sa première modification : rien n'est converti d'office.
const PLAYED_LIMIT = 12 // même plafond que MAX_CHAPTER_PART, déclaré plus bas

function parsePlayedToken(token: string | undefined, parts: number): number[] {
  const t = (token ?? '').trim()
  if (t.startsWith('p')) {
    const list = t.slice(1).split('.').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= PLAYED_LIMIT)
    return [...new Set(list)].sort((a, b) => a - b)
  }
  const n = parseInt(t)
  const count = Number.isInteger(n) ? Math.max(0, Math.min(parts, n)) : 0
  return Array.from({ length: count }, (_, i) => i + 1)
}

// Parties jouées de chaque chapitre du jeu, dans l'ordre des chapitres
export function parseChapterPlayed(raw: string | null | undefined, chapters: ChapterDef[]): number[][] {
  const tokens = (raw || '').split(',')
  return chapters.map((chapter, i) => parsePlayedToken(tokens[i], chapter.parts))
}

// Réécrit la valeur d'UN chapitre au format actuel ; les autres chapitres gardent leur écriture
export function writeChapterPlayed(raw: string | null | undefined, chapters: ChapterDef[], index: number, played: number[]): string {
  const tokens = (raw || '').split(',')
  const clean = [...new Set(played.filter(n => Number.isInteger(n) && n >= 1 && n <= PLAYED_LIMIT))].sort((a, b) => a - b)
  return chapters.map((_, i) => (i === index ? `p${clean.join('.')}` : (tokens[i] ?? '').trim() || '0')).join(',')
}

// Nombre de parties jouées par chapitre (pour savoir si un chapitre est engagé)
export function parseChapterSlices(raw: string | null | undefined, chapters: ChapterDef[]): number[] {
  return parseChapterPlayed(raw, chapters).map(list => list.length)
}

// Suit les remplacements X -> Y -> Z jusqu'au lieu effectif. Protégé contre les boucles.
export function resolveLocation(number: number, replacements: { fromNumber: number; toNumber: number }[]): number {
  const map = new Map(replacements.map(r => [r.fromNumber, r.toNumber]))
  const seen = new Set<number>()
  let current = number
  while (map.has(current) && !seen.has(current)) {
    seen.add(current)
    current = map.get(current)!
  }
  return current
}

// ===== Déroulé des chapitres =====
// Les chapitres « 3A » et « 3B » sont deux branches exclusives : dès que l'une est engagée,
// l'autre ne sera pas jouée. Le chapitre suivant n'est pas forcément le numéro suivant.

export interface ChapterState {
  currentChapter: string | null // libellé du chapitre en cours
  chapterHistory: string // libellés des chapitres terminés, dans l'ordre : "1,2,3A"
  chapterSlices: string
}

// "3A" -> "3", "12" -> "12"
export function chapterGroup(label: string): string {
  return label.replace(/[^0-9]+$/, '')
}

// ===== Partie de chapitre =====
// Un chapitre se joue en parties (« Chapitre 6 : 3e partie »), et l'on ne passe pas toujours à la suivante.
// La campagne retient la partie en cours ; le nombre de parties d'un chapitre est celui de ChapterDef.
// Plafond accepté par le serveur : au-delà du plus long chapitre connu, pour ne jamais bloquer une partie
// que le livre annonce et que l'appli ignore.
export const MAX_CHAPTER_PART = 12

export function ordinalPart(n: number): string {
  return n === 1 ? '1re' : `${n}e`
}

// « Chapitre 6, 3e partie » ; « Chapitre 6 » si la partie n'est pas précisée ; « non choisi » sans chapitre
export function chapterPlace(chapter: string | null | undefined, part: number | null | undefined): string {
  if (!chapter) return 'Chapitre non choisi'
  return part ? `Chapitre ${chapter}, ${ordinalPart(part)} partie` : `Chapitre ${chapter}`
}

// Parties à proposer pour un chapitre : celles du jeu, plus celle qu'on demande si le jeu ne la connaît pas
export function chapterParts(chapters: ChapterDef[], label: string | null | undefined, extra?: number | null): number[] {
  const known = chapters.find(c => c.label === label)?.parts ?? 0
  const count = Math.max(known, extra && extra <= MAX_CHAPTER_PART ? extra : 0)
  return Array.from({ length: count }, (_, i) => i + 1)
}

export function parseHistory(raw: string | null | undefined): string[] {
  return (raw || '').split(',').map(s => s.trim()).filter(Boolean)
}

// Chapitres engagés : terminés, en cours, ou dont au moins une part est allumée
export function engagedChapters(chapters: ChapterDef[], state: ChapterState): Set<string> {
  const engaged = new Set(parseHistory(state.chapterHistory))
  if (state.currentChapter) engaged.add(state.currentChapter)
  parseChapterSlices(state.chapterSlices, chapters).forEach((n, i) => {
    if (n > 0) engaged.add(chapters[i].label)
  })
  return engaged
}

// Branches écartées : un autre chapitre du même numéro a été engagé
export function discardedChapters(chapters: ChapterDef[], state: ChapterState): Set<string> {
  const engaged = engagedChapters(chapters, state)
  const discarded = new Set<string>()
  for (const c of chapters) {
    if (engaged.has(c.label)) continue
    const rival = chapters.some(o => o.label !== c.label && chapterGroup(o.label) === chapterGroup(c.label) && engaged.has(o.label))
    if (rival) discarded.add(c.label)
  }
  return discarded
}

// Proposition par défaut : le premier chapitre après le chapitre en cours qui n'est ni écarté ni
// terminé, ni une branche du chapitre qu'on vient de finir. Les joueurs peuvent en choisir un autre.
export function suggestNextChapter(chapters: ChapterDef[], state: ChapterState): string | null {
  const done = new Set(parseHistory(state.chapterHistory))
  const current = state.currentChapter
  if (current) done.add(current)
  // Finir le chapitre en cours écarte aussi ses branches sœurs
  const discarded = discardedChapters(chapters, { ...state, chapterHistory: [...done].join(',') })
  const start = current ? chapters.findIndex(c => c.label === current) + 1 : 0
  const next = chapters.slice(start).find(c => !done.has(c.label) && !discarded.has(c.label))
  return next?.label ?? null
}

// Un personnage dans une équipe : son nom et, s'il n'a pas de plateau à lui, celui qu'on lui a choisi
export interface TeamSlot { characterType: string; support?: string | null }

// Plateau sur lequel un personnage est joué dans une campagne
export function characterSupport(game: GameDef, slot: TeamSlot): SupportDef | undefined {
  return findSupport(slot.support ?? findCharacter(game, slot.characterType)?.support)
}

// Plateaux encore libres à côté d'une équipe
export function freeSupports(game: GameDef, team: TeamSlot[]): SupportDef[] {
  const used = new Set(team.map(m => characterSupport(game, m)?.id).filter(Boolean))
  return TG_SUPPORTS.filter(s => !used.has(s.id))
}

// Personnages encore choisissables à côté de ceux déjà pris : pas deux fois le même,
// et pas deux personnages du même support (un seul support physique par couleur)
export function selectableCharacters(game: GameDef, team: TeamSlot[]): CharacterDef[] {
  const taken = team.map(m => m.characterType)
  const free = new Set(freeSupports(game, team).map(s => s.id))
  return game.characters.filter(c => !taken.includes(c.name)
    && !(c.support && !free.has(c.support))
    && !(c.anySupport && free.size === 0))
}
