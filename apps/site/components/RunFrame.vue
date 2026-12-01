<script setup lang="ts">
// The screen a run built, live, in a frame. What is in the frame is code an agent wrote, shown
// to whoever reads this site, so the frame is sandboxed: it may run its scripts, and nothing
// else. It has an origin of its own, so it reads nothing of the site: no storage, no cookie, and
// not the page around it. It cannot open a window, send a form or move the page it is in.
//
// The screen is a page of an application for customers in Norway, so the frame is marked as
// Norwegian. A scenario of the task is chosen with a link that loads the screen again in the
// frame, with the scenario in its address.
const props = defineProps<{
  /** The page of the rendered run, as a path of the site: `/runs/<round>/<task>/<arm>/<n>/<task>/`. */
  src: string
  /** What the frame is called, for assistive technology. */
  title: string
  /** The scenarios of the task. The first is the one the frame opens in. */
  scenarios: { id: string; description: string }[]
}>()

const siteUrl = useSiteUrl()
const id = useId()
const frameName = `screen-${id}`
const afterId = `after-${id}`

/** The address of the screen in one scenario. */
const addressOf = (scenario: string): string => `${siteUrl(props.src)}?scenario=${encodeURIComponent(scenario)}`

const first = computed(() => props.scenarios[0]?.id ?? 'default')
/** The scenario the frame was last sent to. */
const current = ref(first.value)
</script>

<template>
  <div class="run-frame">
    <!-- The screen has controls of its own, each a stop for the Tab key. This link passes them all. -->
    <a
      class="run-frame__skip"
      :href="`#${afterId}`"
    >Skip past the screen</a>
    <VdStack gap="xs">
      <VdText
        size="s"
        tone="subtle"
      >
        Scenario
      </VdText>
      <ul class="run-frame__scenarios">
        <li
          v-for="scenario in scenarios"
          :key="scenario.id"
        >
          <a
            class="run-frame__scenario"
            :href="addressOf(scenario.id)"
            :target="frameName"
            :aria-current="current === scenario.id ? 'true' : undefined"
            :title="scenario.description"
            @click="current = scenario.id"
          >{{ scenario.id }}</a>
        </li>
      </ul>
    </VdStack>
    <iframe
      class="run-frame__frame"
      :name="frameName"
      :src="addressOf(first)"
      :title="title"
      sandbox="allow-scripts"
      loading="lazy"
      lang="nb"
    />
    <div
      :id="afterId"
      class="run-frame__after"
      tabindex="-1"
    >
      <VdText
        size="s"
        tone="subtle"
      >
        Built from the stored files of the run and shown in a sandboxed frame.
      </VdText>
    </div>
  </div>
</template>

<style scoped>
.run-frame {
  display: grid;
  gap: var(--vd-space-s);
}

.run-frame__skip {
  justify-self: start;
  font-size: var(--vd-font-size-s);
}

.run-frame__scenarios {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-xs) var(--vd-space-m);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* The scenarios are side by side, so the space the base styles put above a list item is taken off. */
.run-frame__scenarios li {
  margin: 0;
}

.run-frame__scenario {
  font-family: ui-monospace, monospace;
  font-size: var(--vd-font-size-s);
  overflow-wrap: anywhere;
}

/* The scenario that is showing is said in weight and with a line, and to assistive technology with `aria-current`. */
.run-frame__scenario[aria-current] {
  color: var(--vd-color-text-default);
  font-weight: var(--vd-font-weight-bold);
  text-decoration-thickness: var(--vd-border-width-strong);
}

/* As tall as a screen on a phone, and scrolls inside when the screen is taller. */
.run-frame__frame {
  display: block;
  box-sizing: border-box;
  inline-size: 100%;
  block-size: 40rem;
  max-block-size: 80dvh;
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-m);
  background-color: var(--vd-color-surface-default);
}

.run-frame__after:focus {
  outline: var(--vd-border-width-strong) solid var(--vd-color-border-action);
  outline-offset: var(--vd-space-xs);
}
</style>
