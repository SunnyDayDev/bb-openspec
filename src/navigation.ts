import { z } from 'zod'
import { sortOrders } from './catalog.ts'
import { effectiveSettings } from './preferences.ts'

const groupId = z.string().regex(/^(changes|specifications|(?:change|specs)\/(?!\.{1,2}$)[^/\\\0]+)$/)

export const navigation = z.strictObject({
  view: z.enum(['current', 'all']),
  sort: z.enum(sortOrders),
  // Two roots and at most two groups per change within the discovery budget.
  collapsed: z.array(groupId).max(40_002),
})

export type Navigation = z.infer<typeof navigation>

export function restoreNavigation(raw: unknown, settings = effectiveSettings(undefined)): Navigation {
  const read = (key: keyof Navigation) => raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.getOwnPropertyDescriptor(raw, key)?.value : undefined
  const { view, sort, collapsed } = navigation.shape
  return {
    view: view.safeParse(read('view')).data ?? settings.defaultView,
    sort: sort.safeParse(read('sort')).data ?? settings.defaultSort,
    collapsed: collapsed.safeParse(read('collapsed')).data ?? [],
  }
}
