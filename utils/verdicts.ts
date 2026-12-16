// Verdict sur un choix : « possible », « impossible pour l'instant » ou « à vérifier », avec la raison.
// L'appli lit le prérequis écrit dans le texte (statut, carte Secret, chapitre, caractéristique, coût, personnage),
// le confronte à la campagne, et ajoute une ligne de verdict SOUS le texte. Le texte, lui, reste tel quel :
// aucun choix n'est masqué ni bloqué, et dans le doute le verdict est « à vérifier », jamais « impossible ».
//
// Règles de table (Cyril) :
// - seuls les personnages présents sur le lieu comptent ; si personne n'y est, le calcul porte sur tout le groupe ;
// - un seuil de caractéristique est rempli si UN personnage présent l'atteint, sauf si le texte demande de les additionner ;
// - un coût sans précision est payé par UN seul personnage ; « par personnage » / « chaque membre du groupe » : chacun ;
// - « tous les personnages » : tous les personnages de la campagne sont sur le lieu.
// Module sans dépendance : il ne connaît ni Vue ni le jeu.

import { evaluateAtom, findAtoms, foldName, knownStatusNames } from '~/utils/requirements'
import type { Atom, Evaluation, Holdings, PartyMember, StatKey } from '~/utils/requirements'

export type JudgementState = 'ok' | 'ko' | 'unknown'
export interface JudgementLine { state: JudgementState; text: string }
export interface Judgement {
  state: JudgementState
  lines: JudgementLine[] // une ligne par condition reconnue, dans l'ordre du texte
  recognized: boolean // tout le texte a été compris (aucun morceau écarté, aucune condition à vérifier)
}

const STAT_LABELS: Record<StatKey, string> = {
  aggression: 'Agression', courage: 'Courage', pragmatism: 'Pragmatisme', empathy: 'Empathie', caution: 'Prudence',
  spirituality: 'Spiritualité', food: 'Nourriture', wealth: 'Richesse', magic: 'Magie', reputation: 'Réputation',
  experience: 'Expérience', energy: 'Énergie', health: 'Santé', terror: 'Terreur'
}
const TOKEN_STAT: Record<string, StatKey | 'army'> = {
  aggression: 'aggression', agression: 'aggression', agrression: 'aggression', courage: 'courage',
  practicality: 'pragmatism', pragmatism: 'pragmatism', empathy: 'empathy', empathie: 'empathy',
  caution: 'caution', prudence: 'caution', spirituality: 'spirituality',
  energy: 'energy', health: 'health', heath: 'health', terror: 'terror', army: 'army'
}
const ABBR_STAT: Record<string, StatKey> = { rich: 'wealth', nour: 'food', mag: 'magic', exp: 'experience', rep: 'reputation' }

// ----- outils de texte -----
const T = '(?:\\s|</?(?:b|i|cb|c)>)*'
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const plainOf = (s: string) => s.replace(/<\/?\w+>/g, '').replace(/\s+/g, ' ')
const ST = '(?:@[A-Za-z]+@|(?:<(?:cb|c)>\\s*)?(?:Rich|Nour|Mag|Exp|Rep)(?![\\p{L}])\\.?(?:\\s*</(?:cb|c)>)?)'
const STAT_ITEM = new RegExp(`(\\d+)(\\s*(?:ou\\s+plus|\\+))?(?:\\s*(?:en|de)\\s+)?${T}(${ST})(\\s+minimum)?`, 'gu')
const BETWEEN_ITEMS = /^(?:\s|,|et|<\/?\w+>)*$/i
const PER_TAIL = /^(?:\s|<\/?\w+>)*par\s+(?:membre(?:\s+du\s+groupe)?|personnage|joueur)/iu
const PER_HEAD = /chaque\s+(?:membre(?:\s+du\s+groupe)?|personnage|joueur)(?:\s|<\/?\w+>)*(?:paye|payent|paie|paient|perd|perdent)?(?:\s|<\/?\w+>)*$/iu
const EVERYONE = /(?:requiert\s+)?tous\s+les\s+personnages/giu
const SUM_WORDS = /\b(?:total|somme|combin\w*|additionn\w*|cumul\w*|ensemble)\b/

// Passages qui disent seulement qu'il faut regarder la table
const TABLE: { re: RegExp; reason: string }[] = [
  { re: /l[’']emportez|remportez|[ée]chouez|ennemi\s+se\s+replie|r[ée]sultat|obtenez|atteint|\bjet\b|\bdés?\b|if\s+you\s+win|essai/giu, reason: 'jet de dé ou rencontre : à résoudre à la table' },
  { re: /pions?\s+(?:Temps|Quête)|marqueurs?|cadran|figurine|Précurseur|pion\b/giu, reason: 'pion ou marqueur posé sur le lieu : à vérifier sur la table' },
  { re: /lieu\s+\d+\s+est\s+révélé|remplacé\s+le\s+lieu|carte\s+Lieu/giu, reason: 'état de la carte Lieu : à vérifier sur la table' },
  { re: /une\s+fois\s+par\s+exploration/giu, reason: 'limite « une fois par exploration » : à suivre à la table' },
  { re: /@Army@|Armée/giu, reason: "l'Armée n'est pas suivie par l'appli : à vérifier" },
  { re: /Miasme|Filtre|Conclusion|événement\s+spécial/giu, reason: 'règle de la boîte non suivie par l\'appli : à vérifier' }
]
// Ce qui peut traîner dans un prérequis sans en changer le sens
const IGNORED: RegExp[] = [
  /\(?\s*autant\s+de\s+fois\s+que\s+vous\s+le\s+souhaitez\s*\)?/giu,
  /cela\s+met\s+fin\s+à\s+la\s+campagne\s*!?/giu,
  /vous\s+ne\s+pourrez\s+pas\s+revenir\s+sur\s+votre\s+décision\s*!?/giu,
  /pour\s+(?:déplacer\s+tout\s+le\s+groupe\s+(?:dans|vers)\s+le\s+lieu\s+\d+(?:\s*\(ou\s+\d+\)|\s+ou\s+\d+)?|retourner\s+au\s+début\s+de\s+cette\s+entrée\s+et\s+relancer\s+le\s+dé)/giu,
  /choisissez\s+cette\s+option/giu
]
// Mots de liaison d'un prérequis : tout autre mot laissé de côté rend le verdict « à vérifier »
const FILLER = new Set(('si vous avez avoir pas n ne requiert requis seulement uniquement soit et ou ni que qu la le les l d de du des un une ce cette ces ' +
  'meme au aux en a plus moins minimum jouez joue jouer jouant lors pendant statut statuts carte cartes secret secrets chapitre chapitres ' +
  'personnage personnages membre membres groupe par chaque tous toutes tout etes est sont dans il elle ils mais payez payer paye perdez perd ' +
  'gagnez gagner pour autant fois pouvez vous etre ainsi aussi chacun chacune lieu quil sil nest').split(' '))

// ----- éléments reconnus -----
type Item =
  | { kind: 'atom'; atom: Atom; from: number; to: number }
  | { kind: 'threshold'; stat: StatKey | null; n: number; from: number; to: number }
  | { kind: 'cost'; items: { stat: StatKey; n: number }[]; per: boolean; from: number; to: number }
  | { kind: 'character'; name: string; from: number; to: number }
  | { kind: 'everyone'; from: number; to: number }
  | { kind: 'table'; reason: string; from: number; to: number }
  | { kind: 'consumed'; from: number; to: number } // reconnu, sans effet sur le verdict (un gain, une consigne)

interface Clause { item: Item; neg: boolean; connector: 'and' | 'or' | null }

function statOf(raw: string): StatKey | 'army' | null {
  const token = /^@([A-Za-z]+)@$/.exec(raw.trim())
  if (token) return TOKEN_STAT[token[1].toLowerCase()] ?? null
  const abbr = /(Rich|Nour|Mag|Exp|Rep)/.exec(raw)
  return abbr ? ABBR_STAT[abbr[1].toLowerCase()] : null
}

function findItems(text: string, holdings: Holdings, labelOnly: boolean): Item[] {
  const items: Item[] = []
  const seenGroups = new Set<number>()
  for (const atom of findAtoms(text, knownStatusNames(holdings))) {
    if (atom.kind === 'chapter' && atom.role === 'card') items.push({ kind: 'consumed', from: atom.from, to: atom.to })
    else if (atom.kind === 'secret') {
      // Une liste « 7 ou 8 » : chaque numéro est une condition à part ; la liaison est lue entre les numéros (voir plus bas)
      const first = !seenGroups.has(atom.group)
      seenGroups.add(atom.group)
      items.push({ kind: 'atom', atom, from: first ? atom.from : atom.start, to: atom.end })
    } else items.push({ kind: 'atom', atom, from: atom.from, to: atom.to })
  }
  // chiffre + ressource ou caractéristique : seuil, coût ou gain selon le verbe qui précède
  let prev: { cls: string; end: number } | null = null
  const costs: Extract<Item, { kind: 'cost' }>[] = []
  for (const m of text.matchAll(STAT_ITEM)) {
    const idx = m.index!
    const stat = statOf(m[3])
    const ctx = fold(plainOf(text.slice(Math.max(0, idx - 60), idx))).trimEnd()
    let cls: string
    if (prev && BETWEEN_ITEMS.test(text.slice(prev.end, idx))) cls = prev.cls
    else if (/(?:payez|paye|payer|paient|payent|perdez|perd|perdent|depensez|depense|defaussez)(?:\s+chacun)?$/.test(ctx)) cls = 'cost'
    else if (/(?:gagnez|gagne|gagnent|gagner|recevez|obtenez)$/.test(ctx)) cls = 'gain'
    else if (/(?:moins de|inferieur a|maximum)$/.test(ctx)) cls = 'other'
    else if (m[2] || m[4] || /(?:au moins|requiert|avez|avoir|disposant de|dispose de|possedez|possedent|atteignez)$/.test(ctx)) cls = 'threshold'
    else cls = 'other'
    prev = { cls, end: idx + m[0].length }
    const from = idx
    const to = idx + m[0].length
    if (stat === 'army') { items.push({ kind: 'table', reason: "l'Armée n'est pas suivie par l'appli : à vérifier", from, to }); continue }
    if (!stat || cls === 'gain' || cls === 'other') { items.push({ kind: 'consumed', from, to }); continue }
    if (cls === 'threshold') {
      // « moins de » ci-dessus est écarté : ici seulement « au moins »
      items.push({ kind: 'threshold', stat, n: parseInt(m[1]), from, to })
      continue
    }
    // coût : le verbe qui précède et « chaque membre » font partie du coût ; « par membre du groupe » aussi
    const last = costs[costs.length - 1]
    const joined = last && BETWEEN_ITEMS.test(text.slice(last.to, idx))
    if (joined) {
      last.items.push({ stat, n: parseInt(m[1]) })
      last.to = to
    } else {
      const head = PER_HEAD.exec(plainOfIndexed(text, idx))
      const cost: Extract<Item, { kind: 'cost' }> = { kind: 'cost', items: [{ stat, n: parseInt(m[1]) }], per: !!head, from, to }
      costs.push(cost)
      items.push(cost)
    }
  }
  for (const c of costs) {
    const tail = PER_TAIL.exec(text.slice(c.to))
    if (tail) { c.per = true; c.to += tail[0].length }
    if (c.items.every(i => i.stat === 'terror')) c.items = [] // « perd N Terreur » : un gain, pas un coût à payer
  }
  if (!labelOnly) {
    for (const m of text.matchAll(EVERYONE)) items.push({ kind: 'everyone', from: m.index!, to: m.index! + m[0].length })
    for (const name of holdings.characterNames ?? []) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${name.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu')
      for (const m of text.matchAll(re)) items.push({ kind: 'character', name, from: m.index!, to: m.index! + m[0].length })
    }
    for (const t of TABLE) for (const m of text.matchAll(t.re)) items.push({ kind: 'table', reason: t.reason, from: m.index!, to: m.index! + m[0].length })
    for (const re of IGNORED) for (const m of text.matchAll(re)) items.push({ kind: 'consumed', from: m.index!, to: m.index! + m[0].length })
  }
  // Un morceau de texte n'est lu qu'une fois : le premier, ou le plus long à départ égal
  items.sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from))
  const kept: Item[] = []
  for (const it of items) {
    if (it.kind === 'cost' && !it.items.length) { kept.push({ kind: 'consumed', from: it.from, to: it.to }); continue }
    const clash = kept.find(k => it.from < k.to && it.to > k.from)
    if (!clash) kept.push(it)
  }
  return kept
}
// La fin du texte, balises retirées, jusqu'à l'index donné
function plainOfIndexed(text: string, idx: number): string {
  return text.slice(Math.max(0, idx - 80), idx).replace(/<\/?\w+>/g, ' ')
}

const NEGATION = /\b(?:pas|ni|sans|jamais|aucun)\b/
function polarity(segment: string): { neg: boolean; or: boolean; and: boolean } {
  // Seule la phrase en cours compte : la négation d'une phrase précédente ne s'y reporte pas
  const tail = fold(plainOf(segment)).split(/[.;:!?]/).pop() ?? ''
  return { neg: NEGATION.test(tail), or: /\b(?:ou|soit)\b/.test(tail), and: /\b(?:et|mais|ni)\b/.test(tail) || /,/.test(tail) }
}

// ----- contexte d'évaluation -----
interface Context {
  holdings: Holdings
  party: PartyMember[]
  members: PartyMember[] // les personnages dont on tient compte
  fallback: boolean // personne n'est sur ce lieu : le calcul porte sur tout le groupe
  certain: boolean // tous les personnages absents du lieu ont un lieu connu
  location: number | null
  sum: boolean // le texte demande d'additionner
}
const noteFor = (ctx: Context) => ctx.fallback ? ' (aucun personnage sur ce lieu : calcul sur tout le groupe)' : ''
const list = (names: string[]) => names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
const stat = (m: PartyMember, key: StatKey) => m.stats[key] ?? 0
const money = (items: { stat: StatKey; n: number }[]) => items.map(i => `${i.n} ${STAT_LABELS[i.stat]}`).join(' et ')

function makeContext(holdings: Holdings, location: number | null, text: string): Context | null {
  const party = holdings.party
  if (!party?.length) return null
  const here = location === null ? [] : party.filter(m => m.location === location)
  const fallback = here.length === 0
  const members = fallback ? party : here
  const unplaced = fallback ? [] : party.filter(m => m.location === null)
  return { holdings, party, members, fallback, certain: unplaced.length === 0, location, sum: SUM_WORDS.test(fold(plainOf(text))) }
}

type Result = JudgementLine
const ok = (text: string): Result => ({ state: 'ok', text })
const ko = (text: string): Result => ({ state: 'ko', text })
const unknown = (text: string): Result => ({ state: 'unknown', text })

function judgeThreshold(it: Extract<Item, { kind: 'threshold' }>, ctx: Context): Result {
  const key = it.stat!
  const label = STAT_LABELS[key]
  if (ctx.sum) {
    const total = ctx.members.reduce((s, m) => s + stat(m, key), 0)
    const detail = ctx.members.map(m => `${m.name} ${stat(m, key)}`).join(' + ')
    if (total >= it.n) return ok(`total du groupe : ${total} ${label} (${detail}) pour ${it.n} demandé${it.n > 1 ? 's' : ''}${noteFor(ctx)}`)
    return ctx.certain
      ? ko(`total du groupe : ${total} ${label} (${detail}), il en manque ${it.n - total}${noteFor(ctx)}`)
      : unknown(`total du groupe présent : ${total} ${label}, mais un personnage n'a pas de lieu connu : à vérifier`)
  }
  const able = ctx.members.filter(m => stat(m, key) >= it.n)
  if (able.length) return ok(`${list(able.map(m => `${m.name} a ${stat(m, key)}`))} en ${label} (il en faut ${it.n})${noteFor(ctx)}`)
  const best = ctx.members.reduce((b, m) => stat(m, key) > stat(b, key) ? m : b, ctx.members[0])
  const text = `meilleur du groupe présent : ${stat(best, key)} ${label} (${best.name}), il en manque ${it.n - stat(best, key)}${noteFor(ctx)}`
  return ctx.certain ? ko(text) : unknown(`${text} ; un personnage n'a pas de lieu connu : à vérifier`)
}

function judgeCost(it: Extract<Item, { kind: 'cost' }>, ctx: Context): Result {
  const what = money(it.items)
  const lacks = (m: PartyMember) => it.items.filter(i => stat(m, i.stat) < i.n)
  if (it.per) {
    const short = ctx.members.map(m => ({ m, lack: lacks(m) })).find(x => x.lack.length)
    if (short) return ko(`${short.m.name} a ${stat(short.m, short.lack[0].stat)} ${STAT_LABELS[short.lack[0].stat]}, il en faut ${short.lack[0].n} par personnage${noteFor(ctx)}`)
    const text = `chaque personnage peut payer ${what} (par personnage)${noteFor(ctx)}`
    return ctx.certain ? ok(text) : unknown(`${text} ; un personnage n'a pas de lieu connu : à vérifier`)
  }
  const able = ctx.members.filter(m => !lacks(m).length)
  if (able.length) return ok(`${list(able.map(m => m.name))} ${able.length > 1 ? 'peuvent' : 'peut'} payer ${what} (un seul personnage paie)${noteFor(ctx)}`)
  const together = it.items.every(i => ctx.members.reduce((s, m) => s + stat(m, i.stat), 0) >= i.n)
  if (together) return unknown(`aucun personnage ne peut payer ${what} à lui seul, mais le groupe en a assez : à vérifier si le coût peut se partager${noteFor(ctx)}`)
  const text = `personne ne peut payer ${what} (un seul personnage paie)${noteFor(ctx)}`
  return ctx.certain ? ko(text) : unknown(`${text} ; un personnage n'a pas de lieu connu : à vérifier`)
}

function judgeCharacter(name: string, ctx: Context): Result {
  const member = ctx.party.find(m => foldName(m.name) === foldName(name))
  if (!member) return ko(`${name} n'est pas dans la campagne`)
  if (ctx.fallback) return ok(`${name} est dans la campagne${noteFor(ctx)}`)
  if (member.location === ctx.location) return ok(`${name} est sur ce lieu`)
  if (member.location === null) return unknown(`${name} n'a pas de lieu connu : à vérifier`)
  return ko(`${name} n'est pas sur ce lieu (il est au lieu ${member.location})`)
}

function judgeEveryone(ctx: Context): Result {
  if (ctx.fallback) return ok(`tous les personnages de la campagne comptent${noteFor(ctx)}`)
  const away = ctx.party.filter(m => m.location !== ctx.location)
  const placed = away.filter(m => m.location !== null)
  if (placed.length) return ko(`${list(placed.map(m => m.name))} ${placed.length > 1 ? "ne sont pas" : "n'est pas"} sur ce lieu`)
  if (away.length) return unknown(`${list(away.map(m => m.name))} n'${away.length > 1 ? 'ont' : 'a'} pas de lieu connu : à vérifier`)
  return ok('tous les personnages sont sur ce lieu')
}

function judgeAtom(atom: Atom, holdings: Holdings): Evaluation {
  if (atom.kind === 'chapter' && !holdings.chapter) return { verdict: 'unknown', label: "les chapitres ne sont pas suivis dans ce jeu : à vérifier" }
  return evaluateAtom(atom, holdings)
}

const INVERTED = " (le texte demande l'inverse)"

function judgeClause(c: Clause, ctx: Context | null, holdings: Holdings): Result {
  const it = c.item
  if (it.kind === 'table') return unknown(it.reason)
  if (it.kind === 'atom') {
    const atom = it.atom
    // Une carte Secret écrite plus bas dans la même phrase n'est pas jugée deux fois : voir groupSecrets
    const e = judgeAtom(atom, holdings)
    if (e.verdict === 'unknown') return unknown(e.label)
    const has = e.verdict === 'held'
    const good = c.neg ? !has : has
    if (atom.kind === 'secret') {
      return good
        ? ok(c.neg ? `carte Secret ${atom.number} : non détenue, comme le texte le demande` : e.label)
        : ko(c.neg ? `${e.label}${INVERTED}` : `il vous manque la carte Secret ${atom.number}`)
    }
    return good ? ok(c.neg ? `${e.label}, comme le texte le demande` : e.label) : ko(c.neg ? `${e.label}${INVERTED}` : e.label)
  }
  if (!ctx) return unknown('personnages de la campagne non chargés : à vérifier')
  if (it.kind === 'threshold') {
    const r = judgeThreshold(it, ctx)
    return c.neg ? (r.state === 'unknown' ? r : r.state === 'ok' ? ko(`${r.text}${INVERTED}`) : ok(`${r.text}, comme le texte le demande`)) : r
  }
  if (it.kind === 'cost') return c.neg ? unknown('coût en négation : à vérifier') : judgeCost(it, ctx)
  if (it.kind === 'character') {
    const r = judgeCharacter(it.name, ctx)
    return c.neg ? (r.state === 'unknown' ? r : r.state === 'ok' ? ko(`${r.text}${INVERTED}`) : ok(`${r.text}, comme le texte le demande`)) : r
  }
  if (it.kind === 'everyone') return c.neg ? unknown('« pas tous les personnages » : à vérifier') : judgeEveryone(ctx)
  return unknown('à vérifier')
}

// Ce qui reste du texte une fois les éléments reconnus retirés : des mots de liaison, ou autre chose
function leftover(text: string, items: Item[]): string[] {
  let rest = ''
  let at = 0
  for (const it of items) { rest += ' ' + text.slice(at, it.from); at = Math.max(at, it.to) }
  rest += ' ' + text.slice(at)
  const words = fold(plainOf(rest).replace(/@[A-Za-z]+@/g, ' @ ')).match(/[\p{L}\p{N}@]+/gu) ?? []
  return words.filter(w => !FILLER.has(w))
}

// text : le prérequis (ou la condition) ; label : l'intitulé d'un choix, où l'on ne cherche que des coûts et des seuils.
export function judgeRequirement(parts: { req?: string | null; label?: string | null }, holdings: Holdings | null | undefined, location: number | null): Judgement | null {
  if (!holdings?.verdicts) return null
  const lines: JudgementLine[] = []
  const states: { state: JudgementState; or: boolean }[] = []
  let recognized = true
  let sawAtom = false
  let real = 0 // conditions qui ne se contentent pas de renvoyer à la table
  let residue: string[] = []
  let mixed = false
  for (const [which, raw] of [['label', parts.label], ['req', parts.req]] as const) {
    if (!raw) continue
    const text = raw.normalize('NFC')
    const items = findItems(text, holdings, which === 'label')
    const clauses: Clause[] = []
    let prevEnd = 0
    for (const it of items) {
      if (it.kind === 'consumed') continue
      const p = polarity(text.slice(prevEnd, it.from))
      let connector: Clause['connector'] = null
      if (clauses.length) {
        connector = p.or ? 'or' : 'and'
      }
      clauses.push({ item: it, neg: p.neg, connector })
      prevEnd = it.to
    }
    if (!clauses.length) continue
    sawAtom = true
    // Cartes Secret d'une même liste : « 82 ou 93 » ou « 7 et 11 » portent leur propre liaison
    for (let i = 1; i < clauses.length; i++) {
      const a = clauses[i - 1].item
      const b = clauses[i].item
      if (a.kind === 'atom' && b.kind === 'atom' && a.atom.kind === 'secret' && b.atom.kind === 'secret' && a.atom.group === b.atom.group) {
        clauses[i].connector = b.atom.any ? 'or' : 'and'
        clauses[i].neg = clauses[i - 1].neg
      }
    }
    if (clauses.some(c => c.connector === 'or') && clauses.some(c => c.connector === 'and')) mixed = true
    const ctx = makeContext(holdings, location, text)
    if (which === 'req') residue = leftover(text, items)
    for (const c of clauses) {
      const r = judgeClause(c, ctx, holdings)
      lines.push(r)
      states.push({ state: r.state, or: c.connector === 'or' })
      if (c.item.kind !== 'table') real++
      if (c.item.kind === 'table' || r.state === 'unknown') recognized = false
    }
  }
  if (!sawAtom) return null
  if (residue.length) recognized = false
  // Les conditions s'enchaînent par « et » ; « ou » les rend alternatives. Un mélange des deux n'est pas tranché.
  const anyOr = states.some(s => s.or)
  let state: JudgementState
  if (mixed) state = 'unknown'
  else if (anyOr) state = states.some(s => s.state === 'ok') ? 'ok' : states.every(s => s.state === 'ko') ? 'ko' : 'unknown'
  else state = states.every(s => s.state === 'ok') ? 'ok' : states.some(s => s.state === 'ko') ? 'ko' : 'unknown'
  if (mixed) lines.push(unknown('« et » et « ou » mélangés : à vérifier'))
  // Un prérequis qui ne dit que « regardez la table » n'a pas à détailler le reste de sa phrase
  const hasReal = real > 0
  if (residue.length && hasReal) {
    lines.push(unknown(`partie du texte non reconnue (« ${residue.slice(0, 4).join(' ')}${residue.length > 4 ? '…' : ''} ») : à vérifier`))
    state = 'unknown'
  }
  return { state, lines, recognized: recognized && !mixed }
}

export const VERDICT_WORDS: Record<JudgementState, { sign: string; word: string }> = {
  ok: { sign: '✓', word: 'Possible' },
  ko: { sign: '○', word: 'Impossible pour l’instant' },
  unknown: { sign: '?', word: 'À vérifier' }
}
