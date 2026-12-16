import prisma from '~/server/utils/prisma'

// Enregistre une mesure d'écran : { label, ...mesures }. Seuls les champs attendus sont gardés (rien d'autre n'est stocké),
// aucune donnée de campagne, aucune adresse IP.
const NUMBERS = ['innerW', 'innerH', 'outerW', 'outerH', 'screenW', 'screenH', 'availW', 'availH', 'dpr', 'vvW', 'vvH', 'vvScale', 'touch'] as const
const BREAKPOINTS = ['sm', 'md', 'lg', 'xl', '2xl']

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const label = typeof body?.label === 'string' ? body.label.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) : ''
  if (!label) throw createError({ statusCode: 400, statusMessage: 'Donne un nom à la mesure' })

  const data: Record<string, unknown> = {}
  for (const key of NUMBERS) {
    const value = Number(body?.[key])
    if (!Number.isFinite(value) || value < 0 || value > 100000) throw createError({ statusCode: 400, statusMessage: `Mesure invalide : ${key}` })
    data[key] = value
  }
  data.orientation = body?.orientation === 'portrait' ? 'portrait' : 'paysage'
  data.fullscreen = body?.fullscreen === true
  data.standalone = body?.standalone === true
  data.breakpoints = Array.isArray(body?.breakpoints) ? body.breakpoints.filter((b: unknown) => typeof b === 'string' && BREAKPOINTS.includes(b)) : []
  data.ua = typeof body?.ua === 'string' ? body.ua.replace(/[\u0000-\u001f]/g, ' ').slice(0, 300) : ''

  return prisma.deviceDiagnostic.create({ data: { label, data: data as any } })
})
