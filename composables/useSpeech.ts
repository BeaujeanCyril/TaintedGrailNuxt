// Lecture à voix haute par la voix de l'appareil (synthèse vocale du navigateur) : gratuite, rien ne
// passe par le serveur. La qualité dépend entièrement de la voix française que le navigateur propose.
// Sans voix française, pas de lecture du tout : un texte français dit par une voix anglaise est inécoutable.
// La voix et la vitesse choisies sont gardées sur l'appareil (localStorage) : les voix diffèrent d'un navigateur à l'autre.
export interface SpeechVoice { name: string; label: string }

export const SPEECH_RATES = [
  { value: 0.85, label: 'Lente' },
  { value: 1, label: 'Normale' },
  { value: 1.15, label: 'Rapide' }
]

const VOICE_KEY = 'tg-speech-voice'
const RATE_KEY = 'tg-speech-rate'
const REQS_KEY = 'tg-speech-reqs'
const AVAILABLE_KEY = 'tg-speech-available'
const REGIONS: Record<string, string> = { fr: 'France', ca: 'Canada', be: 'Belgique', ch: 'Suisse', lu: 'Luxembourg' }

function stored(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function store(key: string, value: string) {
  try { window.localStorage.setItem(key, value) } catch { /* stockage refusé : le choix vaut pour cette page seulement */ }
}

// « Microsoft Denise Online (Natural) - French (France) » -> « Denise (naturelle) · France »
function voiceLabel(v: SpeechSynthesisVoice): string {
  const region = REGIONS[v.lang.toLowerCase().replace('_', '-').split('-')[1] ?? ''] ?? ''
  const natural = /natural|neural|naturel/i.test(v.name)
  const short = v.name.replace(/^Microsoft\s+/i, '').replace(/\s*-\s*.*$/, '').replace(/\s*\((Natural|Neural)\)/i, '').replace(/\s+Online$/i, '').trim()
  return [short + (natural ? ' (naturelle)' : ''), region].filter(Boolean).join(' · ')
}

export function useSpeech(lang = 'fr-FR') {
  const supported = ref(false) // vrai seulement quand une voix française est disponible (connu après le montage)
  const speaking = ref(false)
  const voices = ref<SpeechVoice[]>([]) // voix françaises de cet appareil, les meilleures d'abord
  const voiceName = ref('') // nom de la voix retenue
  const rate = ref(1)
  const readReqs = ref(false) // dire aussi les prérequis des choix : coupé par défaut, ils sortent du récit
  const onlyAvailable = ref(true) // ne lire que les choix que les verdicts ne jugent pas impossibles : coché par défaut
  let available: SpeechSynthesisVoice[] = []
  let voice: SpeechSynthesisVoice | null = null
  let run = 0 // numéro de la lecture en cours : une file abandonnée ne doit plus rien changer
  let lastText = '' // pour relancer la lecture quand on change de voix ou de vitesse en cours de route

  function pickVoice() {
    // Les voix « naturelles » (neuronales, souvent en ligne) d'abord : ce sont les seules agréables à écouter.
    // Ensuite les voix Google, puis le reste ; à qualité égale, une voix de France.
    const score = (v: SpeechSynthesisVoice) =>
      (/natural|neural|naturel/i.test(v.name) ? 100 : 0) + (/online|en ligne/i.test(v.name) ? 20 : 0) + (/google/i.test(v.name) ? 10 : 0)
      + (/fr-fr/i.test(v.lang.replace('_', '-')) ? 5 : 0)
    const french = window.speechSynthesis.getVoices()
      .filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('fr'))
    // Les voix du Canada sont écartées (accent hors de propos pour ce jeu), sauf si l'appareil n'a qu'elles :
    // mieux vaut une voix canadienne que pas de lecture du tout.
    const notCanadian = french.filter(v => !v.lang.toLowerCase().replace('_', '-').startsWith('fr-ca'))
    available = (notCanadian.length ? notCanadian : french)
      .sort((a, b) => score(b) - score(a))
    voices.value = available.map(v => ({ name: v.name, label: voiceLabel(v) }))
    // la voix gardée sur cet appareil si elle existe encore, sinon la meilleure
    const kept = stored(VOICE_KEY)
    voice = available.find(v => v.name === kept) ?? available[0] ?? null
    voiceName.value = voice?.name ?? ''
    supported.value = !!voice
  }

  // Chrome sur Android coupe les énoncés trop longs : on lit phrase par phrase
  function sentences(text: string): string[] {
    const parts = text.replace(/\s+/g, ' ').match(/[^.!?…]+(?:[.!?…]+[\s»"”]*|$)/g) ?? []
    const out: string[] = []
    for (const p of parts.map(s => s.trim()).filter(Boolean)) {
      // une phrase très courte (« Non. ») est rattachée à la précédente, pour garder le rythme
      if (out.length && (p.length < 25 || out[out.length - 1].length < 25) && out[out.length - 1].length + p.length < 220) out[out.length - 1] += ' ' + p
      else out.push(p)
    }
    return out
  }

  function stop() {
    run++
    speaking.value = false
    if (import.meta.client && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  function speak(text: string) {
    if (!voice) pickVoice()
    if (!voice) return
    stop()
    const queue = sentences(text)
    if (!queue.length) return
    lastText = text
    const mine = ++run
    speaking.value = true
    queue.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence)
      u.lang = voice?.lang ?? lang
      u.voice = voice
      u.rate = rate.value
      const done = () => { if (mine === run && i === queue.length - 1) speaking.value = false }
      u.onend = done
      u.onerror = () => { if (mine === run) speaking.value = false }
      window.speechSynthesis.speak(u)
    })
  }

  // Changer de voix ou de vitesse pendant une lecture la relance depuis le début : pratique pour comparer
  function restartIfSpeaking() {
    if (speaking.value && lastText) speak(lastText)
  }
  function setVoice(name: string) {
    const found = available.find(v => v.name === name)
    if (!found) return
    voice = found
    voiceName.value = found.name
    store(VOICE_KEY, found.name)
    restartIfSpeaking()
  }
  function setReadReqs(value: boolean) {
    readReqs.value = value
    store(REQS_KEY, value ? '1' : '0')
  }
  function setOnlyAvailable(value: boolean) {
    onlyAvailable.value = value
    store(AVAILABLE_KEY, value ? '1' : '0')
  }
  function setRate(value: number) {
    if (!SPEECH_RATES.some(r => r.value === value)) return
    rate.value = value
    store(RATE_KEY, String(value))
    restartIfSpeaking()
  }

  onMounted(() => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
    const keptRate = Number(stored(RATE_KEY))
    if (SPEECH_RATES.some(r => r.value === keptRate)) rate.value = keptRate
    readReqs.value = stored(REQS_KEY) === '1'
    onlyAvailable.value = stored(AVAILABLE_KEY) !== '0'
    pickVoice()
    // les voix arrivent souvent après coup
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
  })
  onBeforeUnmount(() => {
    if (!import.meta.client || !('speechSynthesis' in window)) return
    window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice)
    stop()
  })

  return { supported, speaking, voices, voiceName, rate, readReqs, onlyAvailable, speak, stop, setVoice, setRate, setReadReqs, setOnlyAvailable }
}
