import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.aszoidx3d.listenup",
  appName: "Listen Up",
  webDir: "dist",
  server: { androidScheme: "https" },
  plugins: {
    // route fetch/XHR through native HTTP to bypass CORS (electron did this in main)
    CapacitorHttp: { enabled: true },
  },
};

export default config;
