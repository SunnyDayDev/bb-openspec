import { defineRpcContract } from '@get-bb/plugin-sdk'
import { activation, catalog, documentPath, documentResult } from './activation.ts'
import { z } from 'zod'

export const hostContract = defineRpcContract({
  document: {
    input: z.strictObject({ root: z.string().min(1), path: documentPath }),
    output: documentResult,
  },
  catalog: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: catalog,
  },
  probe: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: activation,
  },
})
