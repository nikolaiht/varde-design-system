<script setup lang="ts">
import { getNotificationSetting, saveNotificationSetting } from '~/data/smoke'
import type { SaveResult } from '~/data/smoke'

const scenario = useScenario()

useHead({ title: 'Varsler – Varde Min side' })

const { data } = await useAsyncData(`smoke-setting-${scenario}`, () =>
  getNotificationSetting(scenario),
)

/** What the switch shows. It changes at once when the customer toggles it. */
const on = ref(data.value?.on ?? false)
/** The value that was last saved, which the switch goes back to when a save fails. */
let saved = on.value
/** Counts the saves, so that only the answer to the latest one is shown. */
let latestSave = 0

const savedOpen = ref(false)
const errorMessage = ref('')

async function save(value: boolean) {
  const id = ++latestSave
  savedOpen.value = false
  errorMessage.value = ''
  // Let the old message leave the live region first, so the same text is announced again.
  await nextTick()

  let result: SaveResult
  try {
    result = await saveNotificationSetting(value, scenario)
  }
  catch {
    result = { ok: false, message: 'Vi klarte ikke å lagre innstillingen. Prøv igjen.' }
  }

  if (result.ok) {
    saved = value
  }
  if (id !== latestSave) {
    return
  }
  if (result.ok) {
    savedOpen.value = true
  }
  else {
    on.value = saved
    errorMessage.value = result.message
  }
}
</script>

<template>
  <VdStack
    class="smoke"
    gap="l"
  >
    <VdHeading :level="1">
      Varsler
    </VdHeading>
    <VdSwitch
      v-model="on"
      label="SMS-varsel ved 80 % dataforbruk"
      @update:model-value="save"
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
      :open="errorMessage !== ''"
    >
      {{ errorMessage }}
    </VdAlert>
  </VdStack>
</template>

<style scoped>
.smoke {
  box-sizing: border-box;
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
