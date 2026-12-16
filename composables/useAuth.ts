import Keycloak from 'keycloak-js'

// Connexion par le compte Cyrion Games (Keycloak). Le navigateur obtient un jeton, le serveur le
// vérifie et pose un cookie de session de 12 h (POST /api/access/session). Le jeton lui-même n'est
// pas conservé : seule la session Keycloak l'est, côté Keycloak.
const keycloakConfig = { url: 'https://auth.cyriongames.fr', realm: 'cyriongames', clientId: 'taintedgrail' }

export type ExchangeResult = { ok: true; name: string } | { ok: false; reason: 'norole' | 'invalid' | 'network' }

let kc: Keycloak | null = null
let initMode: 'silent' | 'none' | null = null

export const useAuth = () => {
  const granted = useState<boolean | null>('tg-access', () => null)
  const userName = useState<string | null>('tg-user', () => null)

  // 'silent' : reprend sans bouger la page une session Keycloak déjà ouverte (iframe) ;
  // 'none' : prépare seulement le bouton « Se connecter », sans rien contacter.
  async function ensure(mode: 'silent' | 'none'): Promise<boolean> {
    if (!import.meta.client) return false
    if (!kc) kc = new Keycloak(keycloakConfig)
    if (!initMode) {
      initMode = mode
      try {
        await kc.init({
          ...(mode === 'silent' ? { onLoad: 'check-sso' as const, silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html` } : {}),
          checkLoginIframe: false,
          pkceMethod: 'S256'
        })
      } catch {
        return false
      }
    }
    return kc.authenticated === true
  }

  // Présente le jeton au serveur pour obtenir (ou prolonger) le cookie de session
  async function exchange(): Promise<ExchangeResult> {
    if (!kc?.authenticated) return { ok: false, reason: 'invalid' }
    try {
      await kc.updateToken(30)
    } catch {
      return { ok: false, reason: 'invalid' }
    }
    try {
      const res = await $fetch<{ name: string }>('/api/access/session', { method: 'POST', headers: { Authorization: `Bearer ${kc.token}` } })
      granted.value = true
      userName.value = res.name
      return { ok: true, name: res.name }
    } catch (e: any) {
      const status = e?.statusCode ?? e?.response?.status
      if (status === 403) return { ok: false, reason: 'norole' }
      if (status === 401) return { ok: false, reason: 'invalid' }
      return { ok: false, reason: 'network' }
    }
  }

  // Ouvre la page de connexion Cyrion Games ; au retour on revient sur /login, qui termine l'échange
  async function login(next: string) {
    await ensure('none')
    const back = `${location.origin}/login${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`
    await kc!.login({ redirectUri: back })
  }

  async function logout() {
    try { await $fetch('/api/access/session', { method: 'DELETE' }) } catch { /* sans effet : on part quand même */ }
    granted.value = false
    userName.value = null
    const authenticated = await ensure('silent')
    if (authenticated && kc) {
      await kc.logout({ redirectUri: `${location.origin}/login` })
      return
    }
    await navigateTo('/login')
  }

  return { granted, userName, ensure, exchange, login, logout }
}
