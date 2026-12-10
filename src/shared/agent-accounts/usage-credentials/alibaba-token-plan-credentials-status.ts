import type { AlibabaTokenPlanRegion } from '../../agent-usage/rate-limits/rate-limit-types'

export type AlibabaTokenPlanCredentialsStatus = {
  cookieConfigured: boolean
  storageProtected: boolean
  region: AlibabaTokenPlanRegion
}

export type AlibabaTokenPlanUsageSettings = {
  alibabaTokenPlanEndpoint: AlibabaTokenPlanRegion
}
