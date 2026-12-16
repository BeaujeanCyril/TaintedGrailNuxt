// Lecture à voix haute par la voix de l'appareil (synthèse vocale du navigateur) : gratuite, rien ne
// passe par le serveur. La qualité dépend de la voix française installée sur la tablette.
export function useSpeech(lang = 'fr-FR') {
  const supported = ref(false) // connu seulement côté navigateur, après le montage
  const speaking = ref(false)
  let voice: SpeechSynthesisVoice | null = null
  let run = 0 // numéro de la lecture en cours : une file abandonnée ne doit plus rien changer

  function pickVoice() {
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().replace('_', '-').startsWith('fr'))
    // de préférence une voix de France, et une voix installée plutôt qu'une voix en ligne
    voice = voices.find(v => /fr-fr/i.test(v.lang.replace('_', '-')) && v.localService)
      ?? voices.find(v => /fr-fr/i.test(v.lang.replace('_', '-')))
      ?? voices[0] ?? null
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
    if (!supported.value) return
    stop()
    const queue = sentences(text)
    if (!queue.length) return
    if (!voice) pickVoice()
    const mine = ++run
    speaking.value = true
    queue.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence)
      u.lang = voice?.lang ?? lang
      if (voice) u.voice = voice
      const done = () => { if (mine === run && i === queue.length - 1) speaking.value = false }
      u.onend = done
      u.onerror = () => { if (mine === run) speaking.value = false }
      window.speechSynthesis.speak(u)
    })
  }

  onMounted(() => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
    supported.value = true
    pickVoice()
    // les voix arrivent souvent après coup
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
  })
  onBeforeUnmount(() => {
    if (!supported.value) return
    window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice)
    stop()
  })

  return { supported, speaking, speak, stop }
}
