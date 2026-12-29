import { defineRpcContract } from '@get-bb/plugin-sdk'
import { activation, catalog } from './activation.ts'
import { z } from 'zod'

export const hostContract = defineRpcContract({
  catalog: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: catalog,
  },
  probe: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: activation,
  },
})
