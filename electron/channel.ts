import path from "node:path";
import type { App } from "electron";

declare const __LISTENUP_CHANNEL__: string;

export const IS_STAGING = __LISTENUP_CHANNEL__ === "staging";

export function useChannelData(app: App): void {
  if (IS_STAGING) {
    app.setPath("userData", path.join(app.getPath("appData"), "Listen Up Staging"));
  }
}
