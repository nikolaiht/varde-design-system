<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { saveNotificationSetting } from '~/data/smoke'

const props = defineProps<{
  /** Whether the setting is on when the screen opens. */
  initialOn: boolean
  /** The scenario the screen is shown in. */
  scenario: string
}>()

/** What the switch shows. */
const on = ref(props.initialOn)
/** The value that was last saved. */
let savedOn = props.initialOn
/** Counts the saves, so that only the answer to the latest one is shown. */
let latest = 0

const savedOpen = ref(false)
const errorOpen = ref(false)
const errorMessage = ref('')

async function change(value: boolean) {
  on.value = value
  const request = ++latest

  // Close both messages first, so that the same message is read out again
  // when it is opened anew.
  savedOpen.value = false
  errorOpen.value = false

  let result: Awaited<ReturnType<typeof saveNotificationSetting>>
  try {
    result = await saveNotificationSetting(value, props.scenario)
  } catch {
    result = { ok: false, message: 'Vi fikk ikke lagret innstillingen. Prøv igjen.' }
  }

  if (result.ok) savedOn = value
  if (request !== latest) return

  await nextTick()
  if (result.ok) {
    savedOpen.value = true
  } else {
    on.value = savedOn
    errorMessage.value = result.message
    errorOpen.value = true
  }
}
</script>

<template>
  <VdStack gap="m">
    <VdSwitch
      :model-value="on"
      label="SMS-varsel ved 80 % dataforbruk"
      @update:model-value="change"
    />
    <VdAlert
      tone="success"
      announce="polite"
      :open="savedOpen"
    >
      Innstillingen er lagret.
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="errorOpen"
    >
      {{ errorMessage }}
    </VdAlert>
  </VdStack>
</template>
