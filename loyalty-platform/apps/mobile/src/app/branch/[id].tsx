import { Stack, useLocalSearchParams } from "expo-router";
import { Navigation, Phone } from "lucide-react-native";
import { View } from "react-native";
import { BranchMap } from "@/components/branch-map";
import { Badge, Button, Card, Divider, Screen, Txt } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { callBranch, openDirections } from "@/lib/directions";
import { DAY_KEYS, isOpenNow } from "@/lib/hours";
import { useI18n, type TKey } from "@/lib/i18n";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default function BranchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { config, theme } = useBrand();
  const { t } = useI18n();
  const branch = config?.branches.find((b) => b.id === id);
  if (!branch) return <Screen><Txt>{t("common.loading")}</Txt></Screen>;
  const open = isOpenNow(branch.opening_hours);
  const today = new Date().getDay();

  return (
    <Screen edges={["bottom"]}>
      <Stack.Screen options={{ title: branch.name }} />
      <BranchMap branches={[branch]} height={200} />
      <View style={{ gap: 6 }}>
        <Txt variant="title">{branch.name}</Txt>
        <Txt variant="caption">{[branch.address_line, branch.city].filter(Boolean).join(", ")}</Txt>
        {open != null ? <Badge label={open ? t("branches.open") : t("branches.closed")} tone={open ? "success" : "neutral"} /> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button style={{ flex: 1 }} title={t("branches.directions")} icon={<Navigation color={theme.onPrimary} size={18} />} onPress={() => openDirections(branch)} />
        {branch.phone ? (
          <Button style={{ flex: 1 }} variant="secondary" title={t("branches.call")} icon={<Phone color={theme.text} size={18} />} onPress={() => callBranch(branch)} />
        ) : null}
      </View>
      {branch.opening_hours ? (
        <Card>
          <Txt variant="heading">{t("branches.hours")}</Txt>
          {ORDER.map((d, i) => {
            const key = DAY_KEYS[d];
            const slots = branch.opening_hours?.[key] ?? [];
            return (
              <View key={key}>
                {i > 0 ? <Divider /> : null}
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 }}>
                  <Txt style={d === today ? { fontWeight: "700" } : undefined}>{t(`day.${key}` as TKey)}</Txt>
                  <Txt style={d === today ? { fontWeight: "700" } : undefined}>
                    {slots.length ? slots.map(([a, b]) => `${a}–${b}`).join(", ") : t("branches.closed")}
                  </Txt>
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}
      {branch.email ? <Txt variant="caption" align="center">{branch.email}</Txt> : null}
    </Screen>
  );
}
