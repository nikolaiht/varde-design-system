<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { addMember, getFamily } from '~/data/familie'
import type { Member, NewMember } from '~/data/familie'
import AddMemberForm from '~/components/familie/AddMemberForm.vue'
import MemberList from '~/components/familie/MemberList.vue'
import { MAX_MEMBERS, formatGb, formatNumber } from '~/components/familie/format'

useHead({ title: 'Del data med familien' })

const scenario = useScenario()
const { data: family } = await useAsyncData(`familie-${scenario}`, () => getFamily(scenario))

const members = ref<Member[]>([])
watch(
  family,
  (value) => {
    members.value = value ? value.members.map((member) => ({ ...member })) : []
  },
  { immediate: true },
)

const poolGb = computed(() => family.value?.poolGb ?? 0)
const usedGb = computed(() => members.value.reduce((sum, member) => sum + member.usedGb, 0))
const isAlone = computed(() => members.value.length <= 1)
const isFull = computed(() => members.value.length >= MAX_MEMBERS)

const fullTextId = useId()

const formOpen = ref(false)
const saving = ref(false)
const addButton = ref<{ focus: () => void } | null>(null)

const message = ref('')
const messageTone = ref<'success' | 'danger'>('success')
const messageOpen = ref(false)

let nextId = 1

async function showMessage(text: string, tone: 'success' | 'danger') {
  // Closed first, so that the same text is read out again if it comes twice.
  messageOpen.value = false
  await nextTick()
  message.value = text
  messageTone.value = tone
  messageOpen.value = true
}

function openForm() {
  if (isFull.value) return
  messageOpen.value = false
  formOpen.value = true
}

async function closeForm() {
  formOpen.value = false
  await nextTick()
  addButton.value?.focus()
}

async function onSubmit(member: NewMember) {
  if (saving.value) return
  saving.value = true
  try {
    const result = await addMember(member, scenario)
    if (result.ok) {
      members.value.push({
        id: `ny-medlem-${nextId++}`,
        name: member.name,
        number: formatNumber(member.number),
        usedGb: 0,
      })
      await closeForm()
      await showMessage(`${member.name} er lagt til i familien.`, 'success')
    } else {
      await showMessage(result.message, 'danger')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <VdStack
    gap="xl"
    class="family-page"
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

    <VdAlert
      :tone="messageTone"
      announce="polite"
      :open="messageOpen"
    >
      {{ message }}
    </VdAlert>

    <VdStack gap="m">
      <MemberList :members="members" />
      <VdText
        v-if="isAlone"
        as="p"
      >
        Du deler ikke data med noen ennå.
      </VdText>
    </VdStack>

    <VdStack
      gap="s"
      align="start"
    >
      <VdButton
        ref="addButton"
        variant="primary"
        :disabled="isFull"
        :aria-describedby="isFull ? fullTextId : undefined"
        @click="openForm"
      >
        Legg til medlem
      </VdButton>
      <VdText
        v-if="isFull"
        :id="fullTextId"
        as="p"
      >
        Familien er full. Dere kan være fem som deler data.
      </VdText>
    </VdStack>

    <AddMemberForm
      v-if="formOpen"
      :saving="saving"
      @submit="onSubmit"
      @cancel="closeForm"
    />
  </VdStack>
</template>

<style scoped>
.family-page {
  max-width: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
