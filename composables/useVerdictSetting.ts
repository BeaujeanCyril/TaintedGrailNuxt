// Réglage « afficher les verdicts des choix » (utils/verdicts.ts) : par appareil, comme la voix et la vitesse,
// car c'est une préférence de lecture et non une règle de la campagne. Allumé par défaut.
const KEY = 'tg-verdicts'

export function useVerdictSetting() {
  const on = useState<boolean>('tg-verdicts-on', () => true)
  function set(value: boolean) {
    on.value = value
    try { window.localStorage.setItem(KEY, value ? '1' : '0') } catch { /* stockage refusé : le choix vaut pour cette page seulement */ }
  }
  onMounted(() => {
    try {
      const stored = window.localStorage.getItem(KEY)
      if (stored !== null) on.value = stored === '1'
    } catch { /* stockage refusé */ }
  })
  return { on, set }
}
