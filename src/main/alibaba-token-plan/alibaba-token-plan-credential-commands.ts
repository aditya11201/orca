import type { AlibabaTokenPlanCredentialsStatus } from '../../shared/agent-accounts/usage-credentials/alibaba-token-plan-credentials-status'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { refreshAfterCredentialChange } from '../ipc/accounts/credential-change-rate-limit-refresh'
import {
  clearAlibabaTokenPlanCookie,
  getAlibabaTokenPlanCookieStatus,
  saveAlibabaTokenPlanCookie
} from './alibaba-token-plan-cookie-store'

type AlibabaTokenPlanUsageOwner = Pick<
  RateLimitService,
  'getAlibabaTokenPlanRegion' | 'invalidateAlibabaTokenPlanCredentialState' | 'refresh'
>

export async function getAlibabaTokenPlanCredentialsStatus(
  owner: AlibabaTokenPlanUsageOwner | null
): Promise<AlibabaTokenPlanCredentialsStatus> {
  return {
    ...(await getAlibabaTokenPlanCookieStatus()),
    region: owner?.getAlibabaTokenPlanRegion() ?? 'intl'
  }
}

export async function saveAlibabaTokenPlanSessionCookie(
  owner: AlibabaTokenPlanUsageOwner | null,
  cookie: unknown
): Promise<AlibabaTokenPlanCredentialsStatus> {
  if (typeof cookie !== 'string') {
    throw new Error('Enter a Cookie header value')
  }
  await saveAlibabaTokenPlanCookie(cookie)
  refreshAfterCredentialChange(
    owner,
    (rateLimits) => rateLimits.invalidateAlibabaTokenPlanCredentialState(),
    '[alibaba-token-plan] Failed to refresh usage after saving session cookie:'
  )
  return getAlibabaTokenPlanCredentialsStatus(owner)
}

export async function clearAlibabaTokenPlanSessionCookie(
  owner: AlibabaTokenPlanUsageOwner | null
): Promise<AlibabaTokenPlanCredentialsStatus> {
  await clearAlibabaTokenPlanCookie()
  refreshAfterCredentialChange(
    owner,
    (rateLimits) => rateLimits.invalidateAlibabaTokenPlanCredentialState(),
    '[alibaba-token-plan] Failed to refresh usage after clearing session cookie:'
  )
  return getAlibabaTokenPlanCredentialsStatus(owner)
}
