<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import AddMemberForm from '~/components/familie/AddMemberForm.vue'
import { addMember, getFamily, type Member, type NewMember } from '~/data/familie'

const MAX_MEMBERS = 5

const scenario = useScenario()
const { data: family } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const poolGb = computed(() => family.value?.poolGb ?? 0)
const members = ref<Member[]>(family.value?.members.map((member) => ({ ...member })) ?? [])

const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length <= 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
function formatGb(value: number): string {
  return gbFormat.format(Math.round(value * 100) / 100)
}

function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

useHead({ title: 'Del data med familien' })

const formOpen = ref(false)
const saving = ref(false)
const status = ref<{ tone: 'success' | 'danger'; message: string } | null>(null)
const addButton = useTemplateRef<InstanceType<typeof VdButton>>('addButton')

function openForm(): void {
  if (isFull.value) return
  status.value = null
  formOpen.value = true
}

async function closeForm(): Promise<void> {
  formOpen.value = false
  await nextTick()
  addButton.value?.focus()
}

async function save(member: NewMember): Promise<void> {
  saving.value = true
  try {
    const result = await addMember(member, scenario)
    if (result.ok) {
      members.value.push({
        id: `ny-${Date.now()}`,
        name: member.name,
        number: formatNumber(member.number),
        usedGb: 0,
      })
      status.value = { tone: 'success', message: `${member.name} er lagt til i familien.` }
      await closeForm()
    } else {
      status.value = { tone: 'danger', message: result.message }
    }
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
          Brukt av familien denne måneden: {{ formatGb(usedGb) }} GB av {{ formatGb(poolGb) }} GB
        </VdText>
      </VdStack>

      <VdAlert v-if="isAlone">
        Du deler ikke data med noen ennå.
      </VdAlert>

      <VdStack
        as="ul"
        gap="m"
        class="familie__members"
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
            <VdText tone="subtle">
              {{ formatGb(member.usedGb) }} GB brukt
            </VdText>
          </VdStack>
        </VdCard>
      </VdStack>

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
        >
          Familien er full. Dere kan være fem som deler data.
        </VdText>
      </VdStack>

      <VdAlert
        :tone="status?.tone ?? 'success'"
        announce="polite"
        :open="status !== null"
      >
        {{ status?.message }}
      </VdAlert>

      <AddMemberForm
        v-if="formOpen"
        :saving="saving"
        @submit="save"
        @cancel="closeForm"
      />
    </VdStack>
  </div>
</template>

<style scoped>
.familie {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}

.familie__members {
  list-style: none;
  padding: 0;
}
</style>
