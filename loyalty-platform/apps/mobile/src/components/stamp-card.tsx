import { Coffee, Gift } from "lucide-react-native";
import { View } from "react-native";
import { useBrand } from "@/lib/brand";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { fonts, Txt } from "./ui";

/**
 * The stamp card, as printed on quince.ma ("1 2 3 4 5 Offert"): one slot per purchase,
 * then the reward. Drawn on the primary colour. Falls back to a bar for long cards.
 */
export function StampCard({ count, target, label }: { count: number; target: number; label: string }) {
  const { theme } = useBrand();
  const { locale, t } = useI18n();
  const filled = Math.min(count, target);
  const done = count >= target;
  const on = theme.onPrimary;

  if (target > 8) {
    return (
      <View accessible accessibilityLabel={label} style={{ height: 8, borderRadius: 4, backgroundColor: on + "33", overflow: "hidden" }}>
        <View style={{ width: `${(filled / target) * 100}%`, height: 8, backgroundColor: theme.accent }} />
      </View>
    );
  }

  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {Array.from({ length: target }, (_, i) => {
        const stamped = i < filled;
        return (
          <View
            key={i}
            style={{
              width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
              backgroundColor: stamped ? theme.accent : "transparent",
              borderWidth: stamped ? 0 : 1.5, borderColor: on + "66", borderStyle: stamped ? "solid" : "dashed",
            }}
          >
            {stamped
              ? <Coffee color={theme.onAccent} size={19} strokeWidth={2.2} />
              : <Txt color={on + "B3"} align="center" style={{ fontFamily: fonts.type, fontSize: 14, lineHeight: 18 }}>{formatNumber(i + 1, locale)}</Txt>}
          </View>
        );
      })}
      <View
        style={{
          height: 40, borderRadius: 20, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6,
          backgroundColor: done ? theme.accent : "transparent", borderWidth: done ? 0 : 1.5, borderColor: on + "66",
        }}
      >
        <Gift color={done ? theme.onAccent : on} size={17} />
        <Txt color={done ? theme.onAccent : on} style={{ fontFamily: fonts.hand, fontSize: 19, lineHeight: 22 }}>{t("home.free")}</Txt>
      </View>
    </View>
  );
}
