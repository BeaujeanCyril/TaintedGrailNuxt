<script setup lang="ts">
// Ligne de verdict sous un choix : ✓ possible, ○ impossible pour l'instant, ? à vérifier, avec la raison en toutes lettres.
// Le texte du jeu reste affiché tel quel au-dessus ; cette ligne s'y ajoute. Jamais la couleur seule : le signe, le mot
// et le type de trait (plein, tirets, pointillés) disent la même chose. Rien ici ne bloque ni ne masque un choix.
import { VERDICT_WORDS, type Judgement, type JudgementState } from '~/utils/verdicts'

const props = defineProps<{ judgement: Judgement }>()
const head = computed(() => VERDICT_WORDS[props.judgement.state])
const first = computed(() => props.judgement.lines[0]?.text ?? '')
const more = computed(() => props.judgement.lines.length - 1)
const sign = (s: JudgementState) => VERDICT_WORDS[s].sign
const tone: Record<JudgementState, string> = {
  ok: 'border-solid border-emerald-400 text-emerald-100 bg-emerald-950/40',
  ko: 'border-dashed border-stone-300 text-stone-100 bg-stone-900/60',
  unknown: 'border-dotted border-amber-300 text-amber-50 bg-black/30'
}
</script>

<template>
  <div class="verdict mt-1 rounded border-2 px-2 py-1 text-sm leading-snug" :class="tone[judgement.state]" :data-verdict="judgement.state">
    <p v-if="more <= 0">
      <span class="font-bold">{{ head.sign }} {{ head.word }}</span>
      <span v-if="first"> : {{ first }}</span>
    </p>
    <details v-else>
      <summary class="min-h-[44px] flex items-center cursor-pointer">
        <span><span class="font-bold">{{ head.sign }} {{ head.word }}</span> : {{ first }} <span class="text-stone-300">(+ {{ more }} autre{{ more > 1 ? 's' : '' }} condition{{ more > 1 ? 's' : '' }})</span></span>
      </summary>
      <ul class="mt-1 space-y-1 pb-1">
        <li v-for="(line, i) in judgement.lines" :key="i"><span class="font-bold">{{ sign(line.state) }}</span> {{ line.text }}</li>
      </ul>
    </details>
  </div>
</template>
