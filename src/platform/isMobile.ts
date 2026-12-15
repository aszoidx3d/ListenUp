import { Capacitor } from "@capacitor/core";

export const IS_MOBILE = Capacitor.getPlatform() === "android";
