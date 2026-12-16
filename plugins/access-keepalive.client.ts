import { useAuth } from '~/composables/useAuth'

// Tant que l'appli est ouverte : prolonge la session Keycloak (toutes les 30 min et au retour sur
// l'onglet), et renvoie vers /login si l'accès a expiré (en gardant la page en cours).
export default defineNuxtPlugin(() => {
  const auth = useAuth()
  const route = useRoute()
  let busy = false

  async function tick() {
    if (busy || route.path === '/login') return
    busy = true
    try {
      const before = await $fetch<{ required: boolean; granted: boolean; name: string | null }>('/api/access').catch(() => null)
      if (!before || !before.required) return
      // Session Keycloak : on la prolonge dès qu'on peut retrouver la session sans bouger la page
      if (before.name || !before.granted) {
        if (await auth.ensure('silent')) await auth.exchange()
      }
      const after = await $fetch<{ required: boolean; granted: boolean; name: string | null }>('/api/access').catch(() => null)
      if (after) {
        auth.userName.value = after.name
        if (after.required && !after.granted) {
          auth.granted.value = false
          await navigateTo({ path: '/login', query: route.fullPath === '/' ? {} : { next: route.fullPath } })
        }
      }
    } finally {
      busy = false
    }
  }

  setTimeout(tick, 3000)
  setInterval(tick, 30 * 60_000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick() })
})
