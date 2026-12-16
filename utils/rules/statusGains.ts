// Gains de statut écrits dans le texte d'un verset : « Gagnez la 3e partie du statut « Pictes » ».
// L'appli propose un bouton « Cocher » sous le texte, qui reste affiché tel quel ; elle ne coche jamais seule.
// Ne propose que les gains sans condition dans la phrase : texte narratif, « Continuer », choix du joueur.
// Les gains qui dépendent d'un combat, d'un paiement, d'un test ou d'un « si » restent au joueur.
// Tainted Grail seulement (le Journal d'exploration de Kings of Ruin n'a pas ces tournures).
import { findAtoms, findStatus, knownStatusNames, type Holdings, type StatusAtom } from '../requirements'

export interface StatusGain {
  statusId: number
  name: string // nom du statut dans l'appli
  boxes: number[] // cases à cocher (1 à checkboxCount)
  total: number // nombre de cases du statut
}

const GAIN_VERB = /\b(?:gagn(?:ez|er|e|ons)|cochez|obtenez)\b/i
const GAIN_JUST_BEFORE = /(?:\bgagn(?:ez|er|e|ons)|\bobtenez|\bet)\s+(?:le\s+)?$/i
const IDEM = /si vous ne l[’']avez pas (?:déjà|encore)|si vous n[’']avez pas (?:déjà|encore)/gi
const CONDITION = /\bsi\b|\bquel que soit\b|\blorsque\b/i
const SENTENCE_END = /[.!?](?=\s)|\n|<br\s*\/?>/g
const plain = (s: string) => s.replace(/<\/?\w+>/g, '').replace(/\s+/g, ' ')

// L'intitulé d'une suite sans choix : « Continuer. », « Pas le choix. »
export function isContinueText(text: string | null | undefined): boolean {
  const t = plain(text ?? '').trim().toLowerCase()
  return /^(?:continuer|continuez)\.?$/.test(t) || t.startsWith('pas le choix')
}

// Phrase qui contient la position pos : de la fin de la précédente au début de la suivante
function sentenceAround(text: string, from: number, to: number): { start: number; end: number } {
  let start = 0
  let end = text.length
  for (const m of text.matchAll(SENTENCE_END)) {
    const stop = m.index! + m[0].length
    if (stop <= from) start = stop
    else if (m.index! >= to) { end = m.index!; break }
  }
  return { start, end }
}

export function findStatusGains(text: string | null | undefined, holdings: Holdings | null, context = ''): StatusGain[] {
  if (!text || !holdings || !holdings.verdicts) return []
  const atoms = findAtoms(text, knownStatusNames(holdings), context).filter((a): a is StatusAtom => a.kind === 'status')
  if (!atoms.length) return []
  // Une liste « A ou B » ne dit pas lequel : ni l'un ni l'autre n'est proposé
  const skip = new Set<number>()
  atoms.forEach((a, i) => {
    if (i && /^[\s–,:;-]*ou[\s–,:;-]*$/i.test(plain(text.slice(atoms[i - 1].to, a.from)))) { skip.add(i - 1); skip.add(i) }
  })
  const out: StatusGain[] = []
  atoms.forEach((a, i) => {
    if (skip.has(i) || a.anyPart || a.count !== null || a.all) return
    const status = findStatus(a.name, holdings)
    if (!status || status.id === undefined) return
    const { start, end } = sentenceAround(text, a.from, a.to)
    const sentence = text.slice(start, end)
    if (CONDITION.test(plain(sentence).normalize('NFC').replace(IDEM, ''))) return
    const before = text.slice(start, a.from)
    if (!GAIN_VERB.test(before)) return
    let boxes: number[]
    if (a.parts.length) boxes = a.parts
    else if (status.checkboxCount === 1 && GAIN_JUST_BEFORE.test(before)) boxes = [1]
    else return
    if (boxes.some(b => b < 1 || b > status.checkboxCount)) return
    if (out.some(g => g.statusId === status.id && g.boxes.join() === boxes.join())) return
    out.push({ statusId: status.id, name: status.name, boxes, total: status.checkboxCount })
  })
  return out
}

export const ordinalPart = (n: number) => (n === 1 ? '1re' : `${n}e`)
export function gainLabel(g: StatusGain): string {
  const parts = g.total === 1 ? '' : `, ${g.boxes.map(ordinalPart).join(' et ')} partie`
  return `${g.name}${parts}`
}
