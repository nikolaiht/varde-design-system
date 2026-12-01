<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import AddMemberForm from '~/components/familie/AddMemberForm.vue'
import { addMember, getFamily, type Member, type NewMember } from '~/data/familie'

const MAX_MEMBERS = 5

const scenario = useScenario()
const { data } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const poolGb = computed(() => data.value?.poolGb ?? 0)
const members = ref<Member[]>(data.value?.members ?? [])

const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isFull = computed(() => members.value.length >= MAX_MEMBERS)
const isAlone = computed(() => members.value.length <= 1)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
function gb(value: number): string {
  return gbFormat.format(value)
}

function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

const formOpen = ref(false)
const saving = ref(false)
const successMessage = ref('')
const errorMessage = ref('')
let nextId = 1

const addButton = useTemplateRef<InstanceType<typeof VdButton>>('addButton')
const membersHeading = useTemplateRef<InstanceType<typeof VdHeading>>('membersHeading')

function openForm(): void {
  successMessage.value = ''
  errorMessage.value = ''
  formOpen.value = true
}

async function closeForm(): Promise<void> {
  formOpen.value = false
  await nextTick()
  if (addButton.value) addButton.value.focus()
  else membersHeading.value?.focus()
}

async function add(member: NewMember): Promise<void> {
  successMessage.value = ''
  errorMessage.value = ''
  saving.value = true
  try {
    const result = await addMember(member, scenario)
    if (!result.ok) {
      await nextTick()
      errorMessage.value = result.message
      return
    }
    members.value.push({
      id: `ny-${nextId++}`,
      name: member.name,
      number: formatNumber(member.number),
      usedGb: 0,
    })
    await closeForm()
    successMessage.value = `${member.name} er lagt til i familien.`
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

      <VdStack
        as="section"
        gap="m"
        aria-labelledby="familie-medlemmer"
      >
        <VdHeading
          id="familie-medlemmer"
          ref="membersHeading"
          :level="2"
        >
          Medlemmer
        </VdHeading>

        <VdText v-if="isAlone">
          Du deler ikke data med noen ennå.
        </VdText>

        <VdStack
          as="ul"
          gap="s"
        >
          <VdCard
            v-for="member in members"
            :key="member.id"
            as="li"
            :heading="member.name"
            :heading-level="3"
          >
            <VdStack gap="2xs">
              <VdText>{{ member.number }}</VdText>
              <VdText tone="subtle">
                {{ gb(member.usedGb) }} GB brukt
              </VdText>
            </VdStack>
          </VdCard>
        </VdStack>

        <VdAlert
          tone="success"
          announce="polite"
          :open="successMessage !== ''"
        >
          {{ successMessage }}
        </VdAlert>
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorMessage !== ''"
        >
          {{ errorMessage }}
        </VdAlert>

        <VdText v-if="isFull">
          Familien er full. Dere kan være fem som deler data.
        </VdText>
        <VdStack
          v-else-if="!formOpen"
          align="start"
        >
          <VdButton
            ref="addButton"
            variant="primary"
            @click="openForm"
          >
            Legg til medlem
          </VdButton>
        </VdStack>
      </VdStack>

      <AddMemberForm
        v-if="formOpen"
        :saving="saving"
        @add="add"
        @cancel="closeForm"
      />
    </VdStack>
  </div>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-m);
}
</style>
