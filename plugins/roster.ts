// Les pages lisent les plateaux et les personnages dans utils/games.ts : on y pose, avant tout
// affichage, les valeurs réglées dans l'administration. Sans accès (pas encore connecté), on garde
// les valeurs d'origine et on réessaie à la navigation suivante.
import { applyRoster, type Roster } from '~/utils/roster'

export default defineNuxtPlugin(async () => {
  const roster = useState<Roster | null>('roster', () => null)
  const load = async () => {
    try {
      roster.value = await (import.meta.server ? useRequestFetch() : $fetch)<Roster>('/api/roster')
    } catch {
      roster.value = null
    }
    if (roster.value) applyRoster(roster.value)
  }
  if (roster.value) applyRoster(roster.value)
  else await load()
  if (import.meta.client) {
    useRouter().afterEach(() => { if (!roster.value) load() })
  }
  return { provide: { reloadRoster: load } }
})
