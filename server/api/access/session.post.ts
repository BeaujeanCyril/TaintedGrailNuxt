import { ACCESS_COOKIE, SESSION_TTL_S, makeSessionCookie } from '~/server/utils/access'
import { verifyKeycloakToken } from '~/server/utils/keycloak'

// Échange un jeton Keycloak (Authorization: Bearer …) contre le cookie de session signé de 12 h.
// Rappelé régulièrement par le navigateur tant que l'appli est ouverte.
export default defineEventHandler(async (event) => {
  const header = getHeader(event, 'authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) throw createError({ statusCode: 401, statusMessage: 'Jeton manquant' })
  const who = await verifyKeycloakToken(token)
  setCookie(event, ACCESS_COOKIE, makeSessionCookie(who), {
    httpOnly: true,
    sameSite: 'lax',
    secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https',
    path: '/',
    maxAge: SESSION_TTL_S
  })
  return { success: true, name: who.name }
})
