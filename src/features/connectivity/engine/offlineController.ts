// Listen Up never displays offline/connection-warning UI.
// Downloads, local files, and saved tracks still work without a connection;
// no offline mode, probes, toasts, modals, or reconnect timers are activated.
import { OFFLINE_MODE_KEY } from "../store/offlineModeStore";

export function enterOfflineMode(): void {}

export async function goOnline(): Promise<boolean> {
  return true;
}

export function presentDetectedIssue(): void {}

export function noteYoutubeTrouble(): void {}

export async function retryConnection(): Promise<boolean> {
  return true;
}

export function enterOfflineForIssue(): void {}

export function initOfflineMode(): void {
  try {
    localStorage.removeItem(OFFLINE_MODE_KEY);
  } catch {}
}
