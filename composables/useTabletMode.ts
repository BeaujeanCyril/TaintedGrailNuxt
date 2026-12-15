// Mode tablette : la tablette est posée sur la table. Les en-têtes de page disparaissent et
// une barre fixe en bas mène aux trois usages : montrer les lieux (Plateau), lire et choisir
// (Exploration), tenir les points des personnages (Fiche).
// Le choix est propre à l'appareil : il vit dans le navigateur, pas dans la campagne.
const KEY = 'tg-tablet-mode'
const BAR_KEY = 'tg-tablet-bar-hidden'

export function useTabletMode() {
  const tablet = useState('tablet-mode', () => false)
  // Volet « Options » de la barre du bas : ouvert ou non, commun à la barre et au volet
  const optionsOpen = useState('tablet-options-open', () => false)

  // Barre du bas cachée sur Exploration et Carte : il ne reste que deux boutons flottants
  const barHidden = useState('tablet-bar-hidden', () => false)

  // Lu au montage seulement : localStorage n'existe pas au rendu serveur
  onMounted(() => {
    try {
      tablet.value = localStorage.getItem(KEY) === '1'
      barHidden.value = localStorage.getItem(BAR_KEY) === '1'
    } catch {}
  })

  function setTablet(on: boolean) {
    tablet.value = on
    try { localStorage.setItem(KEY, on ? '1' : '0') } catch {}
  }

  function setBarHidden(on: boolean) {
    barHidden.value = on
    if (on) optionsOpen.value = false
    try { localStorage.setItem(BAR_KEY, on ? '1' : '0') } catch {}
  }

  return { tablet, optionsOpen, setTablet, barHidden, setBarHidden }
}
