<script setup lang="ts">
const route = useRoute()
const { isAuthenticated, initKeycloak } = useAuth()
const working = ref(false)

// On ne suit que les chemins internes au site
const next = computed(() => {
  const n = route.query.next
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/'
})

// Deja connecte (retour sur /login a la main) : on repart vers la page voulue.
onMounted(async () => {
  await initKeycloak()
  if (isAuthenticated.value) await navigateTo(next.value)
})

function loginCyrion() {
  working.value = true
  // Le serveur mene la connexion : il revient ensuite sur `next`.
  window.location.href = `/cyrion/login?next=${encodeURIComponent(next.value)}`
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white flex items-center justify-center px-4">
    <div class="w-full max-w-sm bg-stone-800/60 border border-stone-700 rounded-xl p-6">
      <h1 class="text-2xl font-bold text-amber-400 mb-1">Tainted Grail</h1>
      <p class="text-stone-400 text-sm mb-5">Ce site est réservé à la table de jeu. Connectez-vous avec votre compte Cyrion Games.</p>

      <button
          type="button"
          :disabled="working"
          class="w-full min-h-[44px] bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-semibold transition-colors"
          @click="loginCyrion"
      >{{ working ? 'Connexion en cours…' : 'Se connecter avec mon compte Cyrion Games' }}</button>

      <InstallApp class="mt-4" />
    </div>
  </div>
</template>
