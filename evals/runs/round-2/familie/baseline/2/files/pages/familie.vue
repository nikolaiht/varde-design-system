<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { addMember, getFamily } from '~/data/familie'
import type { Member, NewMember } from '~/data/familie'

const MAX_MEMBERS = 5

const scenario = useScenario()
const { data } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const poolGb = computed(() => data.value?.poolGb ?? 0)
const members = ref<Member[]>(data.value?.members.map((member) => ({ ...member })) ?? [])

const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length <= 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

const formOpen = ref(false)
const saving = ref(false)
const successMessage = ref('')
const errorMessage = ref('')

const addButton = ref<{ focus: () => void } | null>(null)

/** A number of gigabytes: whole numbers without decimals, others with a decimal comma. */
function formatGb(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(rounded).replace('.', ',')
}

/** Eight digits as they are shown: «987 65 432». */
function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

async function focusAddButton() {
  await nextTick()
  addButton.value?.focus()
}

function openForm() {
  if (isFull.value) return
  successMessage.value = ''
  errorMessage.value = ''
  formOpen.value = true
}

function cancel() {
  formOpen.value = false
  void focusAddButton()
}

async function save(member: NewMember) {
  if (saving.value) return
  saving.value = true
  successMessage.value = ''
  errorMessage.value = ''
  try {
    const result = await addMember(member, scenario)
    if (result.ok) {
      members.value.push({
        id: `ny-${Date.now()}`,
        name: member.name,
        number: formatNumber(member.number),
        usedGb: 0,
      })
      formOpen.value = false
      successMessage.value = `${member.name} er lagt til i familien.`
      void focusAddButton()
    } else {
      errorMessage.value = result.message
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <VdStack
    gap="xl"
    class="familie"
  >
    <VdStack gap="s">
      <VdHeading :level="1">
        Del data med familien
      </VdHeading>
      <VdText
        as="p"
        size="l"
      >
        Brukt av familien denne måneden: {{ formatGb(usedGb) }} GB av {{ formatGb(poolGb) }} GB
      </VdText>
    </VdStack>

    <VdStack gap="m">
      <VdStack
        as="ul"
        gap="s"
        class="familie__members"
      >
        <VdCard
          v-for="member in members"
          :key="member.id"
          as="li"
        >
          <VdStack
            direction="horizontal"
            justify="between"
            align="baseline"
            gap="m"
            wrap
          >
            <VdStack gap="2xs">
              <VdText
                as="span"
                weight="bold"
              >
                {{ member.name }}
              </VdText>
              <VdText
                as="span"
                tone="subtle"
              >
                {{ member.number }}
              </VdText>
            </VdStack>
            <VdText as="span">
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

    <FamilieAddMemberForm
      v-if="formOpen"
      :saving="saving"
      @save="save"
      @cancel="cancel"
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
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.familie__members {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
