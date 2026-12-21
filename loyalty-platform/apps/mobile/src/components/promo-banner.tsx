import { Image } from "expo-image";
import { Sparkles } from "lucide-react-native";
import { View } from "react-native";
import type { Promotion } from "@/lib/brand";
import { useBrand } from "@/lib/brand";
import { formatDate, pickI18n } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { Txt, radius } from "./ui";

export function PromoBanner({ promo }: { promo: Promotion }) {
  const { theme } = useBrand();
  const { locale, t, unit } = useI18n();
  return (
    <View style={{ width: 280, borderRadius: radius.md, overflow: "hidden", backgroundColor: theme.primary }}>
      {promo.banner_image_url ? (
        <Image source={{ uri: promo.banner_image_url }} style={{ width: "100%", height: 110 }} contentFit="cover" />
      ) : null}
      <View style={{ padding: 16, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Sparkles color={theme.accent} size={16} />
          {promo.multiplier && Number(promo.multiplier) > 1 ? (
            <Txt variant="label" color={theme.accent}>×{Number(promo.multiplier)}</Txt>
          ) : promo.bonus_points ? (
            <Txt variant="label" color={theme.accent}>+{promo.bonus_points} {unit(Number(promo.bonus_points))}</Txt>
          ) : null}
        </View>
        <Txt variant="heading" color={theme.onPrimary}>{pickI18n(promo.title_i18n, locale)}</Txt>
        {promo.description_i18n ? <Txt variant="caption" color={theme.onPrimary + "CC"} numberOfLines={3}>{pickI18n(promo.description_i18n, locale)}</Txt> : null}
        {promo.ends_at ? <Txt variant="caption" color={theme.onPrimary + "99"}>{t("rewards.expires", { date: formatDate(promo.ends_at, locale, false) })}</Txt> : null}
      </View>
    </View>
  );
}
