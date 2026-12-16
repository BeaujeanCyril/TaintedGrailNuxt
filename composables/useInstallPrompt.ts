// Installation de l'appli sur l'écran d'accueil (PWA). Ce n'est pas un .apk : c'est le navigateur qui installe.
// - Chrome / Edge envoient `beforeinstallprompt` : on garde l'événement et on ouvre l'invite au clic.
// - Firefox Android n'a pas cet événement : on explique les étapes du menu du navigateur.
// - Une fois installée (affichage plein écran/autonome) ou après `appinstalled`, plus rien n'est proposé.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export type InstallBrowser = 'firefox' | 'chrome' | 'edge' | 'samsung' | 'safari' | 'other'

export function detectInstallBrowser(ua: string): InstallBrowser {
  if (/Edg(A|iOS)?\//.test(ua)) return 'edge'
  if (/SamsungBrowser/i.test(ua)) return 'samsung'
  if (/Firefox|FxiOS/i.test(ua)) return 'firefox'
  if (/Chrome|CriOS/i.test(ua)) return 'chrome'
  if (/Safari/i.test(ua)) return 'safari'
  return 'other'
}

export function installSteps(browser: InstallBrowser): string[] {
  switch (browser) {
    case 'firefox':
      return ['Ouvrez le menu ⋮ de Firefox (en haut à droite, ou en bas selon votre réglage).', 'Touchez « Installer » (ou « Ajouter à l\'écran d\'accueil »).', 'Confirmez, puis ouvrez l\'appli depuis la nouvelle icône : elle s\'ouvre en plein écran.']
    case 'chrome':
    case 'edge':
    case 'samsung':
      return ['Ouvrez le menu ⋮ du navigateur.', 'Touchez « Installer l\'application » (ou « Ajouter à l\'écran d\'accueil »).', 'Confirmez, puis ouvrez l\'appli depuis la nouvelle icône.']
    case 'safari':
      return ['Touchez le bouton Partager.', 'Choisissez « Sur l\'écran d\'accueil ».', 'Confirmez, puis ouvrez l\'appli depuis la nouvelle icône.']
    default:
      return ['Ouvrez le menu de votre navigateur.', 'Cherchez « Installer » ou « Ajouter à l\'écran d\'accueil ».', 'Confirmez, puis ouvrez l\'appli depuis la nouvelle icône.']
  }
}

// L'événement est unique pour la page : partagé entre les composants
let deferred: InstallEvent | null = null

export function useInstallPrompt() {
  const installed = ref(false)
  const canPrompt = ref(!!deferred)
  const browser = ref<InstallBrowser>('other')

  const standalone = () =>
    ['standalone', 'fullscreen', 'minimal-ui'].some(m => window.matchMedia(`(display-mode: ${m})`).matches)
    || (navigator as Navigator & { standalone?: boolean }).standalone === true

  const onBefore = (e: Event) => { e.preventDefault(); deferred = e as InstallEvent; canPrompt.value = true }
  const onInstalled = () => { installed.value = true; deferred = null; canPrompt.value = false }

  onMounted(() => {
    browser.value = detectInstallBrowser(navigator.userAgent)
    installed.value = standalone()
    window.addEventListener('beforeinstallprompt', onBefore)
    window.addEventListener('appinstalled', onInstalled)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('beforeinstallprompt', onBefore)
    window.removeEventListener('appinstalled', onInstalled)
  })

  // Invite native si le navigateur en a une ; renvoie false sinon (le composant montre alors les étapes)
  async function promptInstall(): Promise<boolean> {
    if (!deferred) return false
    const ev = deferred
    deferred = null
    canPrompt.value = false
    try {
      await ev.prompt()
      const choice = await ev.userChoice
      if (choice.outcome === 'accepted') installed.value = true
    } catch {}
    return true
  }

  return { installed, canPrompt, browser, steps: computed(() => installSteps(browser.value)), promptInstall }
}
