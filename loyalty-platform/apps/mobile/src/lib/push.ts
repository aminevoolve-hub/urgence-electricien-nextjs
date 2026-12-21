import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PushState = "granted" | "denied" | "undetermined" | "unsupported";

export async function pushPermission(): Promise<PushState> {
  if (Platform.OS === "web" || !Device.isDevice) return "unsupported";
  const { status } = await Notifications.getPermissionsAsync();
  return status as PushState;
}

/**
 * Asks for permission (when `prompt`), gets the Expo push token and registers
 * it for the signed-in customer through the register_push_token() function.
 * Notification *content* is decided server-side; the app only stores where to
 * deliver it.
 */
export async function registerForPush(prompt: boolean): Promise<PushState> {
  if (Platform.OS === "web" || !Device.isDevice) return "unsupported";
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      // eslint-disable-next-line import/namespace -- enum is re-exported via `export *`
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && prompt) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return status as PushState;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn("Push disabled: set extra.eas.projectId (run `eas init`).");
    return "granted";
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.rpc("register_push_token", { p_token: token, p_platform: Platform.OS });
  return "granted";
}

export async function unregisterPush() {
  if (Platform.OS === "web" || !Device.isDevice) return;
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from("push_tokens").delete().eq("token", token);
  } catch {
    // best effort
  }
}
