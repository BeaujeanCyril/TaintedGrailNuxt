// Demande de confirmation dans une fenêtre de l'appli, à la place du dialogue natif du navigateur
// (petit, dans le style du système, et qui fait sortir du plein écran sur tablette).
// Les deux boutons disent ce qu'ils font : `confirm` est le libellé de l'action, pas « OK ».
// La fenêtre elle-même est components/ConfirmHost.vue, montée une fois dans app.vue.
export interface Question { title: string; text?: string; confirm: string; cancel?: string }

const current = ref<(Question & { resolve: (yes: boolean) => void }) | null>(null)

export function useConfirm() {
  function ask(question: Question): Promise<boolean> {
    return new Promise((resolve) => {
      current.value?.resolve(false) // une question en attente est abandonnée
      current.value = { ...question, resolve }
    })
  }
  function answer(yes: boolean) {
    current.value?.resolve(yes)
    current.value = null
  }
  return { current, ask, answer }
}
