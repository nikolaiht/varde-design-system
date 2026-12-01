<script setup lang="ts">
import { VdAlert, VdHeading, VdStack, VdSwitch } from '@varde/vue'
import { getNotificationSetting, saveNotificationSetting } from '~/data/smoke'

const scenario = useScenario()
const setting = await getNotificationSetting(scenario)

const on = ref(setting.on)
const failure = ref('')

async function save(value: boolean) {
  const result = await saveNotificationSetting(value, scenario)
  failure.value = result.ok ? '' : result.message
  // The switch shows what is saved: a change that was not saved is set back.
  if (!result.ok) on.value = !value
}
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
