import * as Location from "expo-location";
import { useCallback, useState } from "react";

/** Foreground location, only requested when the customer asks (nearby branches). */
export function useLocation() {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [denied, setDenied] = useState(false);

  const request = useCallback(async (prompt: boolean) => {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted" && prompt) status = (await Location.requestForegroundPermissionsAsync()).status;
    if (status !== "granted") { setDenied(prompt); return; }
    const last = await Location.getLastKnownPositionAsync();
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }, []);

  return { coords, denied, request };
}
