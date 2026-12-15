// Touche Échap pour les fenêtres et volets : seule la couche du dessus se ferme.
// Avant, chaque fenêtre écoutait le clavier de son côté, et un seul appui refermait toutes celles qui
// étaient empilées (la fenêtre du menhir derrière « Actions et dons », par exemple).
interface Layer { close: () => void; active: () => boolean }
const layers: Layer[] = []
let bound = false

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  for (let i = layers.length - 1; i >= 0; i--) {
    if (layers[i].active()) {
      layers[i].close()
      return
    }
  }
}

// active : pour un volet toujours monté, dit s'il est ouvert (une fenêtre montée seulement quand elle est ouverte s'en passe)
export function useEscape(close: () => void, active: () => boolean = () => true) {
  const layer: Layer = { close, active }
  onMounted(() => {
    if (!bound) {
      document.addEventListener('keydown', onKey)
      bound = true
    }
    layers.push(layer)
  })
  onBeforeUnmount(() => {
    const i = layers.indexOf(layer)
    if (i >= 0) layers.splice(i, 1)
  })
}
