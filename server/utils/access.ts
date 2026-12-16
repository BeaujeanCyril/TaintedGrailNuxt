import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// Accès au site. Deux façons d'obtenir le cookie `tg_access` :
//  1. le compte Cyrion Games (Keycloak) : le navigateur présente son jeton, le serveur le vérifie
//     (voir server/utils/keycloak.ts) puis pose une session signée de 12 h ;
//  2. l'accès de secours par mot de passe partagé (SITE_PASSWORD), temporaire.
// Sans aucun des deux configurés (SITE_PASSWORD absent), le site est ouvert : c'est le développement.
export const ACCESS_COOKIE = 'tg_access'
export const SESSION_TTL_S = 12 * 60 * 60

export function sitePassword(): string {
  return process.env.SITE_PASSWORD || ''
}

// Clé de signature des sessions Keycloak : SESSION_SECRET en production, sinon une clé tirée
// au hasard à chaque démarrage (développement : les sessions ne survivent pas au redémarrage).
let fallbackSecret: string | null = null
function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET
  return (fallbackSecret ??= randomBytes(32).toString('hex'))
}

// Le cookie du mot de passe ne contient pas le mot de passe mais une empreinte : la changer invalide tous les accès
export function accessToken(password: string): string {
  return createHmac('sha256', password).update('tainted-grail-access').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// L'accès est exigé dès qu'un mot de passe OU une clé de session est configuré (production) ;
// sans aucun des deux, le site est ouvert (développement local).
export function accessRequired(): boolean {
  return !!sitePassword() || !!process.env.SESSION_SECRET
}

export interface SessionInfo { sub: string; name: string; exp: number }

const sign = (body: string) => createHmac('sha256', sessionSecret()).update(`tg-session:${body}`).digest('hex')

// Cookie de session : « s1.<corps base64url>.<signature> ». Aucun jeton Keycloak dedans.
export function makeSessionCookie(info: { sub: string; name: string }, nowS = Math.floor(Date.now() / 1000)): string {
  const body = Buffer.from(JSON.stringify({ sub: info.sub, name: info.name, exp: nowS + SESSION_TTL_S })).toString('base64url')
  return `s1.${body}.${sign(body)}`
}

export function readSessionCookie(value: string, nowS = Math.floor(Date.now() / 1000)): SessionInfo | null {
  const parts = value.split('.')
  if (parts.length !== 3 || parts[0] !== 's1') return null
  if (!safeEqual(parts[2], sign(parts[1]))) return null
  try {
    const info = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (typeof info?.sub !== 'string' || typeof info?.exp !== 'number' || info.exp <= nowS) return null
    return { sub: info.sub, name: typeof info.name === 'string' ? info.name : '', exp: info.exp }
  } catch {
    return null
  }
}

function cookieValue(cookieHeader: string | null | undefined): string {
  const match = (cookieHeader || '').match(new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=([^;\\s]+)`))
  return match ? match[1] : ''
}

// Session Keycloak valide portée par l'en-tête Cookie, sinon null
export function sessionFromCookie(cookieHeader: string | null | undefined): SessionInfo | null {
  const value = cookieValue(cookieHeader)
  return value ? readSessionCookie(value) : null
}

// Vrai si l'en-tête Cookie porte un accès valide (session Keycloak ou ancien cookie de mot de passe),
// ou si le site est ouvert
export function hasAccess(cookieHeader: string | null | undefined): boolean {
  const value = cookieValue(cookieHeader)
  if (value && readSessionCookie(value)) return true
  const password = sitePassword()
  if (!accessRequired()) return true
  if (!password) return false
  return !!value && /^[0-9a-f]+$/.test(value) && safeEqual(value, accessToken(password))
}
