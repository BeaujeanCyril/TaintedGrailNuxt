import { createHmac, timingSafeEqual } from 'node:crypto'

// Accès au site par mot de passe partagé (SITE_PASSWORD dans .env, jamais dans le dépôt).
// Sans mot de passe configuré, le site est ouvert : c'est le cas en développement.
export const ACCESS_COOKIE = 'tg_access'

export function sitePassword(): string {
  return process.env.SITE_PASSWORD || ''
}

// Le cookie ne contient pas le mot de passe mais une empreinte : la changer invalide tous les accès
export function accessToken(password: string): string {
  return createHmac('sha256', password).update('tainted-grail-access').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// Vrai si l'en-tête Cookie de la requête porte un accès valide (ou si le site est ouvert)
export function hasAccess(cookieHeader: string | null | undefined): boolean {
  const password = sitePassword()
  if (!password) return true
  const match = (cookieHeader || '').match(new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=([0-9a-f]+)`))
  return !!match && safeEqual(match[1], accessToken(password))
}
