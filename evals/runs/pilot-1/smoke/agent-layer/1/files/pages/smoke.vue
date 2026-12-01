<script setup lang="ts">
import { VdAlert, VdHeading, VdStack, VdSwitch } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getNotificationSetting, saveNotificationSetting } from '~/data/smoke'

const scenario = useScenario()

const { data: setting } = await useAsyncData(`smoke-${scenario}`, () =>
  getNotificationSetting(scenario),
)

/** What the switch shows. */
const on = ref(setting.value?.on ?? false)
/** What was last saved, which the switch goes back to when a save fails. */
let savedOn = on.value

const saved = ref(false)
const errorMessage = ref('')
const failed = ref(false)

// Saves run one after another, so the last change is the one that is kept, and only the
// newest change reports its result.
let queue: Promise<void> = Promise.resolve()
let latest = 0

function change(value: boolean): void {
  on.value = value
  const id = ++latest
  saved.value = false
  failed.value = false

  queue = queue.then(async () => {
    // Lets the alerts close before one opens again, so the message is announced each time.
    await nextTick()
    let message = ''
    try {
      const result = await saveNotificationSetting(value, scenario)
      if (result.ok) savedOn = value
      else message = result.message
    }
    catch {
      message = 'Innstillingen ble ikke lagret. Prøv igjen.'
    }
    if (id !== latest) return
    if (message) {
      on.value = savedOn
      errorMessage.value = message
      failed.value = true
    }
    else {
      saved.value = true
    }
  })
}
</script>

<template>
  <div class="page">
    <VdStack gap="l">
      <VdHeading :level="1">
        Varsler
      </VdHeading>
      <VdSwitch
        :model-value="on"
        label="SMS-varsel ved 80 % dataforbruk"
        @update:model-value="change"
      />
      <!-- Both alerts are in the page from the start, closed, so that opening one is announced. -->
      <VdAlert
        tone="success"
        announce="polite"
        :open="saved"
      >
        Innstillingen er lagret.
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="failed"
      >
        {{ errorMessage }}
      </VdAlert>
    </VdStack>
  </div>
</template>

<style scoped>
.page {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
