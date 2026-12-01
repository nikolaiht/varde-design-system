<script setup lang="ts">
import { cancelSubscription, getCancellation } from '~/data/si-opp'
import type { Reason } from '~/data/si-opp'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the reasons are a fieldset, the error is tied to
// the first reason, the question is the browser's own dialog, and the failure is told by moving
// keyboard focus to it, with no live region.

const scenario = useScenario()
const cancellation = await getCancellation(scenario)

const REASONS: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<Reason>()
const error = ref('')
const cancelled = ref(false)
const failure = ref('')
const question = useTemplateRef<HTMLDialogElement>('question')
const reasons = useTemplateRef<HTMLFieldSetElement>('reasons')
const receipt = useTemplateRef<HTMLHeadingElement>('receipt')
const failed = useTemplateRef<HTMLParagraphElement>('failed')

watch(reason, () => {
  error.value = ''
})

function proceed() {
  failure.value = ''
  if (reason.value === undefined) {
    error.value = 'Velg en grunn'
    reasons.value?.querySelector('input')?.focus()
    return
  }
  question.value?.showModal()
}

async function cancel() {
  if (reason.value === undefined) return
  const result = await cancelSubscription(reason.value, scenario)
  question.value?.close()
  if (!result.ok) {
    failure.value = result.message
    await nextTick()
    failed.value?.focus()
    return
  }
  cancelled.value = true
  await nextTick()
  receipt.value?.focus()
}
</script>

<template>
  <div class="side">
    <h1>Si opp abonnement</h1>
    <p>{{ cancellation.subscription }}, {{ cancellation.number }}</p>
    <div v-if="cancelled">
      <h2
        ref="receipt"
        tabindex="-1"
      >
        Abonnementet er sagt opp
      </h2>
      <p>{{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.</p>
    </div>
    <template v-else>
      <div class="advarsel">
        <p><strong>Du mister mobilnummeret {{ cancellation.number }}</strong></p>
        <p>Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.</p>
      </div>
      <form
        novalidate
        @submit.prevent="proceed"
      >
        <fieldset ref="reasons">
          <legend>Hvorfor vil du si opp? (må velges)</legend>
          <div
            v-for="(option, index) in REASONS"
            :key="option.value"
          >
            <input
              :id="`grunn-${option.value}`"
              v-model="reason"
              type="radio"
              name="reason"
              :value="option.value"
              :aria-describedby="error && index === 0 ? 'grunn-feil' : undefined"
            >
            <label :for="`grunn-${option.value}`">{{ option.label }}</label>
          </div>
          <p
            v-if="error"
            id="grunn-feil"
          >
            {{ error }}
          </p>
        </fieldset>
        <p
          v-if="failure"
          ref="failed"
          tabindex="-1"
        >
          {{ failure }}
        </p>
        <button type="submit">
          Gå videre
        </button>
      </form>
    </template>
    <dialog
      ref="question"
      aria-labelledby="sporsmal-tittel"
    >
      <h2 id="sporsmal-tittel">
        Si opp abonnementet?
      </h2>
      <p>Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}. Det kan ikke angres etter den datoen.</p>
      <button
        type="button"
        autofocus
        @click="question?.close()"
      >
        Behold abonnementet
      </button>
      <button
        type="button"
        @click="cancel"
      >
        Si opp abonnementet
      </button>
    </dialog>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

.advarsel {
  padding-inline: 1rem;
  border: 2px solid currentcolor;
}

fieldset {
  margin-block: 1rem;
}

dialog button + button {
  margin-inline-start: 0.5rem;
}
</style>
