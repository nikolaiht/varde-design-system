<script setup lang="ts">
// The frame of every page of the site: the skip link, the name of the site with the navigation,
// the content with its one level 1 heading, and the footer. A page gives its title and puts its
// sections in the default slot.
const props = defineProps<{
  /** The level 1 heading of the page, and the first part of the document title. */
  title: string
  /** The language of the title, when it is not the language of the site: the title of a brief is Norwegian. */
  titleLang?: string
  /** One or two sentences under the heading that say what the page is. Backticks mark code. */
  lead?: string
}>()

/** The parts of the site. `/evals` is filled by the eval results. */
const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/components', label: 'Components' },
  { to: '/tokens', label: 'Tokens' },
  { to: '/evals', label: 'Evals' },
]

const route = useRoute()

/** The part of the site a page is in: `/components/VdButton` is in `/components`. */
function isCurrent(to: string): boolean {
  return to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`)
}

useHead({ title: () => (route.path === '/' ? 'Varde: a design system for coding agents' : `${props.title} · Varde`) })

// Set once the page is interactive, so a test knows when a click will be heard.
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})
</script>

<template>
  <div
    class="shell"
    :data-hydrated="hydrated ? '' : undefined"
  >
    <a
      class="shell__skip"
      href="#content"
    >Skip to content</a>
    <header class="shell__bar">
      <div class="shell__column shell__bar-row">
        <NuxtLink
          class="shell__name"
          to="/"
        >
          Varde
        </NuxtLink>
        <nav aria-label="Site">
          <ul class="shell__links">
            <li
              v-for="link in LINKS"
              :key="link.to"
            >
              <!-- The current part is named for assistive technology on every page inside it. -->
              <NuxtLink
                class="shell__link"
                :class="{ 'shell__link--current': isCurrent(link.to) }"
                :to="link.to"
                :aria-current="isCurrent(link.to) ? 'page' : undefined"
              >
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </div>
    </header>
    <main
      id="content"
      class="shell__column shell__content"
      tabindex="-1"
    >
      <VdStack gap="2xl">
        <div class="shell__measure">
          <VdStack gap="m">
            <VdHeading
              :level="1"
              :lang="titleLang"
            >
              {{ title }}
            </VdHeading>
            <VdText
              v-if="lead"
              size="l"
              tone="subtle"
            >
              <InlineText :text="lead" />
            </VdText>
          </VdStack>
        </div>
        <slot />
      </VdStack>
    </main>
    <footer class="shell__footer">
      <div class="shell__column">
        <VdText
          size="s"
          tone="subtle"
        >
          Varde is a made-up design system, built to show how a design system can be made ready for coding agents.
        </VdText>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/*
 * The footer sits at the bottom of the window on a page shorter than it. The one column is as
 * wide as the window and no wider, whatever is in it: a table or a block of code that needs more
 * scrolls inside its own box.
 */
.shell {
  display: grid;
  grid-template-rows: auto 1fr auto;
  grid-template-columns: minmax(0, 1fr);
  min-block-size: 100dvh;
}

/*
 * The column every part of the page is in. It is wider than the measure of a line of text, so a
 * table and an example have room, and text inside it is held to the measure by `shell__measure`.
 */
.shell__column {
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: calc(var(--vd-size-content-max) * 1.4);
  margin-inline: auto;
  padding-inline: var(--vd-space-l);
}

.shell__measure {
  max-inline-size: var(--vd-size-content-max);
}

/* Out of sight until it has keyboard focus, then on top of the bar. */
.shell__skip {
  position: absolute;
  inset-block-start: var(--vd-space-s);
  inset-inline-start: var(--vd-space-s);
  z-index: 1;
  padding: var(--vd-space-s) var(--vd-space-m);
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-m);
  background-color: var(--vd-color-surface-raised);
  color: var(--vd-color-text-action);
  font-weight: var(--vd-font-weight-medium);
}

.shell__skip:not(:focus) {
  inline-size: 1px;
  block-size: 1px;
  padding: 0;
  overflow: hidden;
  border: 0;
  clip-path: inset(50%);
  white-space: nowrap;
}

.shell__bar {
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
}

/* The name and the navigation on one line, and on two where one is too narrow for both. */
.shell__bar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  column-gap: var(--vd-space-xl);
}

.shell__name {
  padding-block: var(--vd-space-m);
  color: var(--vd-color-text-default);
  font-size: var(--vd-font-size-l);
  font-weight: var(--vd-font-weight-bold);
  text-decoration: none;
}

.shell__links {
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--vd-space-l);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* The parts are side by side, so the space the base styles put above a list item is taken off. */
.shell__links li {
  margin: 0;
}

/* The line under the current part lies on the border of the bar. */
.shell__link {
  display: block;
  padding-block: var(--vd-space-m);
  border-block-end: var(--vd-border-width-strong) solid transparent;
  color: var(--vd-color-text-subtle);
  text-decoration: none;
}

.shell__link:hover,
.shell__name:hover {
  color: var(--vd-color-text-action);
}

.shell__link--current {
  border-block-end-color: var(--vd-color-border-action);
  color: var(--vd-color-text-default);
  font-weight: var(--vd-font-weight-medium);
}

.shell__content {
  padding-block: var(--vd-space-2xl) var(--vd-space-3xl);
}

/* Focus is moved here by the skip link. Nothing is drawn: the reader asked to be here. */
.shell__content:focus {
  outline: none;
}

.shell__footer {
  padding-block: var(--vd-space-l);
  border-block-start: var(--vd-border-width-default) solid var(--vd-color-border-default);
}

/* On a narrow screen the room at the sides goes to the content. */
@media (max-width: 30rem) {
  .shell__column {
    padding-inline: var(--vd-space-m);
  }

  .shell__content {
    padding-block: var(--vd-space-xl) var(--vd-space-2xl);
  }

  .shell__links {
    column-gap: var(--vd-space-m);
  }
}
</style>
