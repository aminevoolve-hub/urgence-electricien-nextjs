import type { ReactNode } from "react";
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useBrand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n";

/** Quince type families (loaded in app/_layout.tsx). Custom fonts never take fontWeight: pick the file instead. */
export const fonts = {
  display: "Anton_400Regular",
  body: "Jost_400Regular",
  medium: "Jost_500Medium",
  semibold: "Jost_600SemiBold",
  type: "SpecialElite_400Regular",
  hand: "CaveatBrush_400Regular",
  arabic: "ReadexPro_400Regular",
  arabicBold: "ReadexPro_700Bold",
};
/** Kept for older imports: the display face. */
export const serif = fonts.display;
export const radius = { sm: 14, md: 22, lg: 28 };

/** Family for a weight, in Latin (Jost) or Arabic (Readex Pro). */
export function family(weight: TextStyle["fontWeight"] | undefined, rtl: boolean) {
  const w = Number(weight === "bold" ? 700 : weight === "normal" || weight == null ? 400 : weight);
  if (rtl) return w >= 600 ? fonts.arabicBold : fonts.arabic;
  return w >= 600 ? fonts.semibold : w >= 500 ? fonts.medium : fonts.body;
}

/** Screen container: safe area, brand background and per-locale layout direction (RTL for Arabic). */
export function Screen({
  children, scroll = true, refreshing, onRefresh, edges = ["top"], padded = true, style, background,
}: {
  children: ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void;
  edges?: Edge[]; padded?: boolean; style?: StyleProp<ViewStyle>; background?: string;
}) {
  const { theme } = useBrand();
  const { rtl } = useI18n();
  const inner = [padded && { padding: 20, paddingBottom: 40 }, { gap: 16 }, style];
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: background ?? theme.background, direction: rtl ? "rtl" : "ltr" }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={theme.primary} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type TxtVariant = "display" | "title" | "heading" | "body" | "caption" | "label";

export function Txt({
  children, variant = "body", color, align, style, numberOfLines,
}: {
  children: ReactNode; variant?: TxtVariant; color?: string; align?: TextStyle["textAlign"];
  style?: StyleProp<TextStyle>; numberOfLines?: number;
}) {
  const { theme } = useBrand();
  const { rtl } = useI18n();
  // Anton is Latin-only and shouts in capitals; Arabic headings use Readex Pro bold instead.
  const head = (size: number, line: number): TextStyle => rtl
    ? { fontFamily: fonts.arabicBold, fontSize: size * 0.85, lineHeight: line * 1.05 }
    : { fontFamily: fonts.display, fontSize: size, lineHeight: line, textTransform: "uppercase", letterSpacing: 0.2 };
  const base: Record<TxtVariant, TextStyle> = {
    display: head(36, 40),
    title: head(26, 30),
    heading: { fontFamily: family("600", rtl), fontSize: 17, lineHeight: 22 },
    body: { fontFamily: family("400", rtl), fontSize: 15, lineHeight: 22 },
    caption: { fontFamily: family("400", rtl), fontSize: 13, lineHeight: 18, color: theme.muted },
    label: rtl
      ? { fontFamily: fonts.arabicBold, fontSize: 12, lineHeight: 16, color: theme.muted }
      : { fontFamily: fonts.type, fontSize: 12, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase", color: theme.muted },
  };
  // Callers may still pass fontWeight: turn it into the matching font file.
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, ...rest } = flat;
  const weighted = fontWeight && (variant === "body" || variant === "caption" || variant === "heading")
    ? { fontFamily: family(fontWeight, rtl) } : null;
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        { color: theme.text, textAlign: align ?? (rtl ? "right" : "left"), writingDirection: rtl ? "rtl" : "ltr" },
        base[variant],
        color ? { color } : null,
        rest,
        weighted,
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { theme } = useBrand();
  const s = [{ backgroundColor: theme.surface, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: 16, gap: 8 }, style];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      {children}
    </Pressable>
  );
}

export function Button({
  title, onPress, variant = "primary", loading, disabled, icon, style,
}: {
  title: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger" | "accent" | "inverse";
  loading?: boolean; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useBrand();
  const { rtl } = useI18n();
  // accent: the yellow call-to-action; inverse: an outline for use on the primary colour.
  const bg = { primary: theme.primary, secondary: theme.surface, ghost: "transparent", danger: theme.danger, accent: theme.accent, inverse: "transparent" }[variant];
  const fg = { primary: theme.onPrimary, secondary: theme.text, ghost: theme.primary, danger: "#FFFFFF", accent: theme.onAccent, inverse: theme.onPrimary }[variant];
  const outline = variant === "secondary" ? theme.text : variant === "inverse" ? theme.onPrimary : null;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        {
          minHeight: 52, borderRadius: 999, paddingHorizontal: 22, alignItems: "center", justifyContent: "center",
          flexDirection: "row", gap: 8, backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: outline ? 1.5 : 0, borderColor: outline ?? "transparent",
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text style={{ color: fg, fontSize: 16, fontFamily: family("600", rtl), letterSpacing: rtl ? 0 : 0.2, textAlign: "center", flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { theme } = useBrand();
  const { rtl } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label">{label}</Txt>
      <TextInput
        placeholderTextColor={theme.muted}
        {...props}
        accessibilityLabel={label}
        style={[{
          minHeight: 52, borderRadius: radius.sm, borderWidth: 1, borderColor: error ? theme.danger : theme.border,
          backgroundColor: theme.surface, paddingHorizontal: 16, fontSize: 16, color: theme.text, fontFamily: family("400", rtl),
          textAlign: rtl ? "right" : "left",
        }, props.style]}
      />
      {error ? <Txt variant="caption" color={theme.danger}>{error}</Txt> : hint ? <Txt variant="caption">{hint}</Txt> : null}
    </View>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "danger" }) {
  const { theme } = useBrand();
  const color = tone === "success" ? theme.success : tone === "danger" ? theme.danger : theme.text;
  return (
    <View style={{ borderRadius: radius.sm, padding: 12, backgroundColor: color + "14", borderWidth: 1, borderColor: color + "33" }}>
      <Txt color={color}>{children}</Txt>
    </View>
  );
}

export function Badge({ label, tone = "neutral" }: { label: string; tone?: "neutral" | "success" | "accent" | "danger" }) {
  const { theme } = useBrand();
  // The accent (Quince yellow) is too light for text on crème: it is used as a solid chip with ink text instead.
  const solid = tone === "accent";
  const color = { neutral: theme.muted, success: theme.success, accent: theme.onAccent, danger: theme.danger }[tone];
  return (
    <View style={{ alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: solid ? theme.accent : color + "1F" }}>
      <Text style={{ color, fontSize: 12, fontFamily: fonts.semibold }}>{label}</Text>
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { theme } = useBrand();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 }}>
      <Txt variant="title" style={{ fontSize: 21, lineHeight: 26 }}>{title}</Txt>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="link">
          <Text style={{ color: theme.primary, fontFamily: fonts.semibold }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ListRow({
  title, subtitle, onPress, right, icon, danger,
}: { title: string; subtitle?: string; onPress?: () => void; right?: ReactNode; icon?: ReactNode; danger?: boolean }) {
  const { theme } = useBrand();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}
    >
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt color={danger ? theme.danger : undefined} style={{ fontWeight: "500" }}>{title}</Txt>
        {subtitle ? <Txt variant="caption">{subtitle}</Txt> : null}
      </View>
      {right}
    </Pressable>
  );
}

export function ToggleRow({ label, help, value, onChange, disabled }: { label: string; help?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { theme } = useBrand();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt>{label}</Txt>
        {help ? <Txt variant="caption">{help}</Txt> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: theme.primary, false: theme.border }}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function Divider() {
  const { theme } = useBrand();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />;
}

export function Loading() {
  const { theme } = useBrand();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background }}>
      <ActivityIndicator color={theme.primary} size="large" />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Txt variant="caption" align="center" style={{ paddingVertical: 24 }}>{text}</Txt>;
}
