// Lit un cadran dans un corps de requête. complete : tous les champs obligatoires sont exigés (création).
export function dialData(body: any, complete: boolean) {
  const data: { kind?: string; label?: string; value?: number; locationNumber?: number | null } = {}
  if (body?.kind !== undefined || complete) {
    if (body?.kind !== 'time' && body?.kind !== 'quest') throw createError({ statusCode: 400, statusMessage: 'Type de cadran invalide' })
    data.kind = body.kind
  }
  if (body?.label !== undefined || complete) {
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 80) : ''
    if (!label) throw createError({ statusCode: 400, statusMessage: 'Donnez un nom au cadran' })
    data.label = label
  }
  if (body?.value !== undefined || complete) {
    if (!Number.isInteger(body?.value) || body.value < 0 || body.value > 20) throw createError({ statusCode: 400, statusMessage: 'Valeur du cadran : de 0 à 20' })
    data.value = body.value
  }
  if (body?.locationNumber !== undefined) {
    const n = body.locationNumber
    if (n !== null && (!Number.isInteger(n) || n < 1)) throw createError({ statusCode: 400, statusMessage: 'Numéro de lieu invalide' })
    data.locationNumber = n
  }
  return data
}
