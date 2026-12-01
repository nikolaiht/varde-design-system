// The shape of a `*.meta.ts` file: what is written by hand about a component, beside it. The
// build of `@varde/agent` merges it with what it reads from the component itself and checks the
// two against each other. This file is types only, and neither it nor a meta file is published
// with `@varde/vue`.

/** A raw HTML element a component replaces. Every condition in `where` must hold. */
export interface ReplacedElement {
  element: string
  where?: { attribute: string; values: string[]; orMissing?: boolean }[]
}

export interface ComponentMeta<Props> {
  /** One sentence: what the component is. */
  purpose: string
  useWhen: string[]
  /** `instead` names a component or says "structural HTML with tokens". */
  avoidWhen: { situation: string; instead: string }[]
  /** What the caller has to do for the result to be accessible. */
  accessibility: string[]
  /** How it is used together with other Varde components. */
  composition: string[]
  replaces: ReplacedElement[]
  /** Guidance on a prop beyond its JSDoc. The keys must be props of the component. */
  props?: { [K in keyof Props]?: string }
  /** Guidance on a slot or an event, by name. Checked against the extraction at build time. */
  slots?: Record<string, string>
  events?: Record<string, string>
  /** `file` is the example's file name without `.vue`. */
  examples: { file: string; title: string; shows: string }[]
}
