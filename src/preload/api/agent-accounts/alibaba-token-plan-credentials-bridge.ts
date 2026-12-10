import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type { AlibabaTokenPlanCredentialsStatus } from '../../../shared/agent-accounts/usage-credentials/alibaba-token-plan-credentials-status'

export const alibabaTokenPlanCredentialsApi = {
  getStatus: (): Promise<AlibabaTokenPlanCredentialsStatus> =>
    ipcRenderer.invoke('alibabaTokenPlanCredentials:getStatus'),
  saveCookie: (cookie: string): Promise<AlibabaTokenPlanCredentialsStatus> =>
    ipcRenderer.invoke('alibabaTokenPlanCredentials:saveCookie', cookie),
  clearCookie: (): Promise<AlibabaTokenPlanCredentialsStatus> =>
    ipcRenderer.invoke('alibabaTokenPlanCredentials:clearCookie')
} satisfies PreloadApi['alibabaTokenPlanCredentials']
