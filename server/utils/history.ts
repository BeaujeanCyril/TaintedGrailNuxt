import prisma from '~/server/utils/prisma'
import { CAMPAIGN_CHANGE_ID, HISTORY_STATS, type HistoryChange } from '~/utils/history'
import { getGame, parseChapterSlices } from '~/utils/games'

// Photo des compteurs suivis de tous les personnages d'une campagne, et de la partie de chapitre en cours
export type Snapshot = Map<number, { name: string; values: Record<string, number | null> }> & {
  // slices : nombre de parties terminées (parts allumées) du chapitre en cours
  chapter?: { label: string | null; part: number | null; slices: number | null }
}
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
      slices: index < 0 ? null : parseChapterSlices(campaign.chapterSlices, chapters)[index]
    }
  }
  for (const r of rows) {
    const values: Record<string, number | null> = {}
    for (const k of HISTORY_STATS) values[k] = (r as unknown as Record<string, number | null>)[k] ?? null
    out.set(r.id, { name: r.characterType, values })
  }
  return out
}

// Ce qui diffère entre deux photos, personnage par personnage (les personnages ajoutés ou retirés sont ignorés)
export function diffSnapshots(before: Snapshot, after: Snapshot): HistoryChange[] {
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
    // La part allumée d'abord : « parties terminées 1 → 2 », puis « partie en cours 2 → 4 »
    if (a.slices !== b.slices && a.slices !== null && b.slices !== null) {
      changes.push({ id: CAMPAIGN_CHANGE_ID, name: `Chapitre ${a.label}`, stat: 'chapterSlices', from: b.slices, to: a.slices, chapter: a.label })
    }
    if (a.part !== b.part) {
      changes.push({ id: CAMPAIGN_CHANGE_ID, name: `Chapitre ${a.label}`, stat: 'chapterPart', from: b.part, to: a.part, chapter: a.label })
    }
  }
  return changes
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
