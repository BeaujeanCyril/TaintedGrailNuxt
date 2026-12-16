// Automatismes d'une campagne : chaque règle que l'appli applique toute seule a son interrupteur,
// pour un groupe qui préfère la gérer lui-même. Le réglage est par campagne, sur le serveur.
// Un automatisme n'existe que dans les jeux dont les règles ont été relues (voir `needs`).
import { getGame, type GameDef } from '~/utils/games'

export type AutomationKey = 'wyrd' | 'day' | 'energyCap' | 'states' | 'travel' | 'actions' | 'exp' | 'dials' | 'guardianDie' | 'group' | 'reward' | 'resourceCap' | 'storyMenhir' | 'challengeRest' | 'challengeMenhir' | 'exploreOnce' | 'groupTravel'

// Les règles de table d'un jeu (livret relu) : pour l'instant celles de La Chute d'Avalon
const hasTableRules = (g: GameDef) => !!g.dayCycle

// off : coupé tant que le groupe ne l'active pas (règle dont un détail reste à confirmer)
export const AUTOMATIONS: { key: AutomationKey; label: string; hint: string; needs: (g: GameDef) => boolean; off?: boolean }[] = [
  { key: 'wyrd', label: 'Wyrd', hint: "La brume recouvre les lieux hors de portée d'un menhir actif ; un menhir activé fait apparaître ses neuf lieux.", needs: g => g.hasWyrd },
  { key: 'day', label: 'Fin de journée', hint: 'Bouton « Fin de journée » : repos, cadrans des menhirs, pénalités du Wyrd.', needs: hasTableRules },
  { key: 'states', label: 'États du personnage', hint: 'Épuisé, Panique, Mourant et Fou sont affichés dès que les compteurs y mènent.', needs: hasTableRules },
  { key: 'energyCap', label: 'Énergie limitée par la santé', hint: "L'énergie ne dépasse jamais la santé : elle baisse avec elle. À couper en mode Histoire (marqueur en T retiré).", needs: hasTableRules },
  { key: 'travel', label: 'Voyage', hint: "Déplacer un personnage coûte 1 énergie et n'est permis que vers un lieu relié, sans diagonale.", needs: hasTableRules },
  { key: 'actions', label: 'Actions', hint: 'Boutons Explorer (1 énergie) et Passer ; « a passé » est remis à zéro à l\'aube.', needs: hasTableRules },
  { key: 'group', label: 'Actions de groupe et dons', hint: 'Fenêtre « Actions et dons » : payer une action seul ou à plusieurs, payer pour un autre, donner Nourriture ou Richesse dans un même lieu.', needs: hasTableRules },
  { key: 'exploreOnce', label: 'Règle maison : explorer coûte 1 énergie pour tout le groupe', hint: "Un groupe qui explore un lieu paie 1 énergie en tout, par le personnage de son choix. Coupée : règle du livret, 1 énergie par membre du groupe.", needs: hasTableRules },
  { key: 'groupTravel', label: 'Règle maison : le groupe voyage ensemble', hint: "Déplacer un personnage déplace aussi ceux qui sont dans le même lieu ; chacun paie son énergie. Celui qui ne peut pas payer reste sur place, séparé du groupe, jusqu'à ce qu'il le rejoigne. Coupée : on déplace chacun séparément.", needs: g => g.hasTraits, off: true },
  { key: 'exp', label: "Coût en expérience", hint: "Augmenter une caractéristique débite l'expérience selon le barème du livret.", needs: hasTableRules },
  { key: 'dials', label: 'Cadrans Temps et Quête', hint: "Cadrans libres ; ceux de Temps baissent seuls à l'aube.", needs: hasTableRules },
  { key: 'guardianDie', label: 'Dé Gardien', hint: "À l'aube, le dé est lancé pour le gardien et son pion est déplacé : N, E, S, W, X (il reste) ou face blanche (il disparaît).", needs: hasTableRules },
  { key: 'reward', label: 'Gains et pertes', hint: 'Fenêtre « Gains et pertes » : reporter gains et pertes lus sur les cartes, pour un personnage, un lieu ou tout le monde.', needs: hasTableRules },
  { key: 'resourceCap', label: 'Limite de 20 par ressource', hint: "Nourriture, Richesse, Magie et Réputation ne dépassent pas 20 (règle 2.0) ; l'Expérience n'a pas de limite.", needs: hasTableRules },
  { key: 'storyMenhir', label: 'Mode Histoire : menhirs moins chers', hint: "À l'activation d'un menhir, le groupe retire un type de ressource du coût, au choix.", needs: hasTableRules, off: true },
  { key: 'challengeRest', label: 'Mode Défi : repos sans manger', hint: "Au crépuscule, qui ne mange pas voit son énergie tomber à 0, ou perd 1 santé si elle y était déjà.", needs: hasTableRules, off: true },
  { key: 'challengeMenhir', label: 'Mode Défi : menhirs plus courts', hint: "Un menhir activé dure 1 jour de moins.", needs: hasTableRules, off: true }
]

export interface AutomationState { game: string; autoWyrd?: boolean; autoDay?: boolean; options?: unknown }

// L'automatisme est-il en service dans cette campagne ? (le jeu doit l'avoir, et le groupe ne pas l'avoir coupé)
export function automationOn(campaign: AutomationState | null | undefined, key: AutomationKey): boolean {
  if (!campaign) return false
  const def = AUTOMATIONS.find(a => a.key === key)
  if (!def || !def.needs(getGame(campaign.game))) return false
  if (key === 'wyrd') return campaign.autoWyrd !== false
  if (key === 'day') return campaign.autoDay !== false
  const chosen = (campaign.options as Record<string, unknown> | null)?.[key]
  return typeof chosen === 'boolean' ? chosen : !def.off
}
