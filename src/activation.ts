import { z } from 'zod'

export const activation = z.enum(['absent', 'empty', 'detected', 'unavailable'])

export const queries = {
  activation: {
    input: z.strictObject({ threadId: z.string().min(1), environmentId: z.string().min(1) }),
    output: activation,
  },
}
