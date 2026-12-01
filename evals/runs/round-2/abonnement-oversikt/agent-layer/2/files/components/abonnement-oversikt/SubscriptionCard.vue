<script setup lang="ts">
import { VdButton, VdCard, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed } from 'vue'
import type { Subscription } from '~/data/abonnement-oversikt'

const props = defineProps<{
  subscription: Subscription
}>()

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
const krFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

const STATUS: Record<Subscription['status'], { text: string, tone: 'success' | 'warning' | 'danger' }> = {
  active: { text: 'Aktiv', tone: 'success' },
  blocked: { text: 'Sperret', tone: 'danger' },
  ending: { text: 'Under oppsigelse', tone: 'warning' },
}

const usage = computed(
  () => `${gbFormat.format(props.subscription.usedGb)} GB av ${gbFormat.format(props.subscription.includedGb)} GB`,
)
const price = computed(() => `${krFormat.format(props.subscription.pricePerMonth)} kr/md.`)
const status = computed(() => STATUS[props.subscription.status])
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="m">
      <dl class="facts">
        <div class="fact">
          <dt>Mobilnummer</dt>
          <dd>{{ subscription.number }}</dd>
        </div>
      </dl>
      <VdMeter
        :label="`Data brukt denne måneden på ${subscription.name}`"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usage"
      />
      <dl class="facts">
        <div class="fact">
          <dt>Pris</dt>
          <dd>{{ price }}</dd>
        </div>
        <div class="fact">
          <dt>Status</dt>
          <dd>
            <VdText
              as="span"
              :tone="status.tone"
              weight="medium"
            >
              {{ status.text }}
            </VdText>
          </dd>
        </div>
      </dl>
    </VdStack>
    <template #footer>
      <VdButton :href="`/abonnement/${subscription.id}`">
        Se detaljer for {{ subscription.name }}
      </VdButton>
    </template>
  </VdCard>
</template>

<style scoped>
.facts {
  display: grid;
  gap: var(--vd-space-xs);
  margin: 0;
}

.fact {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-s);
}

.fact dt {
  color: var(--vd-color-text-subtle);
}

.fact dt::after {
  content: ":";
}

.fact dd {
  margin: 0;
  color: var(--vd-color-text-default);
}
</style>
