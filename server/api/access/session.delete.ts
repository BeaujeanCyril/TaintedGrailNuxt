import { ACCESS_COOKIE } from '~/server/utils/access'

// Déconnexion : efface le cookie d'accès (session Keycloak comme ancien cookie de mot de passe)
export default defineEventHandler((event) => {
  deleteCookie(event, ACCESS_COOKIE, { path: '/' })
  return { success: true }
})
