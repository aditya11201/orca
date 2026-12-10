import type { StatusBarItem } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function getAlibabaTokenPlanStatusBarToggleSearchEntry(): {
  id: StatusBarItem
  title: string
  description: string
  keywords: string[]
  toggleDescription: string
} {
  return {
    id: 'alibaba-token-plan',
    title: translate(
      'auto.components.settings.appearance.search.alibabaTokenPlanTitle',
      'Alibaba Token Plan usage'
    ),
    description: translate(
      'auto.components.settings.appearance.search.alibabaTokenPlanDescription',
      'Show your Alibaba Token Plan (QwenCloud) quota usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.896eb53fd4',
        'status bar'
      ),
      ...translateSearchKeyword('auto.components.settings.appearance.search.alibaba', 'alibaba'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.qwen', 'qwen'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.alibabaTokenPlanTitle',
        'Alibaba Token Plan usage'
      )
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.alibabaTokenPlanToggleDescription',
      'Show Alibaba Token Plan (QwenCloud) quota usage.'
    )
  }
}
