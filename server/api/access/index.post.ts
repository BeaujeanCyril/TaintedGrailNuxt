import { ACCESS_COOKIE, accessToken, safeEqual, sitePassword } from '~/server/utils/access'

// Essais par adresse : 8 par tranche de 5 minutes, pour décourager la recherche du mot de passe
const WINDOW_MS = 5 * 60_000
const MAX_TRIES = 8
const tries = new Map<string, { count: number; start: number }>()

export default defineEventHandler(async (event) => {
  const password = sitePassword()
  if (!password) throw createError({ statusCode: 404, statusMessage: 'Accès par mot de passe désactivé' })

  const ip = getRequestIP(event, { xForwardedFor: true }) || 'inconnu'
  const now = Date.now()
  let entry = tries.get(ip)
  if (!entry || now - entry.start > WINDOW_MS) {
    entry = { count: 0, start: now }
    tries.set(ip, entry)
  }
  if (entry.count >= MAX_TRIES) {
    throw createError({ statusCode: 429, statusMessage: 'Trop de tentatives, attendez quelques minutes' })
  }
  entry.count++

  const body = await readBody(event)
  const given = typeof body?.password === 'string' ? body.password : ''
  if (!safeEqual(given, password)) {
    throw createError({ statusCode: 401, statusMessage: 'Mot de passe incorrect' })
  }

  tries.delete(ip)
  setCookie(event, ACCESS_COOKIE, accessToken(password), {
    httpOnly: true,
    sameSite: 'lax',
    secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https',
    path: '/',
    maxAge: 60 * 60 * 24 * 365
  })
  return { success: true }
})
