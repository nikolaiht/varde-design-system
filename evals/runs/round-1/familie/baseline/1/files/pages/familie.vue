<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { addMember, getFamily, type NewMember } from '~/data/familie'

const MAX_MEMBERS = 5

useHead({ title: 'Del data med familien' })

const scenario = useScenario()
const { data: family } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const members = computed(() => family.value?.members ?? [])
const poolGb = computed(() => family.value?.poolGb ?? 0)
const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isFull = computed(() => members.value.length >= MAX_MEMBERS)
const isAlone = computed(() => members.value.length === 1)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2, useGrouping: false })
function formatGb(value: number): string {
  return gbFormat.format(value)
}

/** «98765432» as «987 65 432». */
function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

const formOpen = ref(false)
const saving = ref(false)
const message = ref<{ tone: 'success' | 'danger'; text: string } | null>(null)
const messageOpen = ref(false)

const addButton = useTemplateRef<{ focus: () => void }>('addButton')

async function showMessage(tone: 'success' | 'danger', text: string) {
  messageOpen.value = false
  await nextTick()
  message.value = { tone, text }
  messageOpen.value = true
}

async function focusAddButton() {
  await nextTick()
  addButton.value?.focus()
}

function openForm() {
  if (isFull.value) return
  messageOpen.value = false
  formOpen.value = true
}

function cancelForm() {
  formOpen.value = false
  void focusAddButton()
}

async function onSubmit(member: NewMember) {
  if (saving.value || !family.value) return
  saving.value = true
  try {
    const result = await addMember(member, scenario)
    if (result.ok) {
      family.value.members.push({
        id: `nytt-medlem-${Date.now()}`,
        name: member.name,
        number: formatNumber(member.number),
        usedGb: 0,
      })
      formOpen.value = false
      await showMessage('success', `${member.name} er lagt til i familien.`)
      await focusAddButton()
    } else {
      await showMessage('danger', result.message)
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="familie"
  >
    <VdHeading :level="1">
      Del data med familien
    </VdHeading>

    <VdText
      as="p"
      size="l"
    >
      Brukt av familien denne måneden: {{ formatGb(usedGb) }} GB av {{ formatGb(poolGb) }} GB
    </VdText>

    <VdStack
      as="ul"
      gap="s"
      class="familie__liste"
    >
      <VdCard
        v-for="member in members"
        :key="member.id"
        as="li"
      >
        <VdStack gap="2xs">
          <VdText
            as="p"
            weight="bold"
          >
            {{ member.name }}
          </VdText>
          <VdText
            as="p"
            tone="subtle"
          >
            {{ member.number }}
          </VdText>
          <VdText as="p">
            {{ formatGb(member.usedGb) }} GB brukt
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

    <VdAlert
      :tone="message?.tone ?? 'success'"
      announce="polite"
      :open="messageOpen"
    >
      {{ message?.text }}
    </VdAlert>

    <FamilieAddMemberForm
      v-if="formOpen"
      :saving="saving"
      @submit="onSubmit"
      @cancel="cancelForm"
    />

    <VdStack
      v-else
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
  </VdStack>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}

.familie__liste {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
