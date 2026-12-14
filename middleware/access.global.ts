// Renvoie vers /login tant que le mot de passe du site n'a pas été saisi sur cet appareil.
// La vraie protection est côté serveur (server/middleware/access.ts) : ceci n'est que l'aiguillage.
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server || to.path === '/login') return
  const granted = useState<boolean | null>('tg-access', () => null)
  if (granted.value !== true) {
    try {
      const state = await $fetch<{ required: boolean; granted: boolean }>('/api/access')
      granted.value = !state.required || state.granted
    } catch {
      return // serveur injoignable : la page affichera sa propre erreur
    }
  }
  if (!granted.value) {
    return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { next: to.fullPath } })
  }
})
