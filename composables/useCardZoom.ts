// Zoom des illustrations de cartes du plateau (réglage d'appareil) : 100 % = le rognage calculé,
// au-dessus on rogne un peu plus (la carte paraît plus grande dans sa case), au-dessous de 100 % l image ne remplirait plus la case (on ne descend donc pas).
// Sert à rattraper un léger décalage entre cartes voisines, sans toucher au réglage de l'administration.
export const CARD_ZOOM_MIN = 100
export const CARD_ZOOM_MAX = 110
const KEY = 'tg-card-zoom'

const zoom = ref(100)
let loaded = false

function clamp(v: number) {
  return Math.min(CARD_ZOOM_MAX, Math.max(CARD_ZOOM_MIN, Math.round(v)))
}

export function useCardZoom() {
  onMounted(() => {
    if (loaded) return
    loaded = true
    try {
      const raw = localStorage.getItem(KEY)
      if (raw !== null && /^\d+$/.test(raw)) zoom.value = clamp(parseInt(raw, 10))
    } catch { /* stockage indisponible */ }
  })
  function setZoom(v: number) {
    zoom.value = clamp(v)
    try { localStorage.setItem(KEY, String(zoom.value)) } catch { /* stockage indisponible */ }
  }
  return { zoom, setZoom }
}
