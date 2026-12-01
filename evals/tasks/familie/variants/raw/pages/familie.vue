<script setup lang="ts">
import { addMember, getFamily } from '~/data/familie'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the members are the rows of a table, the form
// stands in the page, one error is tied to its field as an error message and the other is a
// part of the label, the usage of the family is a name and a value in two elements, and with
// five members the button is left out.

const MOST_MEMBERS = 5

const scenario = useScenario()
const family = await getFamily(scenario)

const members = ref([...family.members])
const gb = (amount: number) => amount.toLocaleString('nb-NO')
const usedByAll = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))

const adding = ref(false)
const name = ref('')
const number = ref('')
const nameError = ref('')
const numberError = ref('')
const message = ref('')
const addButton = useTemplateRef<HTMLButtonElement>('addButton')
const nameField = useTemplateRef<HTMLInputElement>('nameField')
const numberField = useTemplateRef<HTMLInputElement>('numberField')

async function open() {
  message.value = ''
  adding.value = true
  await nextTick()
  nameField.value?.focus()
}

/** Takes the form away, empty for the next time, and puts focus back on the button that opened it. */
async function close() {
  adding.value = false
  name.value = ''
  number.value = ''
  nameError.value = ''
  numberError.value = ''
  await nextTick()
  addButton.value?.focus()
}

async function add() {
  const newName = name.value.trim()
  const digits = number.value.replace(/\s/g, '')
  nameError.value = newName === '' ? 'Skriv inn navnet' : ''
  numberError.value = digits === '' ? 'Skriv inn mobilnummeret' : /^\d{8}$/.test(digits) ? '' : 'Mobilnummeret skal ha åtte sifre'
  if (nameError.value !== '') {
    nameField.value?.focus()
    return
  }
  if (numberError.value !== '') {
    numberField.value?.focus()
    return
  }
  const result = await addMember({ name: newName, number: digits }, scenario)
  if (!result.ok) {
    message.value = result.message
    return
  }
  members.value.push({ id: `nytt-${digits}`, name: newName, number: `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`, usedGb: 0 })
  await close()
  message.value = `${newName} er lagt til i familien.`
}
</script>

<template>
  <div class="side">
    <h1>Del data med familien</h1>
    <dl>
      <dt>Brukt av familien denne måneden</dt>
      <dd>{{ gb(usedByAll) }}&nbsp;GB av {{ gb(family.poolGb) }}&nbsp;GB</dd>
    </dl>
    <table>
      <caption>Medlemmer</caption>
      <thead>
        <tr>
          <th scope="col">
            Navn
          </th>
          <th scope="col">
            Mobilnummer
          </th>
          <th scope="col">
            Forbruk
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="member in members"
          :key="member.id"
        >
          <th scope="row">
            {{ member.name }}
          </th>
          <td>{{ member.number }}</td>
          <td>{{ gb(member.usedGb) }}&nbsp;GB brukt</td>
        </tr>
      </tbody>
    </table>
    <p v-if="members.length === 1">
      Du deler ikke data med noen ennå.
    </p>
    <p aria-live="polite">
      {{ message }}
    </p>
    <p v-if="members.length >= MOST_MEMBERS">
      Familien er full. Dere kan være fem som deler data.
    </p>
    <p v-else>
      <button
        ref="addButton"
        type="button"
        @click="open"
      >
        Legg til medlem
      </button>
    </p>
    <form
      v-if="adding"
      aria-labelledby="skjema-tittel"
      novalidate
      @submit.prevent="add"
    >
      <h2 id="skjema-tittel">
        Legg til medlem
      </h2>
      <p>
        <label for="navn">Navn</label>
        <input
          id="navn"
          ref="nameField"
          v-model="name"
          name="name"
          autocomplete="off"
          :aria-invalid="nameError ? 'true' : undefined"
          :aria-errormessage="nameError ? 'navn-feil' : undefined"
        >
        <span
          v-if="nameError"
          id="navn-feil"
        >{{ nameError }}</span>
      </p>
      <p>
        <label for="nummer">
          Mobilnummer
          <strong v-if="numberError">{{ numberError }}</strong>
        </label>
        <input
          id="nummer"
          ref="numberField"
          v-model="number"
          type="tel"
          name="number"
          autocomplete="off"
          aria-describedby="nummer-forklaring"
          :aria-invalid="numberError ? 'true' : undefined"
        >
        <span id="nummer-forklaring">Åtte sifre</span>
      </p>
      <button type="submit">
        Legg til
      </button>
      <button
        type="button"
        @click="close"
      >
        Avbryt
      </button>
    </form>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

th,
td {
  padding: 0.25rem 1rem 0.25rem 0;
  text-align: start;
}

label,
label strong,
form span {
  display: block;
}

form button + button {
  margin-inline-start: 0.5rem;
}
</style>
