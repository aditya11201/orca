import { useState } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { runWithFinally } from '@/lib/run-with-finally'
import {
  AlertTriangle,
  ExternalLink,
  HelpCircle,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldCheck
} from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import { useNow } from '../../../../lib/window-activity/use-now'
import { useAppStore } from '../../../../store/index'
import type { FeatureInteractionId } from '../../../../../../shared/feature-education/interactions/feature-interaction-catalog'
import type {
  AlibabaTokenPlanRegion,
  ProviderRateLimits
} from '../../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { normalizeUsagePercentageDisplay } from '../../../../../../shared/agent-usage/display/usage-percentage-display'
import { hasUsageData } from '../../../../../../shared/agent-usage/display/usage-provider-windows'
import { Badge } from '../../../ui/badge'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { Label } from '../../../ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '../../../ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui/select'
import { AlibabaTokenPlanIcon } from '../../../status-bar/accounts/provider-icons'
import { ProviderPanel } from '../../../status-bar/usage/provider-usage-panel'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import {
  ACCOUNTS_ALIBABA_TOKEN_PLAN_SECTION_ID,
  ALIBABA_TOKEN_PLAN_ROW_SEARCH_KEYWORDS,
  getAccountsAlibabaTokenPlanUsageRowSearchEntry
} from '../accounts-alibaba-token-plan-search'
import { useAlibabaTokenPlanCredentials } from './use-alibaba-token-plan-credentials'
import { usageCredentialAccessNotice, type UsageCredentialHost } from './usage-credential-host'
import type { UsageHostSettingsModel } from './use-usage-host-settings'

const CONSOLE_URLS: Record<AlibabaTokenPlanRegion, string> = {
  intl: 'https://home.qwencloud.com/analytics/token-plan/individual?region=ap-southeast-1',
  cn: 'https://bailian.console.aliyun.com/cn-beijing?tab=plan'
}

function CookieCopyHelpPopover({ consoleUrl }: { consoleUrl: string }): React.JSX.Element {
  const t = useTranslate()
  const steps = [
    t(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.stepOpen',
      'Open {{url}} in your browser and sign in.',
      { url: consoleUrl }
    ),
    t('auto.components.settings.AlibabaTokenPlanAccountsSection.stepDevTools', 'Open DevTools.'),
    t(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.stepNetwork',
      'Go to the Network tab and reload the page.'
    ),
    t(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.stepFilter',
      'Filter for api.json and select the tokenplan/personal/api/v2/usage request.'
    ),
    t(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.stepCopy',
      'Under Request Headers, copy the Cookie value.'
    ),
    t(
      'auto.components.settings.AlibabaTokenPlanAccountsSection.stepSave',
      'Paste it here and click Save.'
    )
  ]
  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-1">
        <p className="font-medium">
          {t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.howToCopyTitle',
            'How to copy the cookie'
          )}
        </p>
        <p className="text-muted-foreground">
          {t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.howToCopyNote',
            'Stored encrypted on this host and sent only to the selected Alibaba Token Plan console endpoint.'
          )}
        </p>
      </div>
      <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  )
}

export function AlibabaTokenPlanAccountsSection({
  host,
  usageSettings,
  alibabaTokenPlanRateLimits,
  recordFeatureInteraction
}: {
  host: UsageCredentialHost
  usageSettings: UsageHostSettingsModel
  alibabaTokenPlanRateLimits: ProviderRateLimits | null
  recordFeatureInteraction: (feature: FeatureInteractionId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const refreshRateLimits = useAppStore((s) => s.refreshRateLimits)
  const usagePercentageDisplay = normalizeUsagePercentageDisplay(
    useAppStore((s) => s.usagePercentageDisplay)
  )
  const { status, access, cookieDraft, setCookieDraft, credentialBusy, saveCookie, clearCookie } =
    useAlibabaTokenPlanCredentials(alibabaTokenPlanRateLimits?.updatedAt, host.owner)
  const [refreshing, setRefreshing] = useState(false)
  const now = useNow(60_000)

  const settings = usageSettings.settings
  const activeRegion: AlibabaTokenPlanRegion =
    settings?.alibabaTokenPlanEndpoint === 'cn' ? 'cn' : 'intl'
  const consoleUrl = CONSOLE_URLS[activeRegion]
  const webClient = isWebClientLocation()
  const credentialEditable = !webClient && access === 'ready'
  const accessNotice = usageCredentialAccessNotice(host, access, t)
  const cookieConfigured = status?.cookieConfigured === true
  const isStaleToken =
    alibabaTokenPlanRateLimits?.status === 'error' &&
    alibabaTokenPlanRateLimits.usageMetadata?.failureKind === 'stale-token'
  const otherError =
    !isStaleToken && alibabaTokenPlanRateLimits?.status === 'error'
      ? (alibabaTokenPlanRateLimits.error ?? null)
      : null
  const showQuotaDetails =
    alibabaTokenPlanRateLimits !== null && hasUsageData(alibabaTokenPlanRateLimits)
  const updatedAt = alibabaTokenPlanRateLimits?.updatedAt ?? 0
  const lastUpdatedText =
    updatedAt > 0
      ? now - updatedAt < 60_000
        ? t('auto.components.settings.AlibabaTokenPlanAccountsSection.justNow', 'just now')
        : formatUiRelativeTime(-Math.max(0, now - updatedAt), intlLocale)
      : null

  const handleRegionChange = (value: string): void => {
    if ((value !== 'intl' && value !== 'cn') || value === activeRegion) {
      return
    }
    recordFeatureInteraction('usage-tracking')
    void usageSettings.update({ alibabaTokenPlanEndpoint: value })
  }

  const handleRefreshUsage = async (): Promise<void> => {
    setRefreshing(true)
    await runWithFinally(
      () => refreshRateLimits(),
      () => setRefreshing(false)
    )
  }

  return (
    <div id={ACCOUNTS_ALIBABA_TOKEN_PLAN_SECTION_ID} className="scroll-mt-6">
      <SettingsGroup
        title={
          <span className="flex items-center gap-2">
            <AlibabaTokenPlanIcon size={16} />
            {t(
              'auto.components.settings.AlibabaTokenPlanAccountsSection.title',
              'Alibaba Token Plan'
            )}
          </span>
        }
        description={t(
          'auto.components.settings.AlibabaTokenPlanAccountsSection.subtitle',
          'Track your QwenCloud / Bailian Token Plan quota usage in the status bar.'
        )}
        action={
          <a
            href={consoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {t('auto.components.settings.AccountsPane.0d8e77bc40', 'Open console')}
            <ExternalLink className="size-3" />
          </a>
        }
      >
        <div className="flex items-start gap-3 py-3">
          <ShieldCheck
            className={cn(
              'mt-0.5 size-4 shrink-0',
              cookieConfigured ? 'text-foreground' : 'text-muted-foreground'
            )}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            {accessNotice ? (
              <p className="text-xs font-medium">{accessNotice}</p>
            ) : (
              <p className="text-xs font-medium">
                {cookieConfigured
                  ? t(
                      'auto.components.settings.AlibabaTokenPlanAccountsSection.cookieStored',
                      'Session cookie saved'
                    )
                  : t(
                      'auto.components.settings.AlibabaTokenPlanAccountsSection.notConfigured',
                      'No session cookie saved'
                    )}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.AlibabaTokenPlanAccountsSection.storageHelp',
                'Encrypted on disk and sent only to the selected QwenCloud or Bailian console gateway.'
              )}
            </p>
            {otherError ? <p className="text-xs text-destructive">{otherError}</p> : null}
          </div>
          {host.label === null ? (
            <Button
              variant="outline"
              size="xs"
              disabled={refreshing}
              onClick={() => void handleRefreshUsage()}
              className="shrink-0"
            >
              {refreshing ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <RefreshCw className="size-3" />
              )}
              {t(
                'auto.components.settings.AlibabaTokenPlanAccountsSection.refreshUsage',
                'Refresh usage'
              )}
            </Button>
          ) : null}
        </div>

        {isStaleToken ? (
          <div className="mb-3 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <p>
              {t(
                'auto.components.settings.AlibabaTokenPlanAccountsSection.expiredBanner',
                'Your Alibaba Token Plan session cookie expired. Open the console, copy a fresh Cookie header, and click Replace.'
              )}
            </p>
          </div>
        ) : null}

        <SearchableSetting
          title={t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.regionTitle',
            'Region'
          )}
          description={t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.regionDescription',
            'Choose International (QwenCloud ap-southeast-1) or China (Bailian cn-beijing).'
          )}
          keywords={ALIBABA_TOKEN_PLAN_ROW_SEARCH_KEYWORDS}
          className="space-y-2 py-3"
        >
          <Label htmlFor="alibaba-token-plan-region">
            {t('auto.components.settings.AlibabaTokenPlanAccountsSection.regionTitle', 'Region')}
          </Label>
          <Select
            value={activeRegion}
            onValueChange={handleRegionChange}
            disabled={credentialBusy || settings === null}
          >
            <SelectTrigger id="alibaba-token-plan-region" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="intl">
                {t(
                  'auto.components.settings.AlibabaTokenPlanAccountsSection.regionIntl',
                  'International — QwenCloud (ap-southeast-1)'
                )}
              </SelectItem>
              <SelectItem value="cn">
                {t(
                  'auto.components.settings.AlibabaTokenPlanAccountsSection.regionCn',
                  'China — Bailian (cn-beijing)'
                )}
              </SelectItem>
            </SelectContent>
          </Select>
        </SearchableSetting>

        <SearchableSetting
          title={t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.cookieTitle',
            'Console session cookie'
          )}
          description={t(
            'auto.components.settings.AlibabaTokenPlanAccountsSection.cookieDescription',
            'Paste the Cookie request header from api.json (tokenplan/personal/api/v2/usage).'
          )}
          keywords={ALIBABA_TOKEN_PLAN_ROW_SEARCH_KEYWORDS}
          className="space-y-2 py-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="alibaba-token-plan-cookie">
                {t(
                  'auto.components.settings.AlibabaTokenPlanAccountsSection.cookieTitle',
                  'Console session cookie'
                )}
              </Label>
              <Badge variant={cookieConfigured ? 'secondary' : 'outline'}>
                {cookieConfigured ? <Lock className="size-3" /> : <LockOpen className="size-3" />}
                {cookieConfigured
                  ? t('auto.components.settings.AlibabaTokenPlanAccountsSection.saved', 'Saved')
                  : t(
                      'auto.components.settings.AlibabaTokenPlanAccountsSection.notSaved',
                      'Not saved'
                    )}
              </Badge>
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost-muted" size="xs">
                  <HelpCircle className="size-3" />
                  {t('auto.components.settings.AccountsPane.43d7a45b97', 'How to copy')}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" side="bottom" sideOffset={6} className="w-80">
                <CookieCopyHelpPopover consoleUrl={consoleUrl} />
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex gap-2">
            <Input
              id="alibaba-token-plan-cookie"
              type="password"
              disabled={credentialBusy || !credentialEditable}
              value={cookieDraft}
              onChange={(e) => setCookieDraft(e.target.value)}
              placeholder={t(
                'auto.components.settings.AlibabaTokenPlanAccountsSection.cookiePlaceholder',
                'Paste the Cookie header from DevTools'
              )}
              spellCheck={false}
              className="flex-1"
            />
            <Button
              size="xs"
              onClick={() => void saveCookie()}
              disabled={credentialBusy || !credentialEditable || !cookieDraft.trim()}
              className="shrink-0"
            >
              {credentialBusy ? <Loader2 className="size-3 animate-spin" /> : null}
              {cookieConfigured
                ? t('auto.components.settings.AlibabaTokenPlanAccountsSection.replace', 'Replace')
                : t('auto.components.settings.AlibabaTokenPlanAccountsSection.save', 'Save')}
            </Button>
            {cookieConfigured ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void clearCookie()}
                disabled={credentialBusy || !credentialEditable}
                className="shrink-0"
              >
                {t(
                  'auto.components.settings.AlibabaTokenPlanAccountsSection.forgetCookie',
                  'Forget cookie'
                )}
              </Button>
            ) : null}
          </div>
        </SearchableSetting>

        {showQuotaDetails ? (
          <SearchableSetting
            {...getAccountsAlibabaTokenPlanUsageRowSearchEntry()}
            className="space-y-2 py-3 text-xs"
          >
            <ProviderPanel
              p={alibabaTokenPlanRateLimits}
              embedded
              usagePercentageDisplay={usagePercentageDisplay}
            />
            {lastUpdatedText ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  'auto.components.settings.AlibabaTokenPlanAccountsSection.lastUpdated',
                  'Last updated {{time}}',
                  { time: lastUpdatedText }
                )}
              </p>
            ) : null}
          </SearchableSetting>
        ) : null}
      </SettingsGroup>
    </div>
  )
}
