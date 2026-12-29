import { defineRpcContract } from '@get-bb/plugin-sdk'
import { z } from 'zod'

export const hostContract = defineRpcContract({
  probe: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: z.enum(['absent', 'empty', 'detected', 'unavailable']),
  },
})
