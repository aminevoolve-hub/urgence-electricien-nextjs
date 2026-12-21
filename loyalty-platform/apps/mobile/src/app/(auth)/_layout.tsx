import { Stack } from "expo-router";
import { useBrand } from "@/lib/brand";

export default function AuthLayout() {
  const { theme } = useBrand();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }} />;
}
