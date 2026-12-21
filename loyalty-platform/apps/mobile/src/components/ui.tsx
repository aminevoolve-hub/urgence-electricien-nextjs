import type { ReactNode } from "react";
import {
  ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useBrand } from "@/lib/brand";
import { useI18n } from "@/lib/i18n";

export const serif = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, serif" });
export const radius = { sm: 10, md: 16, lg: 24 };

/** Screen container: safe area, brand background and per-locale layout direction (RTL for Arabic). */
export function Screen({
  children, scroll = true, refreshing, onRefresh, edges = ["top"], padded = true, style,
}: {
  children: ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void;
  edges?: Edge[]; padded?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useBrand();
  const { rtl } = useI18n();
  const inner = [padded && { padding: 20, paddingBottom: 40 }, { gap: 16 }, style];
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: theme.background, direction: rtl ? "rtl" : "ltr" }}>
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
  const base: Record<TxtVariant, TextStyle> = {
    display: { fontFamily: serif, fontSize: 34, lineHeight: 40, fontWeight: "600" },
    title: { fontFamily: serif, fontSize: 24, lineHeight: 30, fontWeight: "600" },
    heading: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
    body: { fontSize: 15, lineHeight: 21 },
    caption: { fontSize: 13, lineHeight: 18, color: theme.muted },
    label: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", color: theme.muted },
  };
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        { color: theme.text, textAlign: align ?? (rtl ? "right" : "left"), writingDirection: rtl ? "rtl" : "ltr" },
        base[variant],
        color ? { color } : null,
        style,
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
  title: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useBrand();
  const bg = { primary: theme.primary, secondary: theme.surface, ghost: "transparent", danger: theme.danger }[variant];
  const fg = { primary: theme.onPrimary, secondary: theme.text, ghost: theme.primary, danger: "#FFFFFF" }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        {
          minHeight: 50, borderRadius: radius.sm, paddingHorizontal: 18, alignItems: "center", justifyContent: "center",
          flexDirection: "row", gap: 8, backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: variant === "secondary" ? 1 : 0, borderColor: theme.border,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text style={{ color: fg, fontSize: 16, fontWeight: "600" }}>{title}</Text>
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
          minHeight: 50, borderRadius: radius.sm, borderWidth: 1, borderColor: error ? theme.danger : theme.border,
          backgroundColor: theme.surface, paddingHorizontal: 14, fontSize: 16, color: theme.text,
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
  const color = { neutral: theme.muted, success: theme.success, accent: theme.accent, danger: theme.danger }[tone];
  return (
    <View style={{ alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: color + "1F" }}>
      <Text style={{ color, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { theme } = useBrand();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 }}>
      <Txt variant="heading">{title}</Txt>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="link">
          <Text style={{ color: theme.primary, fontWeight: "600" }}>{action}</Text>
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
