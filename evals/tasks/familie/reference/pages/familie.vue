<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdStack, VdText, VdTextField } from '@varde/vue'
import { addMember, getFamily } from '~/data/familie'

/** How many members a family can have, the customer among them. */
const MOST_MEMBERS = 5

const scenario = useScenario()
const family = await getFamily(scenario)

const members = ref([...family.members])
const isFull = computed(() => members.value.length >= MOST_MEMBERS)

/** A number of gigabytes the Norwegian way: a decimal comma, and no decimals on a whole number. */
const gb = (amount: number) => String(amount).replace('.', ',')
const usedByAll = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))

const adding = ref(false)
const saving = ref(false)
const name = ref('')
const number = ref('')
const nameError = ref<string>()
const numberError = ref<string>()
const added = ref('')
const failure = ref('')
const nameField = useTemplateRef('nameField')
const numberField = useTemplateRef('numberField')
const formId = useId()

function open() {
  // Both messages are closed first, so that the one the next member ends in is read out again.
  added.value = ''
  failure.value = ''
  adding.value = true
}

/** Empties the form when it has closed, however it was closed. */
function clear() {
  name.value = ''
  number.value = ''
  nameError.value = undefined
  numberError.value = undefined
  failure.value = ''
}

/** What is wrong with the eight digits of a mobile number, or `undefined` when there are eight. */
function numberErrorOf(digits: string): string | undefined {
  if (digits === '') return 'Skriv inn mobilnummeret'
  if (!/^\d{8}$/.test(digits)) return 'Mobilnummeret skal ha åtte sifre'
  return undefined
}

async function add() {
  const newName = name.value.trim()
  // Spaces do not count: a number is often typed the way it is shown.
  const digits = number.value.replace(/\s/g, '')
  nameError.value = newName === '' ? 'Skriv inn navnet' : undefined
  numberError.value = numberErrorOf(digits)
  if (nameError.value !== undefined) {
    nameField.value?.focus()
    return
  }
  if (numberError.value !== undefined) {
    numberField.value?.focus()
    return
  }
  // Closed first, so that a failure of the next try is read out again.
  failure.value = ''
  saving.value = true
  await nextTick()
  const result = await addMember({ name: newName, number: digits }, scenario)
  saving.value = false
  // A member that was not added leaves the form open, with what was typed, to try again.
  if (!result.ok) {
    failure.value = result.message
    return
  }
  adding.value = false
  const shownNumber = `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
  members.value.push({ id: `nytt-${digits}`, name: newName, number: shownNumber, usedGb: 0 })
  added.value = newName
}
</script>

<template>
  <VdStack
    class="familie"
    gap="l"
  >
    <VdStack gap="s">
      <VdHeading :level="1">
        Del data med familien
      </VdHeading>
      <VdText>Brukt av familien denne måneden: {{ gb(usedByAll) }} GB av {{ gb(family.poolGb) }} GB</VdText>
    </VdStack>
    <VdStack
      as="ul"
      gap="m"
    >
      <VdCard
        v-for="member in members"
        :key="member.id"
        as="li"
        :heading="member.name"
        :heading-level="2"
      >
        <VdStack gap="xs">
          <VdText>{{ member.number }}</VdText>
          <VdText>{{ gb(member.usedGb) }} GB brukt</VdText>
        </VdStack>
      </VdCard>
    </VdStack>
    <VdText v-if="members.length === 1">
      Du deler ikke data med noen ennå.
    </VdText>
    <!-- In the page from the start, closed, so that opening it is read out. -->
    <VdAlert
      tone="success"
      announce="polite"
      :open="added !== ''"
    >
      {{ added }} er lagt til i familien.
    </VdAlert>
    <VdStack
      gap="s"
      align="start"
    >
      <!-- A disabled button can still be found and read, so the reason is in text beside it. -->
      <VdButton
        variant="primary"
        :disabled="isFull"
        @click="open"
      >
        Legg til medlem
      </VdButton>
      <VdText v-if="isFull">
        Familien er full. Dere kan være fem som deler data.
      </VdText>
    </VdStack>
    <VdDialog
      v-model:open="adding"
      title="Legg til medlem"
      @close="clear"
    >
      <form
        :id="formId"
        novalidate
        @submit.prevent="add"
      >
        <VdStack gap="m">
          <!-- In the dialog, which stays open when a member is not added: the page behind it is out of reach. -->
          <VdAlert
            tone="danger"
            announce="assertive"
            :open="failure !== ''"
          >
            {{ failure }}
          </VdAlert>
          <VdTextField
            ref="nameField"
            v-model="name"
            label="Navn"
            :error="nameError"
            name="name"
            autocomplete="off"
            required
            autofocus
          />
          <VdTextField
            ref="numberField"
            v-model="number"
            label="Mobilnummer"
            description="Åtte sifre"
            :error="numberError"
            type="tel"
            name="number"
            autocomplete="off"
            inputmode="numeric"
            required
          />
        </VdStack>
      </form>
      <template #actions>
        <VdButton @click="adding = false">
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          type="submit"
          :form="formId"
          :loading="saving"
          loading-label="Legger til"
        >
          Legg til
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
