import { resolveLocation } from '~/utils/games'

// Précurseurs et gardiens posés sur le plateau : il peut y en avoir plusieurs de chaque sorte
export const MARKER_KINDS = ['precursor', 'guardian'] as const
export type MarkerKind = typeof MARKER_KINDS[number]

// Lit nom et lieu d'un corps de requête ; un lieu retiré mène à son remplaçant, comme pour les personnages
export function markerData(body: any, replacements: { fromNumber: number; toNumber: number }[]) {
  const data: { name?: string | null; locationNumber?: number | null } = {}
  if (body && 'name' in body) {
    data.name = (typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '') || null
  }
  if (body && 'locationNumber' in body) {
    const v = body.locationNumber
    if (v === null || v === '') data.locationNumber = null
    else if (Number.isInteger(v) && v >= 1) data.locationNumber = resolveLocation(v, replacements)
    else throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
  }
  return data
}
