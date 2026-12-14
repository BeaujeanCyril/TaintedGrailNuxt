<script setup lang="ts">
const route = useRoute()
const granted = useState<boolean | null>('tg-access', () => null)
const password = ref('')
const error = ref('')
const sending = ref(false)

// On ne suit que les chemins internes au site
const next = computed(() => {
  const n = route.query.next
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/'
})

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
    <form class="w-full max-w-sm bg-stone-800/60 border border-stone-700 rounded-xl p-6" @submit.prevent="submit">
      <h1 class="text-2xl font-bold text-amber-400 mb-1">Tainted Grail</h1>
      <p class="text-stone-400 text-sm mb-5">Ce site est réservé à la table de jeu. Saisissez le mot de passe du groupe.</p>
      <label class="block text-sm text-stone-300 mb-1" for="site-password">Mot de passe</label>
      <input
          id="site-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          autofocus
          class="w-full min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white focus:outline-none focus:border-amber-500"
      />
      <p v-if="error" class="mt-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ error }}</p>
      <button
          type="submit"
          :disabled="sending || !password"
          class="mt-4 w-full min-h-[44px] bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-semibold transition-colors"
      >Entrer</button>
    </form>
  </div>
</template>
