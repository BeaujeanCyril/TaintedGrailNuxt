import { saveRoster } from '~/server/utils/roster'
import { cleanRoster } from '~/utils/roster'

// Enregistre les plateaux et les personnages : { supports: { id: {…} }, characters: { nom: {…} } }.
// Un objet vide rend les valeurs d'origine.
export default defineEventHandler(async (event) => {
  let roster
  try {
    roster = cleanRoster(await readBody(event))
  } catch (e: any) {
    throw createError({ statusCode: 400, statusMessage: e.message })
  }
  return saveRoster(roster)
})
