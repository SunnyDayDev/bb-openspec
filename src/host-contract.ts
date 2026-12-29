import { defineRpcContract } from '@get-bb/plugin-sdk'
import { activation } from './activation.ts'
import { z } from 'zod'

export const hostContract = defineRpcContract({
  probe: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: activation,
  },
})
