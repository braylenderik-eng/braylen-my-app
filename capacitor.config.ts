import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.playportalwars.app",
  appName: "Portal Wars",
  webDir: "out",
  backgroundColor: "#0b101c",
  plugins: {
    SplashScreen: { backgroundColor: "#0b101c", launchShowDuration: 500, launchAutoHide: true, showSpinner: false },
    StatusBar: { style: "DARK", backgroundColor: "#0b101c", overlaysWebView: false },
  },
};

export default config;
