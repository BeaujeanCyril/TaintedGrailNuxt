// Plein écran du navigateur, sur toute la page : il tient d'un écran de la campagne à l'autre.
// Seule source de vérité : document.fullscreenElement, car on peut en sortir sans notre bouton
// (Échap, balayage depuis le haut sur Android). L'état n'est pas mémorisé : les navigateurs
// exigent un geste pour y entrer.
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void }
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

function current(): Element | null {
  const doc = document as FsDoc
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

// Entrer en plein écran, sans jamais en sortir : appelé dans le geste d'un clic (ouverture d'une campagne).
// Refus ou absence de support : silencieux, le bouton « Plein écran » reste disponible.
export async function enterFullscreen() {
  if (typeof document === 'undefined' || current()) return
  const el = document.documentElement as FsEl
  try {
    await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.())
  } catch {}
}

export function useFullscreen() {
  const fullscreen = ref(false)
  const supported = ref(true) // faux sur iPhone, où le navigateur ne sait pas faire

  const sync = () => { fullscreen.value = current() !== null }

  onMounted(() => {
    const el = document.documentElement as FsEl
    supported.value = typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'
    sync()
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', sync)
    document.removeEventListener('webkitfullscreenchange', sync)
  })

  async function toggleFullscreen() {
    const doc = document as FsDoc
    const el = document.documentElement as FsEl
    try {
      if (current()) await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
      else await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.())
    } catch {
      // refus du navigateur : l'écran n'a simplement pas changé
    }
    sync()
  }

  return { fullscreen, supported, toggleFullscreen }
}
