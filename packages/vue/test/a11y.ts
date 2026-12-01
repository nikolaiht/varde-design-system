import axe from 'axe-core'

/** The axe rule tags that together make up WCAG 2.2, levels A and AA. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const THEMES = ['light', 'dark'] as const

/**
 * Ends the transitions that are running. A theme switch starts one on every element that
 * transitions a colour, and axe would otherwise read a colour from somewhere between the themes.
 */
function finishTransitions(): void {
  // Asking for the animations applies the pending style change, which is what starts them.
  for (const animation of document.getAnimations())
    if (animation instanceof CSSTransition) animation.finish()
}

function describe(theme: string, violation: axe.Result): string {
  const nodes = violation.nodes.map((node) => {
    const summary = (node.failureSummary ?? '').replaceAll('\n', '\n    ')
    return `  ${node.html}\n    ${summary}`
  })
  return [`[${theme}] ${violation.id}: ${violation.help}`, ...nodes].join('\n')
}

/**
 * Runs axe on `root` (the whole page body when left out) against WCAG 2.2 A and AA, once in the
 * light theme and once in the dark theme, and fails if either run finds a violation.
 *
 * The failure names, for each violation, the theme, the rule id, the rule's help text, and the
 * HTML of every element that breaks it with axe's summary of what to fix.
 *
 * The theme is forced with `data-theme` on `<html>`. Whatever was there before is put back, and
 * the page has its own colours again, before this returns or throws.
 */
export async function expectNoAxeViolations(root: Element = document.body): Promise<void> {
  const html = document.documentElement
  const themeBefore = html.getAttribute('data-theme')
  const found: string[] = []
  try {
    for (const theme of THEMES) {
      html.setAttribute('data-theme', theme)
      finishTransitions()
      const { violations } = await axe.run(root, {
        runOnly: { type: 'tag', values: WCAG_TAGS },
        resultTypes: ['violations'],
      })
      found.push(...violations.map((violation) => describe(theme, violation)))
    }
  } finally {
    if (themeBefore === null) html.removeAttribute('data-theme')
    else html.setAttribute('data-theme', themeBefore)
    finishTransitions()
  }
  if (found.length > 0) throw new Error(`axe found accessibility violations:\n\n${found.join('\n\n')}`)
}
