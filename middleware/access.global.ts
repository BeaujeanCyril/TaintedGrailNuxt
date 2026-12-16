// Renvoie vers /login tant que l'accès n'a pas été obtenu sur cet appareil (compte Cyrion Games
// ou, en secours, mot de passe). La vraie protection est côté serveur (server/middleware/access.ts) :
// ceci n'est que l'aiguillage.
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server || to.path === '/login') return
  const granted = useState<boolean | null>('tg-access', () => null)
  const userName = useState<string | null>('tg-user', () => null)
  if (granted.value !== true) {
    try {
      const state = await $fetch<{ required: boolean; granted: boolean; name: string | null }>('/api/access')
      granted.value = !state.required || state.granted
      userName.value = state.name
    } catch {
      return // serveur injoignable : la page affichera sa propre erreur
    }
  }
  if (!granted.value) {
    return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { next: to.fullPath } })
  }
})
