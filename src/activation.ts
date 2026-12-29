import { navigation } from './navigation.ts'
import { classify } from './catalog.ts'
import { z } from 'zod'

export const activation = z.enum(['absent', 'empty', 'detected', 'unavailable'])

const inventory = z.strictObject({
  partial: z.boolean(),
  documents: z.array(z.strictObject({
    path: z.string().refine(path => !!classify(path)), mtimeMs: z.number().nullable(),
  })),
})
const unavailable = z.literal('unavailable')
export const catalog = z.union([unavailable, inventory])
const scopeId = z.string().regex(/^[a-f0-9]{64}$/)

const input = z.strictObject({ threadId: z.string().min(1), environmentId: z.string().min(1) })

export const queries = {
  activation: { input, output: activation },
  catalog: {
    input,
    output: z.union([unavailable, inventory.extend({ scopeId, navigation, storageError: z.boolean() })]),
  },
  saveNavigation: {
    input: input.extend({ scopeId, navigation }),
    output: z.enum(['saved', 'unavailable']),
  },
}
