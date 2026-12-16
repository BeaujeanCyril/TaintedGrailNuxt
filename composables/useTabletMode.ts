// Barre du bas et volet « Options » : la tablette est posée sur la table. Il n'y a plus qu'une seule vue.
// Une barre fixe en bas mène aux usages (Carte, Exploration, Secrets, Statuts, Notes, Joueurs).
// Les choix sont propres à l'appareil : ils vivent dans le navigateur, pas dans la campagne.
const BAR_KEY = 'tg-tablet-bar-hidden'

export function useTabletMode() {
  // Volet « Options » de la barre du bas : ouvert ou non, commun à la barre et au volet
  const optionsOpen = useState('tablet-options-open', () => false)

  // Barre du bas cachée, dans Exploration seulement : il ne reste que des boutons flottants
  const barHidden = useState('tablet-bar-hidden', () => false)

  // Lu au montage seulement : localStorage n'existe pas au rendu serveur
  onMounted(() => {
    try {
      barHidden.value = localStorage.getItem(BAR_KEY) === '1'
    } catch {}
  })

  function setBarHidden(on: boolean) {
    barHidden.value = on
    if (on) optionsOpen.value = false
    try { localStorage.setItem(BAR_KEY, on ? '1' : '0') } catch {}
  }

  return { optionsOpen, barHidden, setBarHidden }
}
