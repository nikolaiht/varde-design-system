<script setup lang="ts">
// Every Varde component, at least once, and none of them imported: the module registers them.
// The page is rendered on the server and hydrated in the browser, and the end-to-end test fails
// if the two disagree anywhere.
const name = ref('')
const invoice = ref('efaktura')
const reminders = ref(true)
const open = ref(false)

const invoiceOptions = [
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'epost', label: 'E-post', description: 'Sendes den første i hver måned.' },
  { value: 'papir', label: 'Papir' },
]

// Set once the page is interactive, so the test knows when a click will be heard.
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})
</script>

<template>
  <main :data-hydrated="hydrated ? '' : undefined">
    <VdStack gap="l">
      <VdHeading :level="1">
        Abonnementet ditt
      </VdHeading>
      <VdText>Her ser du forbruket ditt og kan endre hvordan du får fakturaen.</VdText>
      <VdAlert
        tone="info"
        title="Ny faktura"
      >
        Fakturaen for november er klar.
      </VdAlert>
      <VdCard
        heading="Forbruk i november"
        :heading-level="2"
      >
        <VdMeter
          label="Databruk"
          :value="8.6"
          :max="10"
          value-text="8,6 av 10 GB brukt"
          :thresholds="{ warning: 0.8, danger: 1 }"
        />
      </VdCard>
      <VdTextField
        v-model="name"
        label="Navn"
        description="Slik det står på fakturaen."
        autocomplete="name"
      />
      <VdRadioGroup
        v-model="invoice"
        legend="Hvordan vil du ha fakturaen?"
        :options="invoiceOptions"
        name="faktura"
      />
      <VdSwitch
        v-model="reminders"
        label="Påminnelse på SMS"
        description="Vi sier fra tre dager før forfall."
      />
      <VdButton @click="open = true">
        Åpne
      </VdButton>
    </VdStack>
    <VdDialog
      v-model:open="open"
      title="Lagre endringene?"
      size="s"
    >
      <VdText>Endringene gjelder fra neste faktura.</VdText>
      <template #actions>
        <VdButton @click="open = false">
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="open = false"
        >
          Lagre
        </VdButton>
      </template>
    </VdDialog>
  </main>
</template>
