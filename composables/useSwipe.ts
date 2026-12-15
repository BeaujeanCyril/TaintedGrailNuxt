// Glissement du doigt vers la gauche ou la droite, pour passer d'un onglet à l'autre sur tablette.
// Ne compte qu'un geste franc et bien horizontal, et jamais s'il part d'un champ de saisie ou d'une
// zone qui défile elle-même de côté (marquée data-no-swipe).
export function useSwipe(onSwipe: (direction: 'next' | 'previous') => void) {
  let start: { x: number; y: number } | null = null
  function onTouchStart(e: TouchEvent) {
    const el = e.target as HTMLElement | null
    start = e.touches.length === 1 && !el?.closest('input, textarea, select, [data-no-swipe]')
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
      : null
  }
  function onTouchEnd(e: TouchEvent) {
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    start = null
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return
    // Le doigt va vers la gauche : on avance, comme on tourne une page
    onSwipe(dx < 0 ? 'next' : 'previous')
  }
  return { onTouchStart, onTouchEnd }
}
