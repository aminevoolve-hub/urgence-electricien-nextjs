import { router } from "expo-router";
import { LocateFixed } from "lucide-react-native";
import { useMemo } from "react";
import { BranchCard } from "@/components/branch-card";
import { BranchMap } from "@/components/branch-map";
import { Button, Notice, Screen, Txt } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { distanceKm } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLocation } from "@/lib/use-location";

export default function BranchesScreen() {
  const { config, theme, reload } = useBrand();
  const { t } = useI18n();
  const { coords, denied, request } = useLocation();
  const branches = useMemo(() => {
    const list = (config?.branches ?? []).map((b) => ({
      b,
      d: coords && b.latitude != null && b.longitude != null ? distanceKm(coords, { lat: b.latitude, lng: b.longitude }) : null,
    }));
    return coords
      ? list.sort((x, y) => (x.d ?? 1e9) - (y.d ?? 1e9))
      : list.sort((x, y) => (x.b.city ?? "").localeCompare(y.b.city ?? "") || x.b.name.localeCompare(y.b.name));
  }, [config?.branches, coords]);

  const open = (id: string) => router.push({ pathname: "/branch/[id]", params: { id } });

  return (
    <Screen onRefresh={reload} refreshing={false}>
      <Txt variant="title">{t("branches.title")}</Txt>
      <BranchMap branches={branches.map((x) => x.b)} onSelect={(b) => open(b.id)} />
      {!coords ? (
        <Button variant="secondary" title={t("branches.locate")} icon={<LocateFixed color={theme.text} size={18} />} onPress={() => request(true)} />
      ) : null}
      {denied ? <Notice>{t("branches.locationDenied")}</Notice> : null}
      {branches.map(({ b, d }) => <BranchCard key={b.id} branch={b} distanceKm={d} onPress={() => open(b.id)} />)}
    </Screen>
  );
}
