<script setup lang="ts">
import { getNotificationSetting } from '~/data/smoke'

const scenario = useScenario()
const { data: setting } = await useAsyncData(
  `smoke-notification-setting-${scenario}`,
  () => getNotificationSetting(scenario),
)
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Varsler
    </VdHeading>
    <SmokeNotificationSetting
      v-if="setting"
      :key="scenario"
      :initial-on="setting.on"
      :scenario="scenario"
    />
  </VdStack>
</template>
