import { hasAccess, sitePassword } from '~/server/utils/access'

// État de l'accès pour le navigateur : faut-il un mot de passe, et l'a-t-on déjà
export default defineEventHandler((event) => {
  return { required: !!sitePassword(), granted: hasAccess(getHeader(event, 'cookie')) }
})
