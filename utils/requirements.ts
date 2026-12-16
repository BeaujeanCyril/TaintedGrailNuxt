// Ce que l'appli sait reconnaître dans un texte du jeu, et vérifier contre l'état de la campagne.
// Première brique : les statuts (avec leur partie) et les cartes Secret, pour dire « détenu » ou non.
// Le texte est découpé en atomes typés ; chaque atome s'évalue seul. Les étapes suivantes (caractéristiques,
// ressources, chapitre, puis verdict sur un choix entier) ajouteront leurs types d'atome ici.
// Module sans dépendance : il ne connaît ni Vue ni le jeu ; les alias de noms viennent de la définition du jeu.

// ----- ce que la campagne détient -----
export interface HeldStatus {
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
}

// ----- atomes -----
// start / end : la portion du texte à marquer (le nom du statut, le numéro de la carte), jamais plus
interface Span { start: number; end: number }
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
}
export type Atom = StatusAtom | SecretAtom

// held : détenu. missing : pas détenu (ce n'est pas une faute : une condition peut l'exiger).
// unknown : l'appli ne connaît pas ce statut, elle n'affirme rien.
export type Verdict = 'held' | 'missing' | 'unknown'
export interface Evaluation {
  verdict: Verdict
  label: string // phrase lisible, pour l'info-bulle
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
  `(?:(?<ords>${ORD}(?:${T}(?:,|ou|et)${T}${ORD})*)${T}parties?${T}(?:du|de\\s+ce(?:\\s+même)?|de\\s+votre|des)${T}` +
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

// Nom d'un statut connu écrit juste après « statut », quand ni guillemets ni gras ne le délimitent proprement
function knownNameAt(text: string, from: number, known: Set<string>): { name: string; start: number; end: number } | null {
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
  return { name, start: from + skip, end: from + (tag > 0 ? skip + tag : best) }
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
      last = { kind: 'status', name: which ? g[which] : found!.name, ...asked, start, end }
      atoms.push(last)
      // Les noms suivants de la même liste portent la même demande
      let at = which ? after : end
      while (which === 'quoted' || !which) {
        STATUS_NEXT.lastIndex = at
        const next = STATUS_NEXT.exec(text)
        if (!next) break
        atoms.push({ kind: 'status', name: next[1], ...asked, start: next.indices![1][0], end: next.indices![1][1] })
        at = next.index + next[0].length
      }
    } else if (/statuts\b/i.test(m[0])) {
      // « des statuts suivants : – « A » – « B » »
      let at = after
      for (;;) {
        STATUS_NEXT.lastIndex = at
        const next = STATUS_NEXT.exec(text)
        if (!next) break
        last = { kind: 'status', name: next[1], ...asked, start: next.indices![1][0], end: next.indices![1][1] }
        atoms.push(last)
        at = next.index + next[0].length
      }
    } else if (last && /(?:^|\s)ce(?:\s+même)?\s+statu/i.test(m[0])) {
      // « la 2e partie de ce même statut », « gagnez ce statut » : le statut nommé juste avant ; on marque ces mots-là
      atoms.push({ ...last, ...asked, start: m.index!, end: after })
    }
  }
  for (const head of text.matchAll(SECRET_HEAD)) {
    let at = head.index! + head[0].length
    while (at < text.length) {
      SECRET_TOKEN.lastIndex = at
      const tok = SECRET_TOKEN.exec(text)
      if (!tok) break
      const num = tok.groups?.num
      if (num !== undefined) {
        if (NOT_A_CARD.test(text.slice(at + tok[0].length))) break
        atoms.push({ kind: 'secret', number: parseInt(num), start: at, end: at + tok[0].length })
      }
      at += tok[0].length
    }
  }
  // Dans l'ordre du texte, sans chevauchement (un numéro de carte dans le nom d'un statut ne compte pas deux fois)
  atoms.sort((a, b) => a.start - b.start)
  return atoms.filter((a, i) => i === 0 || a.start >= atoms[i - 1].end)
}

function ordinal(n: number): string {
  return n === 1 ? '1re' : `${n}e`
}

function findStatus(name: string, holdings: Holdings): HeldStatus | null {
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

export function evaluateAtom(atom: Atom, holdings: Holdings): Evaluation {
  return atom.kind === 'status' ? evaluateStatus(atom, holdings) : evaluateSecret(atom, holdings)
}
