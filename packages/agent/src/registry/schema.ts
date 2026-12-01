import * as z from 'zod'

// The registry: one record for each component of `@varde/vue`, with what is read from the
// component and what is written about it in its meta file. These schemas are the one definition
// of its shape. The types are inferred from them, and `registry.schema.json` is exported from them.

/**
 * What the `$schema` of a registry holds. `registry.json` and `registry.schema.json` are written
 * side by side, so this is a reference an editor can follow from the one file to the other.
 */
export const REGISTRY_SCHEMA_ID = './registry.schema.json'

/** A sentence, or a name: text that is not empty and not only whitespace. */
const text = z.string().regex(/\S/)

/** A raw HTML element a component replaces. Every condition in `where` must hold. */
export const ReplacedElementSchema = z.object({
  element: text,
  where: z.array(z.object({ attribute: text, values: z.array(z.string()), orMissing: z.boolean().optional() })).optional(),
})

const RegistryPropSchema = z.object({
  name: text,
  type: text,
  /** The string literals of the type, when the type is a union of two or more string literals. */
  values: z.array(z.string()).optional(),
  required: z.boolean(),
  /** The default as it is written in the component: an expression, so a string has its quotes. */
  default: z.string().optional(),
  description: text,
  guidance: text.optional(),
})

export const RegistryComponentSchema = z.object({
  name: text,
  /** The statement that imports the component. */
  import: text,
  purpose: text,
  useWhen: z.array(text).min(1),
  avoidWhen: z.array(z.object({ situation: text, instead: text })),
  accessibility: z.array(text).min(1),
  composition: z.array(text),
  replaces: z.array(ReplacedElementSchema),
  /** The declared props. A `v-model` binding is under `models`, and no global attribute is here. */
  props: z.array(RegistryPropSchema),
  /** The `v-model` bindings. `modelValue` is the one a plain `v-model` binds. */
  models: z.array(z.object({ name: text, type: text, description: text })),
  /** The events, without the `update:` event of a model. */
  events: z.array(z.object({ name: text, payload: z.string(), description: text, guidance: text.optional() })),
  slots: z.array(z.object({ name: text, description: text, guidance: text.optional() })),
  /** What a template ref to the component can be asked to do. */
  exposed: z.array(z.object({ name: text, type: text, description: text })),
  /** `file` is the example's file name without `.vue`, and `source` is the text of the file. */
  examples: z.array(z.object({ file: text, title: text, shows: text, source: text })),
})

export const RegistrySchema = z.object({
  $schema: z.literal(REGISTRY_SCHEMA_ID),
  package: z.object({ name: z.literal('@varde/vue'), version: text }),
  /** Sorted by name. */
  components: z.array(RegistryComponentSchema),
})

export type Registry = z.infer<typeof RegistrySchema>
export type RegistryComponent = z.infer<typeof RegistryComponentSchema>
export type RegistryProp = z.infer<typeof RegistryPropSchema>
