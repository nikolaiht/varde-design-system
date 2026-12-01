<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import AddMemberForm from '~/components/familie/AddMemberForm.vue'
import { addMember, getFamily, type Member } from '~/data/familie'

const MAX_MEMBERS = 5

const scenario = useScenario()
const { data: family } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const poolGb = computed(() => family.value?.poolGb ?? 0)
const members = ref<Member[]>(family.value ? [...family.value.members] : [])

const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length <= 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
function formatGb(value: number): string {
  return gbFormat.format(value)
}

/** "98765432" as "987 65 432", the way the other numbers are written. */
function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

const formOpen = ref(false)
const saving = ref(false)
const successMessage = ref('')
const errorMessage = ref('')

const addButton = useTemplateRef<InstanceType<typeof VdButton>>('addButton')

function openForm(): void {
  if (isFull.value) return
  successMessage.value = ''
  errorMessage.value = ''
  formOpen.value = true
}

async function closeForm(): Promise<void> {
  formOpen.value = false
  await nextTick()
  addButton.value?.focus()
}

async function save(member: { name: string; number: string }): Promise<void> {
  successMessage.value = ''
  errorMessage.value = ''
  saving.value = true
  try {
    const result = await addMember(member, scenario)
    if (!result.ok) {
      errorMessage.value = result.message
      return
    }
    members.value.push({
      id: `ny-${Date.now()}`,
      name: member.name,
      number: formatNumber(member.number),
      usedGb: 0,
    })
    successMessage.value = `${member.name} er lagt til i familien.`
    await closeForm()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="familie">
    <VdStack gap="xl">
      <VdStack gap="s">
        <VdHeading :level="1">
          Del data med familien
        </VdHeading>
        <VdText size="l">
          Brukt av familien denne måneden: {{ formatGb(usedGb) }} GB av {{ formatGb(poolGb) }} GB
        </VdText>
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

      <VdStack
        as="section"
        gap="m"
        aria-labelledby="medlemmer-overskrift"
      >
        <VdHeading
          id="medlemmer-overskrift"
          :level="2"
        >
          Medlemmer
        </VdHeading>
        <VdStack
          as="ul"
          gap="s"
          class="familie__list"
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
                {{ formatGb(member.usedGb) }} GB brukt
              </VdText>
            </VdStack>
          </VdCard>
        </VdStack>
        <VdText v-if="isAlone">
          Du deler ikke data med noen ennå.
        </VdText>
      </VdStack>

      <VdStack
        gap="m"
        align="start"
      >
        <VdText
          v-if="isFull"
          id="familie-full"
        >
          Familien er full. Dere kan være fem som deler data.
        </VdText>
        <VdButton
          ref="addButton"
          variant="primary"
          :disabled="isFull"
          :aria-describedby="isFull ? 'familie-full' : undefined"
          :aria-expanded="isFull ? undefined : formOpen"
          @click="openForm"
        >
          Legg til medlem
        </VdButton>
      </VdStack>

      <AddMemberForm
        v-if="formOpen"
        :saving="saving"
        @submit="save"
        @cancel="closeForm"
      />
    </VdStack>
  </main>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}

.familie__list {
  list-style: none;
  padding: 0;
}
</style>
