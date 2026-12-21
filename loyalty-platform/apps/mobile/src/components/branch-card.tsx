import { MapPin } from "lucide-react-native";
import { View } from "react-native";
import type { Branch } from "@/lib/brand";
import { useBrand } from "@/lib/brand";
import { formatDistance } from "@/lib/format";
import { isOpenNow, todayHours } from "@/lib/hours";
import { useI18n } from "@/lib/i18n";
import { Badge, Card, Txt } from "./ui";

export function BranchCard({ branch, distanceKm, onPress }: { branch: Branch; distanceKm?: number | null; onPress?: () => void }) {
  const { theme } = useBrand();
  const { t, locale } = useI18n();
  const open = isOpenNow(branch.opening_hours);
  const hours = todayHours(branch.opening_hours);
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <MapPin color={theme.primary} size={22} />
        <View style={{ flex: 1, gap: 3 }}>
          <Txt variant="heading">{branch.name}</Txt>
          <Txt variant="caption">{[branch.address_line, branch.city].filter(Boolean).join(", ")}</Txt>
          {hours ? <Txt variant="caption">{t("branches.today", { hours })}</Txt> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          {open != null ? <Badge label={open ? t("branches.open") : t("branches.closed")} tone={open ? "success" : "neutral"} /> : null}
          {distanceKm != null ? <Txt variant="caption">{formatDistance(distanceKm, locale)}</Txt> : null}
        </View>
      </View>
    </Card>
  );
}
