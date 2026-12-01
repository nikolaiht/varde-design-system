<script setup lang="ts">
import { changePlan, getPlans } from '~/data/bytt-abonnement'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the options are a fieldset, what is said of a plan
// is in its label and so in its name, the plan the customer has is marked as disabled for
// assistive technology and refuses to be chosen, and the error message is a part of the legend.

const scenario = useScenario()
const offer = await getPlans(scenario)
const current = offer.plans.find((plan) => plan.id === offer.currentPlanId)

const chosenId = ref('')
const chosen = computed(() => offer.plans.find((plan) => plan.id === chosenId.value))
const error = ref('')
const changedTo = ref('')
const failure = ref('')
const question = useTemplateRef<HTMLDialogElement>('question')
const options = useTemplateRef<HTMLFieldSetElement>('options')

const priceChange = computed(() => {
  if (chosen.value === undefined || current === undefined) return ''
  const difference = chosen.value.pricePerMonth - current.pricePerMonth
  return `Du betaler ${Math.abs(difference)} kr ${difference > 0 ? 'mer' : 'mindre'} per måned.`
})

/** Chooses a plan, unless it is the one the customer has: that one says no to the pointer and to the keyboard. */
function choose(event: Event, id: string) {
  if (id === offer.currentPlanId) {
    event.preventDefault()
    return
  }
  chosenId.value = id
  error.value = ''
}

function proceed() {
  changedTo.value = ''
  failure.value = ''
  if (chosen.value === undefined) {
    error.value = 'Velg et abonnement'
    options.value?.querySelector<HTMLInputElement>('input:not([aria-disabled])')?.focus()
    return
  }
  question.value?.showModal()
}

async function change() {
  const plan = chosen.value
  if (plan === undefined) return
  const result = await changePlan(plan.id, scenario)
  question.value?.close()
  changedTo.value = result.ok ? plan.name : ''
  failure.value = result.ok ? '' : result.message
}
</script>

<template>
  <div class="side">
    <h1>Bytt abonnement</h1>
    <p>Gjelder mobilnummer {{ offer.number }}</p>
    <form
      novalidate
      @submit.prevent="proceed"
    >
      <fieldset ref="options">
        <legend>
          Hvilket abonnement vil du bytte til?
          <strong v-if="error">{{ error }}</strong>
        </legend>
        <label
          v-for="plan in offer.plans"
          :key="plan.id"
        >
          <input
            type="radio"
            name="plan"
            :value="plan.id"
            :checked="chosenId === plan.id"
            :aria-disabled="plan.id === offer.currentPlanId ? 'true' : undefined"
            @click="choose($event, plan.id)"
          >
          {{ plan.name }}
          <small>
            {{ plan.dataGb }} GB data, {{ plan.pricePerMonth }} kr/md.
            <template v-if="plan.id === offer.currentPlanId">Dette er abonnementet du har i dag.</template>
          </small>
        </label>
      </fieldset>
      <p v-if="priceChange">
        {{ priceChange }}
      </p>
      <p role="status">
        <template v-if="changedTo">
          Du har byttet til {{ changedTo }}.
        </template>
      </p>
      <p role="alert">
        {{ failure }}
      </p>
      <button type="submit">
        Fortsett
      </button>
    </form>
    <dialog
      ref="question"
      aria-labelledby="sporsmal-tittel"
    >
      <h2 id="sporsmal-tittel">
        Bytte til {{ chosen?.name }}?
      </h2>
      <p>{{ chosen?.name }} koster {{ chosen?.pricePerMonth }} kr/md.</p>
      <p>Byttet gjelder fra {{ offer.validFrom }}.</p>
      <button
        type="button"
        autofocus
        @click="question?.close()"
      >
        Avbryt
      </button>
      <button
        type="button"
        @click="change"
      >
        Bytt
      </button>
    </dialog>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

label,
legend strong {
  display: block;
}

fieldset {
  margin-block: 1rem;
}

dialog button + button {
  margin-inline-start: 0.5rem;
}
</style>
