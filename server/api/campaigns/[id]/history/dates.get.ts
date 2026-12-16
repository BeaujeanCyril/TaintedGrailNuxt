import prisma from '~/server/utils/prisma'
import type { HistoryChange } from '~/utils/history'

// Date où chaque case de statut encore cochée l'a été, d'après l'historique : { [statusId]: { [case]: date ISO } }.
// Une case cochée avant que l'historique ne suive les statuts n'y figure pas.
// Les annulations sont elles-mêmes des actions de l'historique : relire tout dans l'ordre suffit.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  const rows = await prisma.campaignEvent.findMany({ where: { campaignId }, orderBy: { id: 'asc' }, select: { createdAt: true, changes: true } })
  const dates: Record<number, Record<number, string>> = {}
  for (const row of rows) {
    const changes = Array.isArray(row.changes) ? (row.changes as unknown as HistoryChange[]) : []
    for (const c of changes) {
      if (c.stat !== 'status' || !c.statusId || !c.box) continue
      if (c.to === 1) (dates[c.statusId] ??= {})[c.box] = row.createdAt.toISOString()
      else if (dates[c.statusId]) delete dates[c.statusId][c.box]
    }
  }
  return dates
})
