import { cleanLocationSymbols } from '~/utils/locationSymbols'
import { isGameId } from '~/utils/games'

// Lit le jeu d'une requête d'administration des cartes Lieu
export function requireGame(value: unknown) {
  if (!isGameId(value)) {
    throw createError({ statusCode: 400, statusMessage: 'Jeu inconnu' })
  }
  return value
}

// Champs modifiables d'une carte Lieu : nom, symboles, textes. Un texte vide est effacé.
export function gameLocationData(body: any) {
  const data: { name?: string; symbols?: string[]; dream?: string | null; nightmare?: string | null; menhirCost?: string | null; spot?: number | null; spotEdited?: boolean; isRule?: boolean; apart?: boolean } = {}
  if (body && 'name' in body) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) throw createError({ statusCode: 400, statusMessage: 'Le nom du lieu est requis' })
    data.name = name
  }
  if (body && 'symbols' in body) data.symbols = cleanLocationSymbols(body.symbols)
  if (body && 'isRule' in body) data.isRule = body.isRule === true
  if (body && 'apart' in body) data.apart = body.apart === true
  // Emplacement partagé : le numéro d'une carte du même emplacement, ou null si la carte est seule
  if (body && 'spot' in body) {
    if (body.spot !== null && (!Number.isInteger(body.spot) || body.spot < 1)) {
      throw createError({ statusCode: 400, statusMessage: "Numéro d'emplacement invalide" })
    }
    data.spot = body.spot
    data.spotEdited = true
  }
  for (const key of ['dream', 'nightmare', 'menhirCost'] as const) {
    if (!body || !(key in body)) continue
    const v = body[key]
    if (v !== null && typeof v !== 'string') {
      throw createError({ statusCode: 400, statusMessage: 'Texte invalide' })
    }
    data[key] = v && v.trim() ? v.trim() : null
  }
  return data
}
