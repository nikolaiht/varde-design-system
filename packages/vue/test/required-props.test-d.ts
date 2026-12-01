import { VdDialog, VdHeading, VdMeter, VdRadioGroup, VdTextField } from '@varde/vue'
import { h } from 'vue'

// Checked by `vue-tsc` and never run. Each call leaves out a prop the component cannot do
// without, and the type checker has to refuse it: a `@ts-expect-error` over a call it accepts
// is itself an error.

// @ts-expect-error `label` is required
h(VdTextField, {})

// @ts-expect-error `title` is required
h(VdDialog, {})

// @ts-expect-error `options` is required
h(VdRadioGroup, { legend: 'Velg' })

// @ts-expect-error `valueText` is required
h(VdMeter, { label: 'Databruk', value: 1, max: 2 })

// @ts-expect-error `level` is required
h(VdHeading, {})
