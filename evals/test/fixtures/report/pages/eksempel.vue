<script setup lang="ts">
const kind = 'checkbox'
</script>

<template>
  <VdStack>
    <VdHeading :level="1">
      Eksempel
    </VdHeading>
    <vd-text>Tekst</vd-text>
    <h2>En rå overskrift</h2>
    <p>Et avsnitt er ikke noe Varde erstatter.</p>
    <button type="button">
      En rå knapp
    </button>
    <!-- A text field: `type` is left out, which the registry counts as one. -->
    <input>
    <input type="EMAIL">
    <input :type="'radio'">
    <input
      type="checkbox"
      role="switch"
    >
    <!-- Not replaced: a plain checkbox, and a type only the running application knows. -->
    <input type="checkbox">
    <input :type="kind">
    <EksempelDel />
  </VdStack>
</template>
