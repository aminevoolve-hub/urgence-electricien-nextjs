import MapView, { Marker } from "react-native-maps";
import type { Branch } from "@/lib/brand";
import { radius } from "./ui";

export function BranchMap({ branches, height = 220, onSelect }: { branches: Branch[]; height?: number; onSelect?: (b: Branch) => void }) {
  const pts = branches.filter((b) => b.latitude != null && b.longitude != null);
  if (pts.length === 0) return null;
  const lats = pts.map((b) => b.latitude!), lngs = pts.map((b) => b.longitude!);
  const region = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
    latitudeDelta: Math.max(0.02, (Math.max(...lats) - Math.min(...lats)) * 1.4),
    longitudeDelta: Math.max(0.02, (Math.max(...lngs) - Math.min(...lngs)) * 1.4),
  };
  return (
    <MapView style={{ height, borderRadius: radius.md }} initialRegion={region} showsUserLocation>
      {pts.map((b) => (
        <Marker
          key={b.id}
          coordinate={{ latitude: b.latitude!, longitude: b.longitude! }}
          title={b.name}
          description={b.address_line ?? undefined}
          onCalloutPress={() => onSelect?.(b)}
        />
      ))}
    </MapView>
  );
}
