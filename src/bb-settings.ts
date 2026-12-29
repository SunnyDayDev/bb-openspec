import { sortOrders } from './catalog.ts'
import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { messages } from './messages.ts'
import { defaults, effectiveSettings } from './preferences.ts'

// Register only when the plugin implements the corresponding actions.
export function definePreferences(settings: BbPluginApi['settings'], locale?: string) {
  const labels = messages(locale).settings
  const handle = settings.define({
    defaultView: {
      type: 'select', label: labels.defaultView, default: defaults.defaultView,
      options: ['current', 'all'], experimental_optionLabels: labels.views,
    },
    defaultSort: {
      type: 'select', label: labels.defaultSort, default: defaults.defaultSort,
      options: [...sortOrders], experimental_optionLabels: labels.sorts,
    },
    attachOnAgentEdit: {
      type: 'boolean', label: labels.attachOnAgentEdit, default: defaults.attachOnAgentEdit,
    },
    attachOnReview: {
      type: 'boolean', label: labels.attachOnReview, default: defaults.attachOnReview,
    },
  })
  return async () => effectiveSettings(await handle.get())
}
