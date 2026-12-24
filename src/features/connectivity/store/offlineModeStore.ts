import { create } from "zustand";
import { probeConnection } from "../lib/probe";
import {
  classifyConnection,
  connectionIssue,
  issueGroup,
  youtubeReach,
  type ConnectionIssue,
  type ConnectionVerdict,
  type IssueGroup,
  type YoutubeReach,
} from "../lib/classify";

export const OFFLINE_MODE_KEY = "listenup_offline_mode";
export const OFFLINE_UNAVAILABLE_MESSAGE = "Not saved on this device";

export type OfflineSource = "auto" | "manual";

interface OfflineModeState {
  offline: boolean;
  source: OfflineSource | null;
  reason: IssueGroup | null;
  verdict: ConnectionVerdict | null;
  youtube: YoutubeReach;
  country: string | null;
  checking: boolean;
  checkedAt: number | null;
  issue: ConnectionIssue | null;
  dismissed: IssueGroup[];
  enter: (source: OfflineSource, reason?: IssueGroup | null) => void;
  leave: () => void;
  check: () => Promise<ConnectionVerdict>;
  detectedIssue: () => ConnectionIssue | null;
  openIssue: (issue: ConnectionIssue) => boolean;
  closeIssue: () => void;
  dismissIssue: () => void;
}

function persistManual(_on: boolean): void {
  try {
    localStorage.removeItem(OFFLINE_MODE_KEY);
  } catch {}
}

export function readManualOfflineMode(): boolean {
  return false;
}

let inFlight: Promise<ConnectionVerdict> | null = null;

export const useOfflineModeStore = create<OfflineModeState>((set, get) => ({
  offline: false,
  source: null,
  reason: null,
  verdict: null,
  youtube: "unknown",
  country: null,
  checking: false,
  checkedAt: null,
  issue: null,
  dismissed: [],

  enter: (_source, _reason = null) => {
    persistManual(false);
    set({ offline: false, source: null, reason: null, issue: null });
  },

  leave: () => {
    persistManual(false);
    set({ offline: false, source: null, reason: null, issue: null });
  },

  check: () => {
    if (inFlight) return inFlight;
    set({ checking: true });
    inFlight = (async () => {
      try {
        const probe = await probeConnection();
        const verdict = classifyConnection(probe);
        const youtube = youtubeReach(probe);
        set({
          verdict,
          youtube: youtube === "unknown" ? get().youtube : youtube,
          country: probe.country ?? get().country,
          checkedAt: Date.now(),
        });
        return verdict;
      } finally {
        set({ checking: false });
        inFlight = null;
      }
    })();
    return inFlight;
  },

  detectedIssue: () => {
    const { verdict, youtube } = get();
    return verdict ? connectionIssue(verdict, youtube) : null;
  },

  openIssue: (_issue) => {
    return false;
  },

  closeIssue: () => set({ issue: null }),

  dismissIssue: () => {
    const { issue, dismissed } = get();
    if (!issue) return;
    const group = issueGroup(issue);
    set({
      issue: null,
      dismissed: dismissed.includes(group) ? dismissed : [...dismissed, group],
    });
  },
}));

export function isOfflineMode(): boolean {
  return useOfflineModeStore.getState().offline;
}

export function connectionToastsMuted(): boolean {
  const { offline, issue } = useOfflineModeStore.getState();
  return offline || issue === "server" || issue === "offline";
}
