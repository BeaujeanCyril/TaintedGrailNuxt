// Renvoie vers /login tant que personne n'est connecte sur cet appareil. La vraie protection est
// cote serveur (garde cyrion-core sur /api, /content et /_ws) : ceci n'est que l'aiguillage.
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server || to.path === '/login') return
  const { isAuthenticated, initKeycloak } = useAuth()
  await initKeycloak()
  if (!isAuthenticated.value) {
    return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { next: to.fullPath } })
  }
})
