import { useId } from 'vue'

/**
 * The ids that tie a form field together: the input its label points at, and the description
 * and the error message the input is described by. They are unique for each component instance.
 * With `overrideId`, an id the caller chose, that id is the input's, so a link to it from
 * elsewhere in the page lands on the input, and the other two are made from it.
 */
export function useFieldIds(overrideId?: string): { inputId: string; descriptionId: string; errorId: string } {
  const id = useId()
  const base = overrideId ?? id
  return {
    inputId: overrideId ?? `${id}-input`,
    descriptionId: `${base}-description`,
    errorId: `${base}-error`,
  }
}

/**
 * The value of `aria-describedby`: the ids that are present, in the order given, or nothing at
 * all when there are none, so the attribute is left out and not set empty.
 */
export function describedBy(ids: Array<string | false | undefined>): string | undefined {
  const present = ids.filter(Boolean)
  return present.length > 0 ? present.join(' ') : undefined
}
