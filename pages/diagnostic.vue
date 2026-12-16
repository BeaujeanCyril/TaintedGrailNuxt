<script setup lang="ts">
// Diagnostic d'écran : ce que le navigateur voit réellement (pixels CSS, densité, zone utile…).
// Tout vient du navigateur, rien n'est envoyé ni lu côté serveur. À ouvrir sur chaque appareil.
const info = reactive({
  innerW: 0, innerH: 0, outerW: 0, outerH: 0,
  screenW: 0, screenH: 0, availW: 0, availH: 0,
  dpr: 1, vvW: 0, vvH: 0, vvScale: 1,
  orientation: '', fullscreen: false, standalone: false, touch: 0, ua: ''
})
const copied = ref<'' | 'ok' | 'ko'>('')

function read() {
  info.innerW = window.innerWidth; info.innerH = window.innerHeight
  info.outerW = window.outerWidth; info.outerH = window.outerHeight
  info.screenW = screen.width; info.screenH = screen.height
  info.availW = screen.availWidth; info.availH = screen.availHeight
  info.dpr = window.devicePixelRatio || 1
  const vv = window.visualViewport
  info.vvW = Math.round(vv?.width ?? window.innerWidth); info.vvH = Math.round(vv?.height ?? window.innerHeight)
  info.vvScale = vv?.scale ?? 1
  info.orientation = window.innerWidth >= window.innerHeight ? 'paysage' : 'portrait'
  info.fullscreen = !!document.fullscreenElement
  info.standalone = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches
  info.touch = navigator.maxTouchPoints || 0
  info.ua = navigator.userAgent
}

onMounted(() => {
  read()
  window.addEventListener('resize', read)
  window.addEventListener('orientationchange', read)
  window.visualViewport?.addEventListener('resize', read)
  document.addEventListener('fullscreenchange', read)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', read)
  window.removeEventListener('orientationchange', read)
  window.visualViewport?.removeEventListener('resize', read)
  document.removeEventListener('fullscreenchange', read)
})

// Points de rupture Tailwind par défaut (largeur du viewport en pixels CSS)
const BREAKPOINTS = [['sm', 640], ['md', 768], ['lg', 1024], ['xl', 1280], ['2xl', 1536]] as const
const active = computed(() => BREAKPOINTS.filter(([, w]) => info.innerW >= w).map(([n]) => n))
const physical = computed(() => `${Math.round(info.innerW * info.dpr)} × ${Math.round(info.innerH * info.dpr)}`)
const screenPhysical = computed(() => `${Math.round(info.screenW * info.dpr)} × ${Math.round(info.screenH * info.dpr)}`)

const report = computed(() => [
  `Viewport (pixels CSS) : ${info.innerW} × ${info.innerH}`,
  `Zone utile (visualViewport) : ${info.vvW} × ${info.vvH}, zoom ${info.vvScale}`,
  `Fenêtre externe : ${info.outerW} × ${info.outerH}`,
  `Écran (pixels CSS) : ${info.screenW} × ${info.screenH}, disponible ${info.availW} × ${info.availH}`,
  `Densité : ${info.dpr}`,
  `Pixels physiques estimés : viewport ${physical.value}, écran ${screenPhysical.value}`,
  `Orientation : ${info.orientation}`,
  `Plein écran : ${info.fullscreen ? 'oui' : 'non'}, application installée : ${info.standalone ? 'oui' : 'non'}`,
  `Points tactiles : ${info.touch}`,
  `Points de rupture Tailwind actifs : ${active.value.length ? active.value.join(', ') : 'aucun (moins de 640)'}`,
  `Navigateur : ${info.ua}`
].join('\n'))

async function copy() {
  try {
    await navigator.clipboard.writeText(report.value)
    copied.value = 'ok'
  } catch {
    // Pas de presse-papiers (page non sécurisée…) : on sélectionne le texte pour une copie à la main
    const el = document.getElementById('diag-report')
    if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r) }
    copied.value = 'ko'
  }
  setTimeout(() => { copied.value = '' }, 4000)
}
</script>

<template>
  <main class="min-h-screen bg-stone-900 text-white p-4 sm:p-6">
    <div class="max-w-4xl mx-auto space-y-5">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold">Diagnostic de l'écran</h1>
        <button type="button" class="min-h-[44px] px-4 rounded-lg bg-stone-700 hover:bg-stone-600" @click="$router.back()">← Retour</button>
      </header>

      <section class="rounded-xl border-2 border-white/60 bg-black/40 p-5 text-center" aria-label="Viewport en pixels CSS">
        <p class="text-sm text-stone-300">Ce que l'appli voit (pixels CSS)</p>
        <p class="text-5xl sm:text-7xl font-bold tabular-nums">{{ info.innerW }} × {{ info.innerH }}</p>
        <p class="mt-2 text-base">{{ info.orientation }} · densité {{ info.dpr }} · soit {{ physical }} pixels physiques</p>
      </section>

      <section class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg bg-stone-800 p-4">
          <h2 class="text-sm text-stone-300">Zone utile (visualViewport)</h2>
          <p class="text-2xl font-semibold tabular-nums">{{ info.vvW }} × {{ info.vvH }}</p>
          <p class="text-sm">zoom {{ info.vvScale }}</p>
        </div>
        <div class="rounded-lg bg-stone-800 p-4">
          <h2 class="text-sm text-stone-300">Écran entier</h2>
          <p class="text-2xl font-semibold tabular-nums">{{ info.screenW }} × {{ info.screenH }}</p>
          <p class="text-sm">disponible {{ info.availW }} × {{ info.availH }} · physique {{ screenPhysical }}</p>
        </div>
        <div class="rounded-lg bg-stone-800 p-4">
          <h2 class="text-sm text-stone-300">Fenêtre du navigateur</h2>
          <p class="text-2xl font-semibold tabular-nums">{{ info.outerW }} × {{ info.outerH }}</p>
          <p class="text-sm">plein écran : <strong>{{ info.fullscreen ? 'oui' : 'non' }}</strong> · application installée : <strong>{{ info.standalone ? 'oui' : 'non' }}</strong></p>
        </div>
        <div class="rounded-lg bg-stone-800 p-4">
          <h2 class="text-sm text-stone-300">Points de rupture Tailwind actifs</h2>
          <p class="flex flex-wrap gap-2 mt-1">
            <span v-for="[name, width] in BREAKPOINTS" :key="name"
                  class="px-3 py-1 rounded-md text-base tabular-nums"
                  :class="info.innerW >= width ? 'bg-white text-black font-bold border-2 border-white' : 'border-2 border-dashed border-stone-500 text-stone-400'">
              {{ info.innerW >= width ? '✓' : '○' }} {{ name }} ≥ {{ width }}
            </span>
          </p>
          <p class="text-sm mt-1">tactile : {{ info.touch }} point(s)</p>
        </div>
      </section>

      <section class="rounded-lg bg-stone-800 p-4 space-y-3">
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="min-h-[44px] px-5 rounded-lg bg-amber-700 hover:bg-amber-600 font-semibold" @click="copy">Copier le résultat</button>
          <span v-if="copied === 'ok'" role="status" class="text-base">✓ Copié, tu peux le coller dans la conversation</span>
          <span v-else-if="copied === 'ko'" role="status" class="text-base">○ Copie refusée : le texte ci-dessous est sélectionné, copie-le à la main</span>
        </div>
        <pre id="diag-report" class="whitespace-pre-wrap break-words text-sm bg-black/40 rounded-md p-3">{{ report }}</pre>
      </section>
    </div>
  </main>
</template>
