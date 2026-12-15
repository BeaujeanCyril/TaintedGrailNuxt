// Glissement du doigt vers la gauche ou la droite, pour passer d'un onglet à l'autre sur tablette.
// Ne compte qu'un geste franc et bien horizontal, et jamais s'il part d'un champ de saisie, d'une
// fenêtre ouverte, d'un volet, ou d'une zone qui se déplace elle-même au doigt (le plateau, marqué data-no-swipe).
// onSwipe renvoie false s'il n'a rien fait (dernier onglet) : le geste est alors laissé à qui écoute plus haut,
// par exemple la barre du bas, qui passe à l'onglet principal voisin.
// .fixed : les fenêtres et voiles posés par-dessus la page
const BLOCKED = 'input, textarea, select, aside, .fixed, [role="dialog"], [data-no-swipe]'
const HANDLED = '__swipeHandled'

export function useSwipe(onSwipe: (direction: 'next' | 'previous') => boolean | void) {
  let start: { x: number; y: number } | null = null
  function onTouchStart(e: TouchEvent) {
    const el = e.target as HTMLElement | null
    start = e.touches.length === 1 && !el?.closest?.(BLOCKED) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }
  function onTouchEnd(e: TouchEvent) {
    if (!start || (e as any)[HANDLED]) { start = null; return }
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    start = null
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return
    // Le doigt va vers la gauche : on avance, comme on tourne une page
    if (onSwipe(dx < 0 ? 'next' : 'previous') !== false) (e as any)[HANDLED] = true
  }
  return { onTouchStart, onTouchEnd }
}
