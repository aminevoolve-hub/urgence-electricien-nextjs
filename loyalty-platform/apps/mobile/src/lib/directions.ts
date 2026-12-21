import { Linking, Platform } from "react-native";
import type { Branch } from "./brand";

export function openDirections(b: Branch) {
  const label = encodeURIComponent(b.name);
  if (b.latitude != null && b.longitude != null) {
    const ll = `${b.latitude},${b.longitude}`;
    const url = Platform.select({
      ios: `maps://?daddr=${ll}&q=${label}`,
      android: `geo:0,0?q=${ll}(${label})`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${ll}`,
    });
    Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${ll}`));
  } else {
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.name, b.address_line, b.city].filter(Boolean).join(" "))}`);
  }
}

export function callBranch(b: Branch) {
  if (b.phone) Linking.openURL(`tel:${b.phone}`);
}
