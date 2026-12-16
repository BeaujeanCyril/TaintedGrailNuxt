import { accessRequired, hasAccess, sessionFromCookie } from '~/server/utils/access'

// État de l'accès pour le navigateur : faut-il s'identifier, l'est-on déjà, et sous quel prénom
export default defineEventHandler((event) => {
  const cookie = getHeader(event, 'cookie')
  const session = sessionFromCookie(cookie)
  return { required: accessRequired(), granted: hasAccess(cookie), name: session?.name || null }
})
