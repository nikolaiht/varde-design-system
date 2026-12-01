<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText, VdTextField } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { addMember, getFamily, type Member } from '~/data/familie'

const MAX_MEMBERS = 5

const scenario = useScenario()
const family = await getFamily(scenario)
const poolGb = family.poolGb
const members = ref<Member[]>(family.members)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
function gb(value: number): string {
  return gbFormat.format(value)
}

const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length <= 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

// The form
const formOpen = ref(false)
const name = ref('')
const number = ref('')
const nameError = ref<string | undefined>()
const numberError = ref<string | undefined>()
const saving = ref(false)

const addButton = useTemplateRef<InstanceType<typeof VdButton>>('addButton')
const nameField = useTemplateRef<InstanceType<typeof VdTextField>>('nameField')
const numberField = useTemplateRef<InstanceType<typeof VdTextField>>('numberField')

// Feedback after an action
const result = ref<{ tone: 'success' | 'danger'; message: string } | null>(null)

async function showResult(tone: 'success' | 'danger', message: string): Promise<void> {
  // Close first, so that the same kind of message is announced again when it is put back.
  result.value = null
  await nextTick()
  result.value = { tone, message }
}

async function openForm(): Promise<void> {
  if (isFull.value) return
  if (!formOpen.value) {
    name.value = ''
    number.value = ''
    nameError.value = undefined
    numberError.value = undefined
    formOpen.value = true
  }
  result.value = null
  await nextTick()
  nameField.value?.focus()
}

async function closeForm(): Promise<void> {
  formOpen.value = false
  await nextTick()
  addButton.value?.focus()
}

function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

async function submit(): Promise<void> {
  if (saving.value) return
  const trimmedName = name.value.trim()
  const digits = number.value.replace(/\s/g, '')

  nameError.value = trimmedName ? undefined : 'Skriv inn navnet'
  if (!digits) {
    numberError.value = 'Skriv inn mobilnummeret'
  } else if (!/^\d{8}$/.test(digits)) {
    numberError.value = 'Mobilnummeret skal ha åtte sifre'
  } else {
    numberError.value = undefined
  }

  if (nameError.value) {
    nameField.value?.focus()
    return
  }
  if (numberError.value) {
    numberField.value?.focus()
    return
  }

  saving.value = true
  try {
    const response = await addMember({ name: trimmedName, number: digits }, scenario)
    if (!response.ok) {
      await showResult('danger', response.message)
      return
    }
    members.value.push({
      id: `ny-${Date.now()}`,
      name: trimmedName,
      number: formatNumber(digits),
      usedGb: 0,
    })
    await closeForm()
    await showResult('success', `${trimmedName} er lagt til i familien.`)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="familie">
    <VdStack gap="xl">
      <VdStack gap="s">
        <VdHeading :level="1">
          Del data med familien
        </VdHeading>
        <VdText size="l">
          Brukt av familien denne måneden: {{ gb(usedGb) }} GB av {{ gb(poolGb) }} GB
        </VdText>
      </VdStack>

      <VdStack gap="m">
        <VdStack
          as="ul"
          gap="s"
        >
          <VdCard
            v-for="member in members"
            :key="member.id"
            as="li"
          >
            <VdStack gap="2xs">
              <VdText weight="bold">
                {{ member.name }}
              </VdText>
              <VdText>{{ member.number }}</VdText>
              <VdText tone="subtle">
                {{ gb(member.usedGb) }} GB brukt
              </VdText>
            </VdStack>
          </VdCard>
        </VdStack>

        <VdText v-if="isAlone">
          Du deler ikke data med noen ennå.
        </VdText>
      </VdStack>

      <VdStack gap="m">
        <VdAlert
          tone="success"
          announce="polite"
          :open="result?.tone === 'success'"
        >
          {{ result?.tone === 'success' ? result.message : '' }}
        </VdAlert>
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="result?.tone === 'danger'"
        >
          {{ result?.tone === 'danger' ? result.message : '' }}
        </VdAlert>

        <VdStack
          gap="s"
          align="start"
        >
          <VdButton
            ref="addButton"
            variant="secondary"
            :disabled="isFull"
            :aria-describedby="isFull ? 'familie-full' : undefined"
            @click="openForm"
          >
            Legg til medlem
          </VdButton>
          <VdText
            v-if="isFull"
            id="familie-full"
          >
            Familien er full. Dere kan være fem som deler data.
          </VdText>
        </VdStack>

        <VdCard
          v-if="formOpen"
          as="section"
          heading="Legg til medlem"
          :heading-level="2"
        >
          <form
            novalidate
            aria-label="Legg til medlem"
            @submit.prevent="submit"
          >
            <VdStack gap="l">
              <VdTextField
                ref="nameField"
                v-model="name"
                label="Navn"
                name="name"
                autocomplete="off"
                :error="nameError"
              />
              <VdTextField
                ref="numberField"
                v-model="number"
                label="Mobilnummer"
                description="Åtte sifre"
                type="tel"
                name="number"
                autocomplete="off"
                inputmode="numeric"
                :error="numberError"
              />
              <VdStack
                direction="horizontal"
                gap="m"
                wrap
              >
                <VdButton
                  type="submit"
                  variant="primary"
                  :loading="saving"
                  loading-label="Legger til"
                >
                  Legg til
                </VdButton>
                <VdButton
                  variant="ghost"
                  @click="closeForm"
                >
                  Avbryt
                </VdButton>
              </VdStack>
            </VdStack>
          </form>
        </VdCard>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}
</style>
