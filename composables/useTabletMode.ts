// Barre du bas et volet « Options » : la tablette est posée sur la table. Il n'y a plus qu'une seule vue.
// Une barre fixe en bas mène aux usages (Carte, Exploration, Secrets, Statuts, Notes, Joueurs).
// Les choix sont propres à l'appareil : ils vivent dans le navigateur, pas dans la campagne.
const BAR_KEY = 'tg-tablet-bar-hidden'
const DISPLAY_KEY = 'tg-display-mode'

export function useTabletMode() {
  // Volet « Options » de la barre du bas : ouvert ou non, commun à la barre et au volet
  const optionsOpen = useState('tablet-options-open', () => false)

  // Barre du bas cachée sur Exploration et Carte : il ne reste que deux boutons flottants
  const barHidden = useState('tablet-bar-hidden', () => false)

  // Mode affichage : la Carte devient un écran de lecture seule (écran du PC à côté de la tablette)
  const displayMode = useState('tablet-display-mode', () => false)

  // Lu au montage seulement : localStorage n'existe pas au rendu serveur
  onMounted(() => {
    try {
      barHidden.value = localStorage.getItem(BAR_KEY) === '1'
      displayMode.value = localStorage.getItem(DISPLAY_KEY) === '1'
    } catch {}
  })

  function setBarHidden(on: boolean) {
    barHidden.value = on
    if (on) optionsOpen.value = false
    try { localStorage.setItem(BAR_KEY, on ? '1' : '0') } catch {}
  }

  function setDisplayMode(on: boolean) {
    displayMode.value = on
    try { localStorage.setItem(DISPLAY_KEY, on ? '1' : '0') } catch {}
  }

  return { optionsOpen, barHidden, setBarHidden, displayMode, setDisplayMode }
}
