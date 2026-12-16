<script setup lang="ts">
import { useAuth } from '~/composables/useAuth'

const route = useRoute()
const auth = useAuth()
const granted = auth.granted
const password = ref('')
const error = ref('')
const sending = ref(false)
const noRole = ref(false)
const working = ref(false) // retour de Keycloak en cours de traitement

// On ne suit que les chemins internes au site
const next = computed(() => {
  const n = route.query.next
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/'
})

// Au retour de la page Keycloak, l'adresse porte « state= » et « code= » : on termine l'échange.
// Sans ça on ne contacte pas Keycloak du tout (pas de redirection automatique).
onMounted(async () => {
  if (!/[#?&]state=/.test(location.hash + location.search) || !/[#?&]code=/.test(location.hash + location.search)) return
  working.value = true
  try {
    if (await auth.ensure('silent')) {
      const res = await auth.exchange()
      if (res.ok) return await navigateTo(next.value)
      if (res.reason === 'norole') noRole.value = true
      else error.value = res.reason === 'network' ? 'Serveur injoignable, réessayez.' : 'Connexion refusée, réessayez.'
    } else {
      error.value = 'Connexion impossible, réessayez.'
    }
  } finally {
    working.value = false
  }
})

async function loginCyrion() {
  error.value = ''
  working.value = true
  try {
    await auth.login(next.value)
  } catch {
    working.value = false
    error.value = 'Le service de connexion ne répond pas.'
  }
}

async function submit() {
  if (!password.value || sending.value) return
  sending.value = true
  error.value = ''
  try {
    await $fetch('/api/access', { method: 'POST', body: { password: password.value } })
    granted.value = true
    await navigateTo(next.value)
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'Connexion impossible'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white flex items-center justify-center px-4">
    <div class="w-full max-w-sm bg-stone-800/60 border border-stone-700 rounded-xl p-6">
      <h1 class="text-2xl font-bold text-amber-400 mb-1">Tainted Grail</h1>
      <p class="text-stone-400 text-sm mb-5">Ce site est réservé à la table de jeu. Connectez-vous avec votre compte Cyrion Games.</p>

      <div v-if="noRole" class="p-3 bg-red-900/50 border border-red-700 rounded text-red-200 text-sm">
        <p class="font-semibold">Votre compte n'a pas accès à Tainted Grail.</p>
        <p class="mt-1">Demandez l'accès, puis reconnectez-vous.</p>
        <button type="button" class="mt-3 min-h-[44px] w-full bg-stone-700 hover:bg-stone-600 rounded-lg" @click="auth.logout()">Se déconnecter</button>
      </div>
      <button
          v-else
          type="button"
          :disabled="working"
          class="w-full min-h-[44px] bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-semibold transition-colors"
          @click="loginCyrion"
      >{{ working ? 'Connexion en cours…' : 'Se connecter avec mon compte Cyrion Games' }}</button>

      <p v-if="error" class="mt-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ error }}</p>

      <InstallApp class="mt-4" />

      <details class="mt-6 border-t border-stone-700 pt-4">
        <summary class="cursor-pointer min-h-[44px] flex items-center text-sm text-stone-400">Accès de secours par mot de passe (temporaire)</summary>
        <form class="mt-2" @submit.prevent="submit">
          <label class="block text-sm text-stone-300 mb-1" for="site-password">Mot de passe</label>
          <input
              id="site-password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              class="w-full min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white focus:outline-none focus:border-amber-500"
          />
          <button
              type="submit"
              :disabled="sending || !password"
              class="mt-3 w-full min-h-[44px] bg-stone-600 hover:bg-stone-500 disabled:opacity-50 rounded-lg font-semibold transition-colors"
          >Entrer</button>
        </form>
      </details>
    </div>
  </div>
</template>
