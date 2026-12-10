import type { SettingsSearchEntry } from '../search/settings-search'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const ACCOUNTS_ALIBABA_TOKEN_PLAN_SECTION_ID = 'accounts-alibaba-token-plan'

export const getAccountsAlibabaTokenPlanSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: ACCOUNTS_ALIBABA_TOKEN_PLAN_SECTION_ID,
    title: translate(
      'auto.components.settings.accounts.search.alibabaTokenPlan.title',
      'Alibaba Token Plan'
    ),
    description: translate(
      'auto.components.settings.accounts.search.alibabaTokenPlan.description',
      'Track your Alibaba Token Plan (QwenCloud / Bailian) quota usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.alibabaTokenPlan.kw.alibaba',
        'alibaba'
      ),
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.alibabaTokenPlan.kw.qwen',
        'qwen'
      ),
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.alibabaTokenPlan.kw.qwencloud',
        'qwencloud'
      ),
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.alibabaTokenPlan.kw.bailian',
        'bailian'
      ),
      ...translateSearchKeyword(
        'auto.components.settings.accounts.search.alibabaTokenPlan.kw.tokenPlan',
        'token plan'
      ),
      ...translateSearchKeyword('auto.components.settings.accounts.search.61f7d1fcbe', 'cookie'),
      ...translateSearchKeyword('auto.components.settings.accounts.search.c759741d77', 'quota'),
      ...translateSearchKeyword('auto.components.settings.accounts.search.86edc96bc9', 'status bar')
    ]
  }
])

export const ALIBABA_TOKEN_PLAN_ROW_SEARCH_KEYWORDS = [
  'alibaba',
  'qwen',
  'qwencloud',
  'bailian',
  'token plan',
  'cookie',
  'session',
  'quota',
  'credits',
  'region',
  'status bar'
]

export const getAccountsAlibabaTokenPlanUsageRowSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry => ({
    title: translate(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.usageTitle',
      'Current quota'
    ),
    description: translate(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.usageDescription',
      'Live quota usage and monthly credits for your Alibaba Token Plan account.'
    ),
    keywords: ALIBABA_TOKEN_PLAN_ROW_SEARCH_KEYWORDS
  })
)
