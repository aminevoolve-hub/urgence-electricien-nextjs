import type { ExpoConfig } from "expo/config";

/**
 * White-label build configuration. Everything brand-specific that must be
 * known at build time (store name, bundle id, icon, splash colour) comes from
 * environment variables, so one codebase can ship an app per organization.
 * Colours, logo, rewards and branches are loaded at runtime from the database.
 */
const env = process.env;
const name = env.APP_NAME ?? "Quince Rewards";
const bundleId = env.APP_BUNDLE_ID ?? "ma.quince.rewards";

const config: ExpoConfig = {
  name,
  slug: env.APP_SLUG ?? "quince-rewards",
  version: env.APP_VERSION ?? "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: env.APP_SCHEME ?? "quincerewards",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: false,
    infoPlist: {
      NSLocationWhenInUseUsageDescription: "Votre position sert uniquement à afficher les établissements les plus proches.",
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      backgroundColor: env.APP_PRIMARY_COLOR ?? "#640A35",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "POST_NOTIFICATIONS"],
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
    predictiveBackGestureEnabled: false,
    config: env.GOOGLE_MAPS_ANDROID_API_KEY ? { googleMaps: { apiKey: env.GOOGLE_MAPS_ANDROID_API_KEY } } : undefined,
  },
  web: { output: "single", favicon: "./assets/images/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-localization",
    ["expo-splash-screen", { backgroundColor: env.APP_BACKGROUND_COLOR ?? "#F7F3E0", image: "./assets/images/splash-icon.png", imageWidth: 120 }],
    ["expo-notifications", { color: env.APP_PRIMARY_COLOR ?? "#640A35" }],
    ["expo-location", { locationWhenInUsePermission: "Votre position sert uniquement à afficher les établissements les plus proches." }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    eas: env.EAS_PROJECT_ID ? { projectId: env.EAS_PROJECT_ID } : undefined,
  },
};

export default config;
