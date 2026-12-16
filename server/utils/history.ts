import prisma from '~/server/utils/prisma'
import { CAMPAIGN_CHANGE_ID, HISTORY_STATS, type HistoryChange } from '~/utils/history'
import { getGame, parseChapterPlayed } from '~/utils/games'

// Photo des compteurs suivis de tous les personnages d'une campagne, et de la partie de chapitre en cours
export type Snapshot = Map<number, { name: string; values: Record<string, number | null> }> & {
  // played : numéros des parties jouées (parts allumées) du chapitre en cours
  chapter?: { label: string | null; part: number | null; played: number[] | null }
  // Statuts : les cases cochées de chacun. Secrets : qui détient chaque carte (null = le groupe).
  statuses?: Map<number, { name: string; count: number; boxes: number[] }>
  secrets?: Map<number, { ownerId: number | null; owner: string | null; at: string }>
}
export const parseBoxes = (s: string | null | undefined) => (s ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0)
export async function snapshotCampaign(campaignId: number): Promise<Snapshot> {
  const rows = await prisma.character.findMany({ where: { campaignId } })
  const out: Snapshot = new Map()
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { game: true, currentChapter: true, chapterPart: true, chapterSlices: true } })
  if (campaign) {
    const chapters = getGame(campaign.game).chapters
    const index = chapters.findIndex(c => c.label === campaign.currentChapter)
    out.chapter = {
      label: campaign.currentChapter,
      part: campaign.chapterPart,
      played: index < 0 ? null : parseChapterPlayed(campaign.chapterSlices, chapters)[index]
    }
  }
  const [statuses, secrets] = await Promise.all([
    prisma.campaignStatus.findMany({ where: { campaignId }, include: { status: true } }),
    prisma.campaignSecret.findMany({ where: { campaignId }, include: { character: true } })
  ])
  out.statuses = new Map(statuses.map(s => [s.statusId, { name: s.status.name, count: s.status.checkboxCount, boxes: parseBoxes(s.checkedBoxes) }]))
  out.secrets = new Map(secrets.map(s => [s.number, { ownerId: s.characterId, owner: s.character?.characterType ?? null, at: s.createdAt.toISOString() }]))
  for (const r of rows) {
    const values: Record<string, number | null> = {}
    for (const k of HISTORY_STATS) values[k] = (r as unknown as Record<string, number | null>)[k] ?? null
    out.set(r.id, { name: r.characterType, values })
  }
  return out
}

// Ce qui diffère entre deux photos, personnage par personnage (les personnages ajoutés ou retirés sont ignorés)
// holdings : faux pour ne pas relever statuts et secrets (restauration d'une sauvegarde : tout change d'un coup)
export function diffSnapshots(before: Snapshot, after: Snapshot, holdings = true): HistoryChange[] {
  const changes: HistoryChange[] = []
  for (const [id, b] of before) {
    const a = after.get(id)
    if (!a) continue
    for (const stat of HISTORY_STATS) {
      if (b.values[stat] !== a.values[stat]) changes.push({ id, name: a.name, stat, from: b.values[stat], to: a.values[stat] })
    }
  }
  // Passage d'une partie à une autre du même chapitre. Un changement de chapitre n'entre pas ici :
  // il a sa sauvegarde, et l'annuler demanderait de la restaurer.
  const b = before.chapter
  const a = after.chapter
  if (b && a && a.label && a.label === b.label) {
    // La part allumée d'abord (« partie 2 jouée »), puis « partie en cours 2 → 4 ». Une ligne par partie.
    if (a.played && b.played) {
      const base = { id: CAMPAIGN_CHANGE_ID, name: `Chapitre ${a.label}`, stat: 'chapterSlices' as const, chapter: a.label }
      for (const part of a.played.filter(n => !b.played!.includes(n))) changes.push({ ...base, from: 0, to: 1, part })
      for (const part of b.played.filter(n => !a.played!.includes(n))) changes.push({ ...base, from: 1, to: 0, part })
    }
    if (a.part !== b.part) {
      changes.push({ id: CAMPAIGN_CHANGE_ID, name: `Chapitre ${a.label}`, stat: 'chapterPart', from: b.part, to: a.part, chapter: a.label })
    }
  }
  if (holdings && before.statuses && after.statuses) {
    for (const id of new Set([...before.statuses.keys(), ...after.statuses.keys()])) {
      const b2 = before.statuses.get(id)
      const a2 = after.statuses.get(id)
      const info = a2 ?? b2!
      const was = b2?.boxes ?? []
      const now = a2?.boxes ?? []
      const base = { id: CAMPAIGN_CHANGE_ID, name: `Statut « ${info.name} »`, stat: 'status' as const, statusId: id, boxes: info.count }
      for (const box of now.filter(n => !was.includes(n))) changes.push({ ...base, from: 0, to: 1, box })
      for (const box of was.filter(n => !now.includes(n))) changes.push({ ...base, from: 1, to: 0, box })
    }
  }
  if (holdings && before.secrets && after.secrets) {
    for (const number of new Set([...before.secrets.keys(), ...after.secrets.keys()])) {
      const b2 = before.secrets.get(number)
      const a2 = after.secrets.get(number)
      const base = { id: CAMPAIGN_CHANGE_ID, name: `Carte Secret ${number}`, stat: 'secret' as const, secret: number }
      if (!b2 && a2) changes.push({ ...base, from: 0, to: 1, toOwnerId: a2.ownerId, toOwner: a2.owner })
      else if (b2 && !a2) changes.push({ ...base, from: 1, to: 0, fromOwnerId: b2.ownerId, fromOwner: b2.owner, at: b2.at })
      else if (b2 && a2 && b2.ownerId !== a2.ownerId) changes.push({ ...base, from: 1, to: 1, fromOwnerId: b2.ownerId, fromOwner: b2.owner, toOwnerId: a2.ownerId, toOwner: a2.owner })
    }
  }
  return changes
}

// Intitulé d'une action qui n'a touché que des statuts ou des secrets : il dit lequel (« Statut « Pictes » : case 2 cochée »)
export function holdingsLabel(changes: HistoryChange[]): string | null {
  if (!changes.length || changes.some(c => c.stat !== 'status' && c.stat !== 'secret')) return null
  if (changes.length === 1) {
    const c = changes[0]
    if (c.stat === 'status') return `${c.name} : ${c.boxes === 1 ? (c.to === 1 ? 'coché' : 'décoché') : `case ${c.box} ${c.to === 1 ? 'cochée' : 'décochée'}`}`
    return `${c.name} ${c.from === 0 ? 'gagnée' : c.to === 0 ? 'perdue' : 'changée de main'}`
  }
  return changes.every(c => c.stat === 'status') ? 'Statuts modifiés' : changes.every(c => c.stat === 'secret') ? 'Cartes Secret modifiées' : 'Statuts et cartes Secret modifiés'
}

// Nom de l'action d'après la route appelée
const ROUTES: [RegExp, string][] = [
  [/^history\/\d+\/undo$/, 'Annulation'],
  [/^day\/dusk$/, 'Crépuscule'],
  [/^day\/dawn$/, 'Aube'],
  [/^reward$/, 'Gains et pertes'],
  [/^group-action$/, 'Action de groupe'],
  [/^give$/, 'Don'],
  [/^characters\/\d+\/travel$/, 'Voyage'],
  [/^characters\/\d+\/action$/, 'Action'],
  [/^characters\/\d+$/, 'Fiche modifiée'],
  [/^saves\/\d+\/restore$/, 'Sauvegarde restaurée'],
  [/^chapters$/, 'Suivi des chapitres corrigé'],
  [/^chapters\/end$/, 'Fin de chapitre'],
  [/^chapters\/part$/, 'Fin de partie de chapitre']
]
export function historyLabel(rest: string): string {
  const path = rest.split('?')[0].replace(/\/$/, '')
  return ROUTES.find(([re]) => re.test(path))?.[1] ?? 'Modification'
}
