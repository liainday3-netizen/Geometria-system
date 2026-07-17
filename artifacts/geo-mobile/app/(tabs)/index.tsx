import { useGetSystemStatus, getGetSystemStatusQueryKey } from "@workspace/api-client-react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

function PulsingDot({ active }: { active: boolean }) {
  const colors = useColors();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (active) {
      scale.value = withRepeat(withTiming(1.4, { duration: 800 }), -1, true);
    } else {
      scale.value = 1;
    }
  }, [active, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.dot,
        animStyle,
        { backgroundColor: active ? colors.positive : colors.destructive },
      ]}
    />
  );
}

function MetricCard({
  label,
  value,
  sub,
  color,
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  icon?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.metricHeader}>
        {icon && <View style={styles.metricIcon}>{icon}</View>}
        <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>{label}</Text>
      </View>
      <Text style={[styles.metricValue, { color: color ?? colors.foreground }]}>{value}</Text>
      {sub ? <Text style={[styles.metricSub, { color: colors.mutedForeground }]}>{sub}</Text> : null}
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, refetch, isFetching } = useGetSystemStatus({
    query: { queryKey: getGetSystemStatusQueryKey(), refetchInterval: 5000 },
  });

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <Ionicons name="warning-outline" size={40} color={colors.destructive} />
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
          Cannot reach API server
        </Text>
        <Pressable onPress={() => refetch()} style={[styles.retryBtn, { borderColor: colors.primary }]}>
          <Text style={[styles.retryText, { color: colors.primary }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const pnlPositive = (data.pnl ?? 0) >= 0;
  const pnlColor = pnlPositive ? colors.positive : colors.destructive;
  const pnlSign = pnlPositive ? "+" : "";
  const isActive = data.active && !data.paused && !data.hardStopTriggered;

  const drawdownAbs = Math.max(0, (data.startingCapital ?? 0) - (data.currentBalance ?? 0));
  const drawdownPct =
    (data.startingCapital ?? 0) > 0
      ? (drawdownAbs / (data.startingCapital ?? 1)) * 100
      : 0;

  const navDisplay = data.navPerShare != null
    ? `$${Number(data.navPerShare).toFixed(4)}`
    : "—";

  const aumDisplay = data.aum != null
    ? `$${Number(data.aum).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "—";

  const statusLabel = data.hardStopTriggered
    ? "HARD STOP"
    : data.paused
    ? "PAUSED"
    : data.inCooldown
    ? "COOLDOWN"
    : data.active
    ? "LIVE"
    : "INACTIVE";

  const statusColor = data.hardStopTriggered
    ? colors.destructive
    : data.paused || data.inCooldown
    ? "#f5a623"
    : data.active
    ? colors.positive
    : colors.mutedForeground;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: topPad + 16, paddingBottom: botPad + 100 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !isLoading}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.tokenSymbol, { color: colors.primary }]}>
            ${data.tokenSymbol ?? "GEO"}
          </Text>
          <Text style={[styles.tokenName, { color: colors.mutedForeground }]}>
            {data.tokenName ?? "GEOMETRIA Fund"}
          </Text>
        </View>
        <View style={styles.statusBadge}>
          <PulsingDot active={isActive} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>

      <View style={[styles.navHero, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.navLabel, { color: colors.mutedForeground }]}>NAV PER SHARE</Text>
        <Text style={[styles.navValue, { color: colors.primary }]}>{navDisplay}</Text>
        <Text style={[styles.navPnl, { color: pnlColor }]}>
          {pnlSign}${Math.abs(data.pnl ?? 0).toFixed(4)}{" "}
          ({pnlSign}{data.pnlPct?.toFixed(2) ?? "0.00"}%)
        </Text>
      </View>

      <View style={styles.grid}>
        <MetricCard
          label="AUM"
          value={aumDisplay}
          icon={<MaterialCommunityIcons name="bank-outline" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="WIN RATE"
          value={`${(data.winRate ?? 0).toFixed(1)}%`}
          sub={`${data.winningTrades ?? 0}W / ${data.losingTrades ?? 0}L`}
          color={colors.positive}
          icon={<Ionicons name="trending-up" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="DRAWDOWN"
          value={`${drawdownPct.toFixed(2)}%`}
          sub={drawdownPct > 0 ? `-$${drawdownAbs.toFixed(4)}` : "At peak"}
          color={drawdownPct > 5 ? colors.destructive : drawdownPct > 2 ? "#f5a623" : colors.foreground}
          icon={<Ionicons name="arrow-down-circle-outline" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="TOTAL TRADES"
          value={String(data.totalTrades ?? 0)}
          icon={<Ionicons name="swap-horizontal" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="DAILY LOSS"
          value={`$${Math.abs(data.dailyLoss ?? 0).toFixed(4)}`}
          sub={`Limit $${Math.abs(data.dailyLossLimit ?? 0).toFixed(2)}`}
          color={(data.dailyLoss ?? 0) < 0 ? colors.destructive : colors.foreground}
          icon={<Ionicons name="shield-outline" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="BALANCE"
          value={`$${Number(data.currentBalance ?? 0).toFixed(4)}`}
          sub={`Start $${Number(data.startingCapital ?? 0).toFixed(2)}`}
          icon={<Ionicons name="wallet-outline" size={14} color={colors.mutedForeground} />}
        />
        <MetricCard
          label="HARD STOP"
          value={`$${Number(data.hardStopBalance ?? 0).toFixed(2)}`}
          color={data.hardStopTriggered ? colors.destructive : colors.foreground}
          icon={<Ionicons name="stop-circle-outline" size={14} color={colors.mutedForeground} />}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  scroll: {
    paddingHorizontal: 16,
    gap: 16,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tokenSymbol: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  tokenName: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    letterSpacing: 1,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  navHero: {
    padding: 24,
    borderWidth: 1,
    alignItems: "center",
    gap: 6,
  },
  navLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 2,
  },
  navValue: {
    fontSize: 48,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  navPnl: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metricCard: {
    flex: 1,
    minWidth: "45%",
    padding: 14,
    borderWidth: 1,
    gap: 4,
  },
  metricHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metricIcon: {
    opacity: 0.7,
  },
  metricLabel: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.5,
  },
  metricValue: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginTop: 2,
  },
  metricSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  errorText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  retryBtn: {
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 8,
    marginTop: 8,
  },
  retryText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
  },
});
