// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  // Couche commune des modules : session par cookie (Keycloak), garde sur /api, /content et /_ws.
  extends: ['cyrion-core'],
  compatibilityDate: '2025-01-07',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss'],
  nitro: {
    experimental: {
      websocket: true
    }
  },
  runtimeConfig: {
    // Les images du jeu (/content) sont chargees par des balises <img> : elles ne peuvent
    // porter qu'un cookie, d'ou la session par cookie plutot que le jeton.
    cyrion: { publicRoutes: [], protectedPrefixes: ['/api/', '/content/'], ownerParams: [] },
    public: { cyrion: { app: 'taintedgrail', sessionMode: true } }
  },
  app: {
    head: {
      title: 'Tainted Grail - Locations',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Gestion des lieux pour Tainted Grail' },
        { name: 'theme-color', content: '#1c1917' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Tainted Grail' }
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', type: 'image/png', href: '/icon-192.png', sizes: '192x192' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ]
    }
  }
})
