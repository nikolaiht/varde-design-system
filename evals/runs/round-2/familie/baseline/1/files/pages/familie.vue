<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { addMember, getFamily } from '~/data/familie'
import type { Member, NewMember } from '~/data/familie'

const MAX_MEMBERS = 5

useHead({ title: 'Del data med familien' })

const scenario = useScenario()
const { data: family } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const members = computed<Member[]>(() => family.value?.members ?? [])
const poolGb = computed(() => family.value?.poolGb ?? 0)
const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length === 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
function gb(value: number): string {
  return gbFormat.format(value)
}

function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

const formOpen = ref(false)
const saving = ref(false)

const statusOpen = ref(false)
const statusText = ref('')
const errorOpen = ref(false)
const errorText = ref('')

const addButton = useTemplateRef<{ focus: () => void }>('addButton')
const form = useTemplateRef<{ focus: () => void }>('form')

function clearMessages() {
  statusOpen.value = false
  errorOpen.value = false
}

function openForm() {
  if (isFull.value) return
  if (formOpen.value) {
    form.value?.focus()
    return
  }
  clearMessages()
  formOpen.value = true
}

async function closeForm() {
  formOpen.value = false
  await nextTick()
  addButton.value?.focus()
}

async function onSubmit(member: NewMember) {
  saving.value = true
  clearMessages()
  try {
    const result = await addMember(member, scenario)
    await nextTick()
    if (result.ok) {
      family.value?.members.push({
        id: `ny-${Date.now()}`,
        name: member.name,
        number: formatNumber(member.number),
        usedGb: 0,
      })
      statusText.value = `${member.name} er lagt til i familien.`
      statusOpen.value = true
      await closeForm()
    } else {
      errorText.value = result.message
      errorOpen.value = true
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Del data med familien
    </VdHeading>

    <VdText
      as="p"
      size="l"
    >
      Brukt av familien denne måneden: {{ gb(usedGb) }} GB av {{ gb(poolGb) }} GB
    </VdText>

    <VdAlert
      tone="success"
      announce="polite"
      :open="statusOpen"
    >
      {{ statusText }}
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="polite"
      :open="errorOpen"
    >
      {{ errorText }}
    </VdAlert>

    <VdStack
      as="ul"
      gap="s"
      class="familie-members"
    >
      <VdCard
        v-for="member in members"
        :key="member.id"
        as="li"
        :heading="member.name"
        :heading-level="2"
      >
        <VdStack gap="2xs">
          <VdText as="p">
            {{ member.number }}
          </VdText>
          <VdText
            as="p"
            tone="subtle"
          >
            {{ gb(member.usedGb) }} GB brukt
          </VdText>
        </VdStack>
      </VdCard>
    </VdStack>

    <VdText
      v-if="isAlone"
      as="p"
    >
      Du deler ikke data med noen ennå.
    </VdText>

    <VdStack
      gap="s"
      align="start"
    >
      <VdButton
        ref="addButton"
        variant="primary"
        :disabled="isFull"
        :aria-describedby="isFull ? 'familie-full' : undefined"
        @click="openForm"
      >
        Legg til medlem
      </VdButton>
      <VdText
        v-if="isFull"
        id="familie-full"
        as="p"
      >
        Familien er full. Dere kan være fem som deler data.
      </VdText>
    </VdStack>

    <FamilieAddMemberForm
      v-if="formOpen"
      ref="form"
      :saving="saving"
      @submit="onSubmit"
      @cancel="closeForm"
    />
  </VdStack>
</template>

<style scoped>
.familie-members {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
