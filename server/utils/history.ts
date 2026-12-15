import prisma from '~/server/utils/prisma'
import { HISTORY_STATS, type HistoryChange } from '~/utils/history'

// Photo des compteurs suivis de tous les personnages d'une campagne
export type Snapshot = Map<number, { name: string; values: Record<string, number | null> }>
export async function snapshotCampaign(campaignId: number): Promise<Snapshot> {
  const rows = await prisma.character.findMany({ where: { campaignId } })
  const out: Snapshot = new Map()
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
  [/^chapters\/end$/, 'Fin de chapitre']
]
export function historyLabel(rest: string): string {
  const path = rest.split('?')[0].replace(/\/$/, '')
  return ROUTES.find(([re]) => re.test(path))?.[1] ?? 'Modification'
}
