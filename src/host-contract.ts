import { catalogHint, relevant } from './monitoring.ts'
import { defineRpcContract } from '@get-bb/plugin-sdk'
import { activation, catalog, documentPath, documentResult } from './activation.ts'
import { z } from 'zod'

const id = z.string().min(1)
export const hostSignals = {
  files: { payload: z.discriminatedUnion('kind', [
    z.strictObject({ id, kind: z.literal('changed'), paths: z.array(z.string().refine(relevant)) }),
    z.strictObject({ id, kind: z.enum(['rescan-required', 'watch-error']) }),
  ]) },
}

export const hostContract = defineRpcContract({
  watch: { input: z.strictObject({ root: z.string().min(1), id }), output: z.boolean() },
  unwatch: { input: z.strictObject({ id }), output: z.null() },
  document: {
    input: z.strictObject({ root: z.string().min(1), path: documentPath }),
    output: documentResult,
  },
  catalog: {
    input: z.strictObject({
      root: z.string().min(1),
      identities: z.literal(true).optional(),
      paths: z.array(z.string().refine(path => path !== 'openspec' && catalogHint(path))).optional(),
    }),
    output: catalog,
  },
  probe: {
    input: z.strictObject({ root: z.string().min(1) }),
    output: activation,
  },
})
