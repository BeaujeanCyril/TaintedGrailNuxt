// Barre du bas et volet « Options » : la tablette est posée sur la table. Il n'y a plus qu'une seule vue.
// Une barre fixe en bas mène aux usages (Carte, Exploration, Secrets, Statuts, Notes, Joueurs).
// Les choix sont propres à l'appareil : ils vivent dans le navigateur, pas dans la campagne.
export function useTabletMode() {
  // Volet « Options » de la barre du bas : ouvert ou non, commun à la barre et au volet
  const optionsOpen = useState('tablet-options-open', () => false)

  // Barre du bas cachée : dans Exploration seulement, elle se cache d'elle-même après un moment d'inactivité
  // (voir TabletBar) et revient au toucher. Etat passager, jamais gardé : à l'arrivée sur une page elle est visible.
  const barHidden = useState('tablet-bar-hidden', () => false)

  return { optionsOpen, barHidden }
}
