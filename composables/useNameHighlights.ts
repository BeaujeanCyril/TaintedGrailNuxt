// Noms des personnages de la campagne à mettre en avant dans les textes du jeu.
// La page (ou le plateau) qui connaît la campagne les fournit ; les composants de lecture les reçoivent,
// sans que chacun ait à charger la campagne ni à connaître le jeu.
import type { ComputedRef, InjectionKey } from 'vue'
import { findCharacter, getGame } from '~/utils/games'
import type { NameHighlight } from '~/utils/gameText'

interface HighlightSource {
  game?: string | null
  characters?: { characterType: string }[] | null
}

const KEY: InjectionKey<ComputedRef<NameHighlight[]>> = Symbol('name-highlights')

export function provideNameHighlights(source: () => HighlightSource | null | undefined) {
  const list = computed<NameHighlight[]>(() => {
    const s = source()
    if (!s?.characters?.length) return []
    const game = getGame(s.game ?? undefined)
    return s.characters.map(c => ({
      name: c.characterType,
      color: findCharacter(game, c.characterType)?.color ?? 'from-stone-500 to-stone-700'
    }))
  })
  provide(KEY, list)
  return list
}

// Hors d'une campagne (administration…), la liste est vide : les textes s'affichent tels quels
export function useNameHighlights(): ComputedRef<NameHighlight[]> {
  return inject(KEY, computed<NameHighlight[]>(() => []))
}
