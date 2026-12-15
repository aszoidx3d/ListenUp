import { log } from "./logger";

export function initBundleStampLog(): () => void {
  if (typeof window === "undefined") return () => {};
  return (
    window.listenupElectron?.onBundleStamp?.((line) =>
      log("gray", "bundle", line),
    ) ?? (() => {})
  );
}
