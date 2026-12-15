import { Capacitor } from "@capacitor/core";
import { installAndroidBridge } from "./android-bridge";
import "./android.css";

if (Capacitor.isNativePlatform()) installAndroidBridge();
