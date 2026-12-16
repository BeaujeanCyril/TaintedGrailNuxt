// Données dont le plateau a besoin : la campagne, les lieux du jeu et les clés de direction.
// Se recharge tout seul quand un autre appareil change quelque chose.
import { useCampaignSync } from '~/composables/useCampaignSync'
import type { Direction } from '~/utils/directions'
import type { Overlaps } from '~/utils/cardCrop'

export interface BoardTile { id: number; number: number; x: number; y: number; revealed: boolean }
export interface BoardCampaign {
  id: number
  name: string
  game: string
  characters: { id: number; characterType: string; playerName: string; locationNumber: number | null; support?: string | null }[]
  menhirs: { id: number; intensity: number | null; locationNumber: number | null }[]
  locations: { id: number; number: number; name: string; notes?: string | null; entries?: unknown[] }[]
  replacements: { id?: number; fromNumber: number; toNumber: number }[]
  boardTiles: BoardTile[]
  markers?: { id: number; kind: string; name: string | null; locationNumber: number | null }[]
  readingLocation: number | null
  readingVerse: number | null
  autoWyrd: boolean // Wyrd automatique (réglage de la campagne)
  autoDay: boolean  // « Fin de journée » proposée
  options?: Record<string, boolean> | null // les autres automatismes (utils/automation.ts)
  dayPhase?: string // 'day' ou 'dusk' (crépuscule validé, aube à faire)
  usedActions?: number[] // lieux dont l'action « une fois par jour » est prise
  dials?: { id: number; kind: string; label: string; value: number; locationNumber: number | null }[]
}
export interface GameLocationInfo { number: number; name: string; image: string | null; symbols?: import('~/utils/locationSymbols').LocationSymbol[] }
export type BoardLinks = Record<number, Partial<Record<Direction, number>>>

const EVENTS = [
  'reconnected', 'board.updated', 'links.updated', 'reading.updated', 'campaign.updated',
  'character.created', 'character.updated', 'character.deleted',
  'menhir.updated', 'menhir.deleted', 'replacement.updated', 'replacement.deleted',
  'location.created', 'location.updated', 'location.deleted'
]

export function useBoardData(campaignId: Ref<number>) {
  const campaign = ref<BoardCampaign | null>(null)
  const gameLocations = ref<Record<number, GameLocationInfo>>({})
  const links = ref<BoardLinks>({})
  const loading = ref(true)
  const cardBleed = ref<number | undefined>(undefined) // réglage du jeu, modifiable dans l'administration
  const overlaps = ref<Overlaps>({}) // bande commune mesurée entre cartes voisines

  async function reload() {
    campaign.value = await $fetch<BoardCampaign>(`/api/campaigns/${campaignId.value}`)
    links.value = await $fetch<BoardLinks>('/api/game-links', { query: { game: campaign.value.game } })
  }

  // Créé dès le setup : onBeforeUnmount ne peut pas être enregistré après un await
  const sync = useCampaignSync(campaignId.value)
  onBeforeUnmount(() => sync.disconnect())

  onMounted(async () => {
    try {
      await reload()
      const rows = await $fetch<GameLocationInfo[]>('/api/game-locations', { query: { game: campaign.value!.game } })
      gameLocations.value = Object.fromEntries(rows.map(r => [r.number, r]))
      const settings = await $fetch<{ cardBleed: number; overlaps: Overlaps }>('/api/game-settings', { query: { game: campaign.value!.game } })
      cardBleed.value = settings.cardBleed
      overlaps.value = settings.overlaps ?? {}
    } catch (e: any) {
      if (e.statusCode === 404) await navigateTo('/')
      console.error('Erreur chargement du plateau:', e)
    } finally {
      loading.value = false
    }
    EVENTS.forEach(t => sync.on(t, () => reload().catch(e => console.error('Erreur rechargement:', e))))
    sync.connect()
  })

  return { campaign, gameLocations, links, loading, reload, cardBleed, overlaps }
}
