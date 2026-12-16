// Barre du bas et volet « Options » : la tablette est posée sur la table. Il n'y a plus qu'une seule vue.
// Une barre fixe en bas mène aux usages (Carte, Exploration, Secrets, Statuts, Notes, Joueurs).
// Les choix sont propres à l'appareil : ils vivent dans le navigateur, pas dans la campagne.
export function useTabletMode() {
  const route = useRoute()
  const { fullscreen } = useFullscreen()
  // Volet « Options » de la barre du bas : ouvert ou non, commun à la barre et au volet
  const optionsOpen = useState('tablet-options-open', () => false)

  // Barre du bas cachée : dans Exploration seulement, elle se cache d'elle-même après un moment d'inactivité
  // (voir TabletBar) et revient au toucher. Etat passager, jamais gardé : à l'arrivée sur une page elle est visible.
  const barHidden = useState('tablet-bar-hidden', () => false)

  // Barre du haut (Exploration, plein écran) : cachée tant qu'un balayage de haut en bas n'est pas parti d'une fiche
  // de personnage du haut ; elle se replie d'elle-même (voir TabletTopBar). Etat passager, jamais gardé.
  const topVisible = useState('tablet-top-visible', () => false)

  // La barre du haut existe en plein écran (ou appli installée), dans Exploration et sur la page d'un lieu : ses outils
  // (fin de journée, actions et dons, gains et pertes, lancers, historique, rafraîchir, quitter le plein écran) n'ont
  // alors pas besoin d'être répétés dans le volet Options. Ailleurs, le volet reste leur seul accès.
  const topBarAvailable = computed(() => fullscreen.value && /\/campaigns\/\d+\/explore(\/|$)/.test(route.path))

  return { optionsOpen, barHidden, topVisible, topBarAvailable }
}
