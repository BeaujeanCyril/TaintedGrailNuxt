// « Repartir de zéro » (réglage d'appareil) : le plateau ignore toutes les bandes mesurées et n'utilise que la coupe du jeu
// et les réglages faits à la main pendant le test. Sert à régler l'alignement sans le préréglage, sans rien effacer.
const KEY = 'tg-card-zero'
const zeroMode = ref(false)
let loaded = false

export function useCardZeroMode() {
  onMounted(() => {
    if (loaded) return
    loaded = true
    try { zeroMode.value = localStorage.getItem(KEY) === '1' } catch { /* stockage indisponible */ }
  })
  function setZeroMode(on: boolean) {
    zeroMode.value = on
    try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* stockage indisponible */ }
  }
  return { zeroMode, setZeroMode }
}
