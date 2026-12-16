// Demande d'ouverture de « Fin de partie de chapitre », d'où qu'elle vienne : un bouton de page, ou le
// bouton ajouté après une carte de chapitre citée dans un texte (utils/gameText.ts). La fenêtre est tenue
// par components/ChapterMoveHost.vue, monté par la page. target : la partie que le texte annonce, s'il y en a une.
export interface ChapterTarget { chapter: string; part: number }

export function useChapterMove() {
  const request = useState<{ target: ChapterTarget | null } | null>('tg-chapter-move', () => null)
  return {
    request,
    open: (target: ChapterTarget | null = null) => { request.value = { target } },
    close: () => { request.value = null }
  }
}
