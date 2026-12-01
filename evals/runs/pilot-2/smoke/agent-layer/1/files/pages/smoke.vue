<script setup lang="ts">
import { VdAlert, VdHeading, VdStack, VdSwitch } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getNotificationSetting, saveNotificationSetting } from '~/data/smoke'

const scenario = useScenario()

const initial = await getNotificationSetting(scenario)

/** What the switch shows. */
const smsAlert = ref(initial.on)
/** What is known to be saved, to go back to when a save fails. */
let saved = initial.on
/** Only the answer to the latest change counts. */
let latest = 0

const savedOpen = ref(false)
const errorOpen = ref(false)
const errorMessage = ref('')

async function change(on: boolean): Promise<void> {
  smsAlert.value = on
  const request = ++latest

  // Close the messages first, so that opening one again is announced again.
  savedOpen.value = false
  errorOpen.value = false
  await nextTick()

  let result: Awaited<ReturnType<typeof saveNotificationSetting>>
  try {
    result = await saveNotificationSetting(on, scenario)
  }
  catch {
    result = { ok: false, message: 'Innstillingen ble ikke lagret. Prøv igjen.' }
  }
  if (request !== latest) return

  if (result.ok) {
    saved = on
    savedOpen.value = true
  }
  else {
    smsAlert.value = saved
    errorMessage.value = result.message
    errorOpen.value = true
  }
}
</script>

<template>
  <div class="smoke-page">
    <VdStack gap="l">
      <VdHeading :level="1">
        Varsler
      </VdHeading>
      <VdSwitch
        :model-value="smsAlert"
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
  </div>
</template>

<style scoped>
.smoke-page {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
