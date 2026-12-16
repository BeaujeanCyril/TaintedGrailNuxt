<script setup lang="ts">
// Bouton « Installer l'application » : invite native quand le navigateur la propose (Chrome, Edge),
// sinon une petite fenêtre qui donne les étapes du menu du navigateur (Firefox). Caché une fois installée.
const { installed, browser, steps, promptInstall } = useInstallPrompt()
const help = ref(false)
const names: Record<string, string> = { firefox: 'Firefox', chrome: 'Chrome', edge: 'Edge', samsung: 'Samsung Internet', safari: 'Safari', other: 'votre navigateur' }

async function onClick() {
  if (!(await promptInstall())) help.value = true
}
useEscape(() => { help.value = false }, () => help.value)
</script>

<template>
  <div v-if="!installed">
    <button type="button" class="option-install" title="Installer l'appli sur l'écran d'accueil : elle s'ouvre ensuite en plein écran" @click="onClick">Installer l'application</button>
    <Teleport to="body">
      <div v-if="help" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="install-title" @click.self="help = false">
        <div class="w-full max-w-md p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white">
          <h2 id="install-title" class="text-lg font-bold text-amber-400">Installer l'application</h2>
          <p class="mt-1 text-sm text-stone-300">Avec {{ names[browser] }} : l'appli s'installe depuis le menu du navigateur, sans fichier à télécharger.</p>
          <ol class="mt-3 list-decimal pl-5 space-y-2 text-sm">
            <li v-for="s in steps" :key="s">{{ s }}</li>
          </ol>
          <button type="button" class="mt-4 w-full min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="help = false">Fermer</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.option-install {
  width: 100%;
  min-height: 44px;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  background: rgb(68 64 60);
  font-size: 0.875rem;
  text-align: left;
}
</style>
