import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { ProviderRateLimits } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { AlibabaTokenPlanAccountsSection } from '../../settings/accounts/usage/AlibabaTokenPlanAccountsSection'
import { LOCAL_USAGE_CREDENTIAL_HOST } from '../../settings/accounts/usage/usage-credential-host'
import { ProviderSegment } from './StatusBarProviderSegment'
import { ProviderPanel } from './provider-usage-panel'
import { UsageRosterPanel } from './UsageRosterPanel'

const NOW = Date.now()
const noop = (): void => {}

const alibabaTokenPlanOk: ProviderRateLimits = {
  provider: 'alibaba-token-plan',
  session: null,
  weekly: null,
  monthly: {
    usedPercent: 55.2,
    windowMinutes: 43_200,
    resetsAt: NOW + 12 * 24 * 60 * 60 * 1000,
    resetDescription: null
  },
  monthlyCredits: {
    used: 33_711,
    total: 45_000
  },
  updatedAt: NOW - 45_000,
  error: null,
  status: 'ok',
  usageMetadata: {
    source: 'web',
    lastSuccessfulSource: 'web',
    credentialSource: 'session-cookie'
  }
}

const alibabaTokenPlanExpired: ProviderRateLimits = {
  provider: 'alibaba-token-plan',
  session: null,
  weekly: null,
  monthly: null,
  monthlyCredits: null,
  updatedAt: NOW - 60_000,
  error: 'Alibaba Token Plan session expired. Replace the cookie in Settings.',
  status: 'error',
  usageMetadata: {
    source: 'web',
    failureKind: 'stale-token',
    credentialSource: 'session-cookie'
  }
}

const sampleClaude: ProviderRateLimits = {
  provider: 'claude',
  planType: 'max',
  session: {
    usedPercent: 24,
    windowMinutes: 300,
    resetsAt: NOW + 12_000_000,
    resetDescription: null
  },
  weekly: {
    usedPercent: 41,
    windowMinutes: 10_080,
    resetsAt: NOW + 300_000_000,
    resetDescription: null
  },
  updatedAt: NOW - 30_000,
  error: null,
  status: 'ok'
}

export const accountsUnconfigured = defineFixture({
  width: 640,
  setup: () => {
    window.api.alibabaTokenPlanCredentials = {
      getStatus: async () => ({
        cookieConfigured: false,
        storageProtected: true,
        region: 'intl'
      }),
      saveCookie: async () => ({
        cookieConfigured: true,
        storageProtected: true,
        region: 'intl'
      }),
      clearCookie: async () => ({
        cookieConfigured: false,
        storageProtected: true,
        region: 'intl'
      })
    }
  },
  render: () => (
    <div className="p-6">
      <AlibabaTokenPlanAccountsSection
        host={LOCAL_USAGE_CREDENTIAL_HOST}
        usageSettings={{ settings: { alibabaTokenPlanEndpoint: 'intl' }, update: async () => {} }}
        alibabaTokenPlanRateLimits={null}
        recordFeatureInteraction={noop}
      />
    </div>
  )
})

export const accountsOk = defineFixture({
  width: 640,
  setup: () => {
    window.api.alibabaTokenPlanCredentials = {
      getStatus: async () => ({
        cookieConfigured: true,
        storageProtected: true,
        region: 'intl'
      }),
      saveCookie: async () => ({
        cookieConfigured: true,
        storageProtected: true,
        region: 'intl'
      }),
      clearCookie: async () => ({
        cookieConfigured: false,
        storageProtected: true,
        region: 'intl'
      })
    }
  },
  render: () => (
    <div className="p-6">
      <AlibabaTokenPlanAccountsSection
        host={LOCAL_USAGE_CREDENTIAL_HOST}
        usageSettings={{ settings: { alibabaTokenPlanEndpoint: 'intl' }, update: async () => {} }}
        alibabaTokenPlanRateLimits={alibabaTokenPlanOk}
        recordFeatureInteraction={noop}
      />
    </div>
  )
})

export const accountsExpired = defineFixture({
  width: 640,
  setup: () => {
    window.api.alibabaTokenPlanCredentials = {
      getStatus: async () => ({
        cookieConfigured: true,
        storageProtected: true,
        region: 'intl'
      }),
      saveCookie: async () => ({
        cookieConfigured: true,
        storageProtected: true,
        region: 'intl'
      }),
      clearCookie: async () => ({
        cookieConfigured: false,
        storageProtected: true,
        region: 'intl'
      })
    }
  },
  render: () => (
    <div className="p-6">
      <AlibabaTokenPlanAccountsSection
        host={LOCAL_USAGE_CREDENTIAL_HOST}
        usageSettings={{ settings: { alibabaTokenPlanEndpoint: 'intl' }, update: async () => {} }}
        alibabaTokenPlanRateLimits={alibabaTokenPlanExpired}
        recordFeatureInteraction={noop}
      />
    </div>
  )
})

export const statusBarAndDetails = defineFixture({
  width: 560,
  render: () => (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-4 whitespace-nowrap rounded border border-border bg-[var(--bg-titlebar,var(--card))] px-3 py-1.5 text-[11px]">
        <ProviderSegment p={sampleClaude} display="remaining" mode="verbose" />
        <ProviderSegment p={alibabaTokenPlanOk} display="remaining" mode="verbose" />
      </div>
      <div className="flex items-center gap-4 whitespace-nowrap rounded border border-border bg-[var(--bg-titlebar,var(--card))] px-3 py-1.5 text-[11px]">
        <ProviderSegment p={alibabaTokenPlanOk} display="used" mode="verbose" />
        <ProviderSegment p={alibabaTokenPlanOk} display="remaining" mode="compact" />
        <ProviderSegment p={alibabaTokenPlanExpired} display="remaining" mode="verbose" />
      </div>
      <div className="w-[300px] rounded-lg border border-border bg-popover p-3.5 shadow-sm">
        <ProviderPanel p={alibabaTokenPlanOk} usagePercentageDisplay="remaining" />
      </div>
    </div>
  )
})

export const usageRoster = defineFixture({
  width: 460,
  render: () => (
    <div className="p-4">
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger asChild>
          <span className="sr-only">Usage</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[420px]" variant="picker">
          <UsageRosterPanel
            providers={[sampleClaude, alibabaTokenPlanOk]}
            display="remaining"
            statusBarUsageMode="verbose"
            onStatusBarUsageModeChange={noop}
            isRefreshing={false}
            onRefresh={noop}
            onOpenProvider={noop}
            onSignIn={noop}
            canSignIn={() => false}
            onManageAccounts={noop}
            onUsageDetails={noop}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
})

export const usageRosterExpired = defineFixture({
  width: 460,
  render: () => (
    <div className="p-4">
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger asChild>
          <span className="sr-only">Usage</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[420px]" variant="picker">
          <UsageRosterPanel
            providers={[sampleClaude, alibabaTokenPlanExpired]}
            display="remaining"
            statusBarUsageMode="verbose"
            onStatusBarUsageModeChange={noop}
            isRefreshing={false}
            onRefresh={noop}
            onOpenProvider={noop}
            onSignIn={noop}
            canSignIn={() => true}
            onManageAccounts={noop}
            onUsageDetails={noop}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
})
