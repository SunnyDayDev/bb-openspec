import { sortOrders } from './catalog.ts'

export const defaults = {
  defaultView: 'current',
  defaultSort: 'newest',
  attachOnAgentEdit: true,
  attachOnReview: true,
} as const

export function effectiveSettings(values: unknown) {
  const read = (key: keyof typeof defaults): unknown => {
    if (!values || typeof values !== 'object' || Array.isArray(values)) return
    return Object.getOwnPropertyDescriptor(values, key)?.value
  }
  const view = read('defaultView')
  const sort = read('defaultSort')
  const agent = read('attachOnAgentEdit')
  const review = read('attachOnReview')
  return {
    defaultView: view === 'all' || view === 'current' ? view : defaults.defaultView,
    defaultSort: sortOrders.find(order => order === sort) ?? defaults.defaultSort,
    attachOnAgentEdit: typeof agent === 'boolean' ? agent : defaults.attachOnAgentEdit,
    attachOnReview: typeof review === 'boolean' ? review : defaults.attachOnReview,
  } as const
}
