// Lecture à voix haute par la voix de l'appareil (synthèse vocale du navigateur) : gratuite, rien ne
// passe par le serveur. La qualité dépend entièrement de la voix française que le navigateur propose.
// Sans voix française, pas de lecture du tout : un texte français dit par une voix anglaise est inécoutable.
export function useSpeech(lang = 'fr-FR') {
  const supported = ref(false) // vrai seulement quand une voix française est disponible (connu après le montage)
  const speaking = ref(false)
  const voiceName = ref('') // nom de la voix retenue, montré à l'écran pour savoir ce qu'on écoute
  let voice: SpeechSynthesisVoice | null = null
  let run = 0 // numéro de la lecture en cours : une file abandonnée ne doit plus rien changer

  function pickVoice() {
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('fr'))
    // Les voix « naturelles » (neuronales, souvent en ligne) d'abord : ce sont les seules agréables à écouter.
    // Ensuite les voix Google, puis le reste ; à qualité égale, une voix de France.
    const score = (v: SpeechSynthesisVoice) =>
      (/natural|neural|naturel/i.test(v.name) ? 100 : 0) + (/online|en ligne/i.test(v.name) ? 20 : 0) + (/google/i.test(v.name) ? 10 : 0)
      + (/fr-fr/i.test(v.lang.replace('_', '-')) ? 5 : 0)
    voice = voices.sort((a, b) => score(b) - score(a))[0] ?? null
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
    const mine = ++run
    speaking.value = true
    queue.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence)
      u.lang = voice?.lang ?? lang
      u.voice = voice
      const done = () => { if (mine === run && i === queue.length - 1) speaking.value = false }
      u.onend = done
      u.onerror = () => { if (mine === run) speaking.value = false }
      window.speechSynthesis.speak(u)
    })
  }

  onMounted(() => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
    pickVoice()
    // les voix arrivent souvent après coup
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
  })
  onBeforeUnmount(() => {
    if (!import.meta.client || !('speechSynthesis' in window)) return
    window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice)
    stop()
  })

  return { supported, speaking, voiceName, speak, stop }
}
