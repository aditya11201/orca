import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  clearAlibabaTokenPlanSessionCookie,
  getAlibabaTokenPlanCredentialsStatus,
  saveAlibabaTokenPlanSessionCookie
} from '../../alibaba-token-plan/alibaba-token-plan-credential-commands'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'

export function registerAlibabaTokenPlanCredentialsHandlers(
  rateLimits: RateLimitService | null,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('alibabaTokenPlanCredentials:getStatus', () =>
    getAlibabaTokenPlanCredentialsStatus(rateLimits)
  )
  ipc.handle('alibabaTokenPlanCredentials:saveCookie', (_event, cookie: unknown) =>
    saveAlibabaTokenPlanSessionCookie(rateLimits, cookie)
  )
  ipc.handle('alibabaTokenPlanCredentials:clearCookie', () =>
    clearAlibabaTokenPlanSessionCookie(rateLimits)
  )
}
