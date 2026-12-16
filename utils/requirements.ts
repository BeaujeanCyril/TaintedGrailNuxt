// Ce que l'appli sait reconnaître dans un texte du jeu, et vérifier contre l'état de la campagne.
// Première brique : les statuts (avec leur partie) et les cartes Secret, pour dire « détenu » ou non.
// Deuxième brique : le chapitre et la partie de chapitre cités, pour dire « en cours » ou non.
// Le texte est découpé en atomes typés ; chaque atome s'évalue seul. Les étapes suivantes (caractéristiques,
// ressources, chapitre, puis verdict sur un choix entier) ajouteront leurs types d'atome ici.
// Module sans dépendance : il ne connaît ni Vue ni le jeu ; les alias de noms viennent de la définition du jeu.

// ----- ce que la campagne détient -----
export interface HeldStatus {
  id?: number // identifiant du statut dans l'appli, pour le cocher depuis un texte
  name: string
  checkboxCount: number
  checked: number[] // numéros des cases cochées
}
export interface HeldSecret {
  number: number
  holder: string | null // nom du personnage qui la porte ; null = le groupe
}
export interface Holdings {
  statuses: HeldStatus[]
  secrets: HeldSecret[]
  // Nom écrit dans les textes → nom du statut dans l'appli (pluriels, variantes) : voir utils/games.ts
  statusAliases?: Record<string, string>
  // Chapitre et partie en cours (libellé « 6 », « 3A »). Absent = les chapitres cités ne sont pas marqués.
  chapter?: { current: string | null; part: number | null }
  // Personnages de la campagne, avec leurs compteurs et le lieu qu'ils occupent : pour juger un prérequis
  // (utils/verdicts.ts). Absent = aucun verdict qui dépende des personnages.
  party?: PartyMember[]
  // Le jeu a des verdicts sur les choix (utils/verdicts.ts) ; Kings of Ruin n'en a pas pour l'instant
  verdicts?: boolean
  // Tous les personnages du jeu (pas seulement ceux de la campagne) : « Si vous jouez Sloan »
  characterNames?: string[]
}
export type StatKey =
  | 'aggression' | 'courage' | 'pragmatism' | 'empathy' | 'caution' | 'spirituality'
  | 'food' | 'wealth' | 'magic' | 'reputation' | 'experience' | 'energy' | 'health' | 'terror'
export interface PartyMember {
  id?: number
  name: string
  location: number | null
  stats: Partial<Record<StatKey, number>>
}

// ----- atomes -----
// start / end : la portion du texte à marquer (le nom du statut, le numéro de la carte), jamais plus.
// from / to : toute la tournure (« la 2e partie du statut « Pictes » »), pour juger un prérequis entier.
interface Span { start: number; end: number; from: number; to: number }
export interface StatusAtom extends Span {
  kind: 'status'
  name: string // tel qu'écrit dans le texte
  parts: number[] // parties citées (« 2e partie ») ; vide = le statut en général
  anyPart: boolean // « 1re ou 2e partie » : une seule suffit
  count: number | null // « au moins 4 parties » ; null sinon
  all: boolean // « toutes les parties »
}
export interface SecretAtom extends Span {
  kind: 'secret'
  number: number
  group: number // même valeur pour les cartes citées d'un trait (« cartes Secret 82 ou 93 »)
  any: boolean // « 82 ou 93 » : une seule suffit
}
// Chapitres cités : « chapitre 6 », « chapitres 5 à 7 », « chapitre 14 ou 15 », « chapitre 3B ou plus »
export interface ChapterRef { from: number; to: number; letter: string | null }
export interface ChapterAtom extends Span {
  kind: 'chapter'
  // condition : « Seulement lors du chapitre 6 », « Si vous jouez le chapitre 13, 5e partie »
  // card : « résolvez la carte Chapitre 6 : 3e Partie » — le livre annonce un passage à cette partie
  role: 'condition' | 'card'
  chapters: ChapterRef[]
  orMore: boolean // « chapitre 3 ou plus »
  parts: number[] // « 1re ou 2e partie » ; vide = tout le chapitre
  partsOrMore: boolean // « 3e partie ou plus »
}
export type Atom = StatusAtom | SecretAtom | ChapterAtom

// held : détenu. missing : pas détenu (ce n'est pas une faute : une condition peut l'exiger).
// unknown : l'appli ne connaît pas ce statut, elle n'affirme rien.
export type Verdict = 'held' | 'missing' | 'unknown'
export interface Evaluation {
  verdict: Verdict
  label: string // phrase lisible, pour l'info-bulle
  // Carte de chapitre citée : la partie vers laquelle le livre envoie. L'appli le propose, ne l'applique jamais seule.
  move?: { chapter: string; part: number }
}

// Nom mis à plat pour la comparaison : ni accents, ni casse, ni ponctuation, ni espaces. Les textes coupent
// les noms en fin de ligne (« Sé-\ncheresse », « Verre-\nde-Wyrd ») : seules les lettres et les chiffres comptent.
export function foldName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

const T = '(?:\\s|</?(?:b|i|cb|c)>)*' // espaces et balises entre deux mots
const ORD = '\\d+\\s*(?:re|ère|er|ème|nde|e)\\b'
const STATUS_RE = new RegExp(
  // « la 2e partie du », « la 1re ou 2e partie de ce même », « au moins 4 parties du »
  `(?:(?<ords>${ORD}(?:${T}(?:,|ou|et)${T}(?:(?:la|le|les)${T})?${ORD})*)${T}parties?${T}(?:du|de\\s+ce(?:\\s+même)?|de\\s+votre|des)${T}` +
  `|(?:au\\s+moins${T})?(?<count>\\d+)${T}parties?${T}(?:du|de\\s+ce|de\\s+votre|des)${T}` +
  `|(?<all>toutes${T}les${T}parties)${T}(?:du|de\\s+ce|de\\s+votre|des)${T}` +
  `|(?<same>ce(?:\\s+même)?\\s+))?` +
  // « statut », parfois coupé par une balise (« statu<b>t »)
  `statu(?:<b>)?ts?` +
  // le nom : entre guillemets (« Pictes ») ou seul dans un gras (<b>Pictes</b>)
  `(?:${T}[«"“]\\s*(?<quoted>[^»"”<]+?)\\s*[»"”]|(?:\\s|</?i>)*<(?:b|cb)>\\s*(?<bold>[^<«»"“”]+?)\\s*</(?:b|cb)>)?`,
  'giud'
)

// Après « carte Secret » : numéros, noms propres et liaisons (« 11, Rites du Menhir », « 7 et 11 », « … (58) »).
// La lecture s'arrête au premier mot ordinaire ; un nombre suivi d'une ressource ou de « partie » n'est pas une carte.
const SECRET_HEAD = /cartes?\s+Secrets?/giu
const SECRET_TOKEN = /\s+|<\/?(?:b|i|cb|c)>|[,()«»“”":;]|n°|(?<num>\d+)(?![\p{L}\d])|(?:d|l)[’']|(?:et|ou|de|du|des|la|le|les|à|au|aux|en)(?![\p{L}\d])|(?!(?:Chapitres?|Parties?|Lieux?|Statuts?|Entrées?|Versets?|Jours?|Quêtes?|Rencontres?|Fin|Gagnez|Payez|Défaussez|Placez|Trouvez|Si)(?![\p{L}]))\p{Lu}[\p{L}’'-]*/yu
const NOT_A_CARD = /^(?:\s|<\/?(?:b|i)>)*(?:@|<cb>|(?:Rich|Nour|Mag|Exp|Rep|pions?|parties?|personnages?|joueurs?|points?|fois|jours?)(?![\p{L}]))/iu

// Suite d'une liste de statuts : « statuts « Loyalistes » ou « Rebelles » », « des statuts suivants : – « A » – « B » »
const STATUS_NEXT = /(?:\s|<\/?(?:b|i|cb|c)>|[–,:;-]|suivants|ou|et)*[«“]\s*([^»”<]+?)\s*[»”]/yud
// Ce qui peut traîner entre « statut » et un nom sans guillemets ni gras propres (balises cassées comprises)
const STATUS_JUNK = /^(?:\s|<\/?\w*>|,b>|[«“"'’:]|de\s+|d[’'])*/u

// Chapitre cité, avec ses parties : « chapitre 13, 5e partie », « Chapitre 6 : 1re ou 2e Partie », « Chapitre 3B: Partie 2 »,
// « chapitres 5 à 7 », « chapitres 14 ou 15 », « Chapitre 3 ou plus ». Sensible à la casse : « 3A » est une branche,
// « 2e » un ordinal. Un nombre suivi d'un ordinal appartient aux parties, pas aux chapitres.
const CH_LABEL = '\\d+(?!\\d)(?:[A-D](?![\\p{L}\\d]))?(?!\\s*(?:re|ère|er|ème|nde|e)(?![\\p{L}]))'
const CH_MORE = `${T}ou${T}plus(?![\\p{L}])`
const CHAPTER_RE = new RegExp(
  `[Cc]hapitres?${T}(?<labels>${CH_LABEL}(?:${T}(?:,|ou|et|à|-|–)${T}${CH_LABEL})*)(?<more>${CH_MORE})?` +
  `(?:${T}[,:]?${T}(?:(?<ords>${ORD}(?:${T}(?:,|ou|et)${T}${ORD})*)${T}[Pp]arties?|[Pp]arties?${T}(?<nums>\\d+(?:${T}(?:,|ou|et)${T}\\d+)*))(?<pmore>${CH_MORE})?)?`,
  'gud'
)
// Ce qui précède dit à quoi sert la citation. Tout le reste (« vous avez terminé le chapitre en cours »,
// « la carte de mise en place du chapitre 5 ») n'est ni une condition ni une carte de partie : pas de repère.
const CH_CONDITION = /(?:lors|pendant|durant|au cours)\s+(?:du|des|de|d[’']un)\s*$|jou(?:ez|er|e|ant|iez)\s*(?:le\s*|les\s*|au\s+|aux\s+)?$|requiert\s+(?:le\s+)?$|personnages\s+et\s+(?:le\s+)?$/iu
const CH_CARD = /cartes?\s+(?:[ÉE]v[ée]nement\s+|Quête\s+)?$|(?:r[ée]so[lu]\p{L}+|trouve[rz])\s+(?:le\s+|la\s+)?$/iu
const plain = (s: string) => s.replace(/<\/?\w+>/g, '').replace(/\s+/g, ' ')

function findChapters(text: string): ChapterAtom[] {
  const atoms: ChapterAtom[] = []
  for (const m of text.matchAll(CHAPTER_RE)) {
    const g = m.groups!
    const before = plain(text.slice(0, m.index!))
    const after = plain(text.slice(m.index! + m[0].length))
    const parts = [...(g.ords ?? g.nums ?? '').matchAll(/\d+/g)].map(n => parseInt(n[0]))
    // Un texte réduit à « Chapitre 5 » est l'intitulé d'une condition
    const alone = !/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)
    const role = CH_CARD.test(before) && parts.length ? 'card' : CH_CONDITION.test(before) || alone ? 'condition' : null
    if (!role) continue
    const chapters: ChapterRef[] = []
    let range = false
    for (const tok of plain(g.labels).matchAll(/(\d+)([A-D])?|(à|-|–)/g)) {
      if (tok[3]) { range = true; continue }
      const n = parseInt(tok[1])
      if (range && chapters.length) chapters[chapters.length - 1].to = n
      else chapters.push({ from: n, to: n, letter: tok[2] ?? null })
      range = false
    }
    // Le marquage ne chevauche jamais une balise : il s'arrête avant
    const tag = m[0].indexOf('<')
    atoms.push({
      kind: 'chapter', role, chapters, orMore: g.more !== undefined, parts, partsOrMore: g.pmore !== undefined,
      start: m.index!, end: m.index! + (tag > 0 ? tag : m[0].length), from: m.index!, to: m.index! + m[0].length
    })
  }
  return atoms
}

// Nom d'un statut connu écrit juste après « statut », quand ni guillemets ni gras ne le délimitent proprement
function knownNameAt(text: string, from: number, known: Set<string>): { name: string; start: number; end: number; to: number } | null {
  const window = text.slice(from, from + 90)
  const skip = STATUS_JUNK.exec(window)![0].length
  let best = 0
  let words = 0
  for (const w of window.slice(skip).matchAll(/[\p{L}\p{N}]+/gu)) {
    if (++words > 9) break
    const end = skip + w.index! + w[0].length
    if (known.has(foldName(window.slice(skip, end).replace(/<\/?\w*>/g, ' ')))) best = end
  }
  if (!best) return null
  const name = window.slice(skip, best).replace(/<\/?\w*>/g, ' ').replace(/\s+/g, ' ')
  // Le marquage ne chevauche jamais une balise : il s'arrête avant
  const tag = window.slice(skip, best).indexOf('<')
  return { name, start: from + skip, end: from + (tag > 0 ? skip + tag : best), to: from + best }
}

// knownStatuses : noms connus de l'appli (et leurs alias), pour reconnaître aussi un nom mal délimité.
// context : ce qui se lit juste avant ce texte dans le même verset ; « ce statut » y trouve son nom.
export function findAtoms(text: string, knownStatuses: string[] = [], context = ''): Atom[] {
  const atoms: Atom[] = []
  const known = new Set(knownStatuses.map(foldName))
  let last: StatusAtom | null = context
    ? findAtoms(context, knownStatuses).filter((a): a is StatusAtom => a.kind === 'status').pop() ?? null
    : null
  for (const m of text.matchAll(STATUS_RE)) {
    const g = m.groups!
    const which = g.quoted !== undefined ? 'quoted' : g.bold !== undefined ? 'bold' : null
    const asked = {
      parts: g.ords ? [...g.ords.matchAll(/\d+/g)].map(n => parseInt(n[0])) : [],
      anyPart: /\bou\b/i.test(g.ords ?? ''),
      count: g.count ? parseInt(g.count) : null,
      all: g.all !== undefined
    }
    const after = m.index! + m[0].length
    const found = which ? null : knownNameAt(text, after, known)
    if (which || found) {
      const [start, end] = which ? m.indices!.groups![which] : [found!.start, found!.end]
      last = { kind: 'status', name: which ? g[which] : found!.name, ...asked, start, end, from: m.index!, to: which ? after : found!.to }
      atoms.push(last)
      // Les noms suivants de la même liste portent la même demande
      let at = which ? after : end
      while (which === 'quoted' || !which) {
        STATUS_NEXT.lastIndex = at
        const next = STATUS_NEXT.exec(text)
        if (!next) break
        atoms.push({ kind: 'status', name: next[1], ...asked, start: next.indices![1][0], end: next.indices![1][1], from: next.index + next[0].search(/[«“]/), to: next.index + next[0].length })
        at = next.index + next[0].length
      }
    } else if (/statuts\b/i.test(m[0])) {
      // « des statuts suivants : – « A » – « B » »
      let at = after
      let first = true
      for (;;) {
        STATUS_NEXT.lastIndex = at
        const next = STATUS_NEXT.exec(text)
        if (!next) break
        last = { kind: 'status', name: next[1], ...asked, start: next.indices![1][0], end: next.indices![1][1], from: first ? m.index! : next.index + next[0].search(/[«“]/), to: next.index + next[0].length }
        first = false
        atoms.push(last)
        at = next.index + next[0].length
      }
    } else if (last && /(?:^|\s)ce(?:\s+même)?\s+statu/i.test(m[0])) {
      // « la 2e partie de ce même statut », « gagnez ce statut » : le statut nommé juste avant ; on marque ces mots-là
      atoms.push({ ...last, ...asked, start: m.index!, end: after, from: m.index!, to: after })
    }
  }
  for (const head of text.matchAll(SECRET_HEAD)) {
    let at = head.index! + head[0].length
    const cards: SecretAtom[] = []
    let solid = at // fin du dernier numéro, nom propre ou fermeture : les liaisons qui traînent n'en font pas partie
    let any = false
    let pendingOr = false
    while (at < text.length) {
      SECRET_TOKEN.lastIndex = at
      const tok = SECRET_TOKEN.exec(text)
      if (!tok) break
      const num = tok.groups?.num
      if (num !== undefined) {
        if (NOT_A_CARD.test(text.slice(at + tok[0].length))) break
        cards.push({ kind: 'secret', number: parseInt(num), start: at, end: at + tok[0].length, from: head.index!, to: at + tok[0].length, group: head.index!, any: false })
        if (pendingOr) any = true
      }
      if (/^ou$/i.test(tok[0])) pendingOr = cards.length > 0
      else if (num !== undefined || /^\p{Lu}/u.test(tok[0])) pendingOr = false
      if (num !== undefined || /^[\p{Lu})»”"]/u.test(tok[0])) solid = at + tok[0].length
      at += tok[0].length
    }
    for (const c of cards) atoms.push({ ...c, to: solid, any })
  }
  atoms.push(...findChapters(text))
  // Dans l'ordre du texte, sans chevauchement (un numéro de carte dans le nom d'un statut ne compte pas deux fois)
  atoms.sort((a, b) => a.start - b.start)
  return atoms.filter((a, i) => i === 0 || a.start >= atoms[i - 1].end)
}

function ordinal(n: number): string {
  return n === 1 ? '1re' : `${n}e`
}

export function findStatus(name: string, holdings: Holdings): HeldStatus | null {
  const folded = foldName(name)
  const aliases = holdings.statusAliases ?? {}
  const alias = Object.keys(aliases).find(k => foldName(k) === folded)
  const wanted = alias ? foldName(aliases[alias]) : folded
  return holdings.statuses.find(s => foldName(s.name) === wanted) ?? null
}

function evaluateStatus(atom: StatusAtom, holdings: Holdings): Evaluation {
  const status = findStatus(atom.name, holdings)
  if (!status) {
    // « Loyalistes ou Rebelles » : deux statuts dans les mêmes guillemets
    const names = atom.name.split(/\s+ou\s+/i)
    if (names.length > 1) {
      const each = names.map(name => evaluateStatus({ ...atom, name }, holdings))
      if (each.every(e => e.verdict !== 'unknown')) {
        const held = each.some(e => e.verdict === 'held')
        return { verdict: held ? 'held' : 'missing', label: each.map(e => e.label).join(' ; ') }
      }
    }
    return { verdict: 'unknown', label: `Statut « ${atom.name.replace(/\s+/g, ' ')} » : l'appli ne le connaît pas, à vérifier sur la feuille` }
  }
  const title = `Statut « ${status.name} »`
  if (atom.parts.some(p => p < 1 || p > status.checkboxCount)) {
    return { verdict: 'unknown', label: `${title} : ${ordinal(Math.max(...atom.parts))} partie absente de l'appli (${status.checkboxCount} au plus), à vérifier` }
  }
  if (atom.all) {
    const held = status.checked.length >= status.checkboxCount
    return { verdict: held ? 'held' : 'missing', label: `${title} : ${status.checked.length} partie${status.checked.length > 1 ? 's' : ''} détenue${status.checked.length > 1 ? 's' : ''} sur ${status.checkboxCount}` }
  }
  if (atom.parts.length) {
    const has = (p: number) => status.checked.includes(p)
    const held = atom.anyPart ? atom.parts.some(has) : atom.parts.every(has)
    const which = atom.parts.map(ordinal).join(atom.anyPart ? ' ou ' : ' et ')
    return { verdict: held ? 'held' : 'missing', label: `${title}, ${which} partie : ${held ? 'détenue' : 'non détenue'}` }
  }
  if (atom.count !== null) {
    const held = status.checked.length >= atom.count
    return { verdict: held ? 'held' : 'missing', label: `${title} : ${status.checked.length} partie${status.checked.length > 1 ? 's' : ''} détenue${status.checked.length > 1 ? 's' : ''} sur ${atom.count} demandée${atom.count > 1 ? 's' : ''}` }
  }
  const held = status.checked.length > 0
  const detail = status.checkboxCount > 1 && held ? ` (${status.checked.length} partie${status.checked.length > 1 ? 's' : ''} sur ${status.checkboxCount})` : ''
  return { verdict: held ? 'held' : 'missing', label: `${title} : ${held ? 'détenu' : 'non détenu'}${detail}` }
}

function evaluateSecret(atom: SecretAtom, holdings: Holdings): Evaluation {
  const secret = holdings.secrets.find(s => s.number === atom.number)
  if (!secret) return { verdict: 'missing', label: `Carte Secret ${atom.number} : non détenue` }
  return { verdict: 'held', label: `Carte Secret ${atom.number} : détenue par ${secret.holder ?? 'le groupe'}` }
}

// Noms que findAtoms peut reconnaître sans guillemets : ceux de l'appli et leurs variantes
export function knownStatusNames(holdings: Holdings): string[] {
  return [...holdings.statuses.map(s => s.name), ...Object.keys(holdings.statusAliases ?? {})]
}

// « Chapitre 6, 3e partie », « Chapitres 5 à 7 », « Chapitre 14 ou 15 », « Chapitre 3 ou plus »
function describeChapter(atom: ChapterAtom): string {
  const refs = atom.chapters.map(c => c.from === c.to ? `${c.from}${c.letter ?? ''}` : `${c.from} à ${c.to}`)
  const many = atom.chapters.length > 1 || atom.chapters.some(c => c.from !== c.to)
  const parts = atom.parts.length ? `, ${atom.parts.map(ordinal).join(' ou ')} partie${atom.partsOrMore ? ' ou plus' : ''}` : ''
  return `Chapitre${many ? 's' : ''} ${refs.join(' ou ')}${atom.orMore ? ' ou plus' : ''}${parts}`
}

function evaluateChapter(atom: ChapterAtom, holdings: Holdings): Evaluation {
  const state = holdings.chapter ?? { current: null, part: null }
  const what = describeChapter(atom)
  const one = atom.chapters.length === 1 && atom.chapters[0].from === atom.chapters[0].to && !atom.orMore ? atom.chapters[0] : null
  const move = atom.role === 'card' && one && atom.parts.length === 1 && !atom.partsOrMore
    ? { chapter: `${one.from}${one.letter ?? ''}`, part: atom.parts[0] }
    : undefined
  const now = /^(\d+)([A-Z]*)$/.exec(state.current ?? '')
  if (!now) return { verdict: 'unknown', label: `${what} : le chapitre en cours n'est pas choisi dans l'appli, à vérifier`, move }
  const n = parseInt(now[1])
  const letter = now[2] || null
  const here = `vous jouez le chapitre ${state.current}${state.part ? `, ${ordinal(state.part)} partie` : ''}`
  // Une branche citée (« 3B ») ne se compare qu'à une branche : si l'appli ne suit pas les branches, elle ne tranche pas
  let inChapter: boolean | null = false
  for (const c of atom.chapters) {
    const within = atom.orMore ? n >= c.from : n >= c.from && n <= c.to
    if (!within) continue
    if (c.letter && n === c.from) {
      if (!letter) inChapter = inChapter || null
      else if (letter === c.letter) inChapter = true
    } else inChapter = true
  }
  if (inChapter === null) return { verdict: 'unknown', label: `${what} : l'appli ne sait pas quelle branche du chapitre ${n} vous jouez, à vérifier`, move }
  if (!inChapter) return { verdict: 'missing', label: `${what} : pas en cours (${here})`, move }
  if (!atom.parts.length) return { verdict: 'held', label: `${what} : en cours (${here})`, move }
  if (!state.part) return { verdict: 'unknown', label: `${what} : la partie en cours n'est pas précisée dans l'appli (${here}), à vérifier`, move }
  const held = atom.partsOrMore ? state.part >= Math.min(...atom.parts) : atom.parts.includes(state.part)
  return { verdict: held ? 'held' : 'missing', label: `${what} : ${held ? 'en cours' : 'pas en cours'} (${here})`, move }
}

export function evaluateAtom(atom: Atom, holdings: Holdings): Evaluation {
  return atom.kind === 'status' ? evaluateStatus(atom, holdings) : atom.kind === 'secret' ? evaluateSecret(atom, holdings) : evaluateChapter(atom, holdings)
}
