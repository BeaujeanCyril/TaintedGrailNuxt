// Ce que la campagne détient (statuts cochés, cartes Secret), pour le dire dans les textes du jeu :
// un statut ou une carte cités reçoivent un repère « détenu » ou non (utils/requirements.ts).
// La page (ou le plateau) qui connaît la campagne le fournit ; les composants de lecture le reçoivent.
// L'état est chargé ici et suit la synchro : un statut coché sur un autre écran se voit aussitôt.
import type { ComputedRef, InjectionKey } from 'vue'
import { useCampaignSync } from '~/composables/useCampaignSync'
import { getGame, pickStats } from '~/utils/games'
import type { Holdings } from '~/utils/requirements'

interface StatusRow { id: number; name: string; checkboxCount: number; checkedBoxes: string }
interface CampaignRow {
  game: string
  currentChapter?: string | null
  chapterPart?: number | null
  secrets: { number: number; characterId: number | null }[]
  characters: { id: number; characterType: string; locationNumber?: number | null }[]
}

const KEY: InjectionKey<ComputedRef<Holdings | null>> = Symbol('holdings')

export function provideHoldings(campaignId: () => number) {
  const statuses = ref<StatusRow[] | null>(null)
  const campaign = ref<CampaignRow | null>(null)

  const holdings = computed<Holdings | null>(() => {
    if (!statuses.value || !campaign.value) return null
    const names = new Map(campaign.value.characters.map(c => [c.id, c.characterType]))
    const game = getGame(campaign.value.game)
    return {
      statuses: statuses.value.map(s => ({
        id: s.id,
        name: s.name,
        checkboxCount: s.checkboxCount,
        checked: s.checkedBoxes.split(',').map(Number).filter(n => n > 0)
      })),
      secrets: campaign.value.secrets.map(s => ({ number: s.number, holder: s.characterId === null ? null : names.get(s.characterId) ?? null })),
      statusAliases: game.statusAliases,
      // Les personnages et ce qu'ils ont : pour juger les prérequis des choix (utils/verdicts.ts)
      verdicts: game.verdicts,
      characterNames: game.characters.map(c => c.name),
      party: game.verdicts
        ? campaign.value.characters.map(c => ({ id: c.id, name: c.characterType, location: c.locationNumber ?? null, stats: pickStats(c as unknown as Record<string, unknown>) }))
        : undefined,
      // Chapitre et partie en cours : un chapitre cité dit s'il est en cours (jeux qui ont des chapitres)
      chapter: game.chapters.length
        ? { current: campaign.value.currentChapter ?? null, part: campaign.value.chapterPart ?? null }
        : undefined
    }
  })
  provide(KEY, holdings)

  const loadStatuses = () => $fetch<StatusRow[]>(`/api/campaigns/${campaignId()}/statuses`)
    .then((rows) => { statuses.value = rows })
    .catch(e => console.error('Erreur chargement statuts:', e))
  const loadCampaign = () => $fetch<CampaignRow>(`/api/campaigns/${campaignId()}`)
    .then((row) => { campaign.value = row })
    .catch(e => console.error('Erreur chargement campagne:', e))

  let sync: ReturnType<typeof useCampaignSync> | null = null
  onMounted(() => {
    if (isNaN(campaignId())) return
    loadStatuses()
    loadCampaign()
    sync = useCampaignSync(campaignId())
    sync.on('status.updated', loadStatuses)
    ;['secret.updated', 'secret.deleted', 'character.created', 'character.deleted', 'chapter.updated', 'save.restored'].forEach(t => sync!.on(t, loadCampaign))
    // Une fiche change souvent (chaque compteur) : on recharge une fois, pas à chaque message
    let pending: ReturnType<typeof setTimeout> | null = null
    sync.on('character.updated', () => {
      if (pending) clearTimeout(pending)
      pending = setTimeout(() => { pending = null; loadCampaign() }, 400)
    })
    ;['reconnected', 'campaign.updated'].forEach(t => sync!.on(t, () => { loadStatuses(); loadCampaign() }))
    sync.connect()
  })
  onUnmounted(() => sync?.disconnect())
  return holdings
}

// Hors d'une campagne (administration…), rien n'est détenu ni marqué : les textes s'affichent tels quels
export function useHoldings(): ComputedRef<Holdings | null> {
  return inject(KEY, computed<Holdings | null>(() => null))
}
