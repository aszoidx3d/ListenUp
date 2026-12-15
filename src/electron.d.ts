import type { ListenUpElectronApi } from "../electron/preload";

declare global {
  interface Window {
    listenupElectron?: ListenUpElectronApi;
  }
}

export {};
