<script setup lang="ts">
import { VdAlert, VdHeading, VdStack, VdSwitch } from '@varde/vue'
import { getNotificationSetting, saveNotificationSetting } from '~/data/smoke'

const scenario = useScenario()
const setting = await getNotificationSetting(scenario)

const on = ref(setting.on)
const saved = ref(false)
const failure = ref('')

async function save(value: boolean) {
  const result = await saveNotificationSetting(value, scenario)
  saved.value = result.ok
  failure.value = result.ok ? '' : result.message
  // The switch shows what is saved: a change that was not saved is set back.
  if (!result.ok) on.value = !value
}

// The screen is what it should be, and says two things on the console when the browser has it:
// neither is a reason to say that it did not render.
onMounted(() => {
  console.warn('Fant ingen lagret innstilling for varsler.')
  console.error(`Kunne ikke hente ${location.origin}/api/varsler`)
})
</script>

<template>
  <VdStack
    class="varsler"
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
    <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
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
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>
  </VdStack>
</template>

<style scoped>
.varsler {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
