import { useGetSystemStatus, getGetSystemStatusQueryKey } from "@workspace/api-client-react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

function CooldownTimer({ cooldownUntil }: { cooldownUntil: string | null | undefined }) {
  const colors = useColors();
  const [remaining, setRemaining] = useState<string>("—");

  useEffect(() => {
    if (!cooldownUntil) {
      setRemaining("—");
      return;
    }
    const update = () => {
      const end = new Date(cooldownUntil).getTime();
      const now = Date.now();
      const diff = end - now;
      if (diff <= 0) {
        setRemaining("Done");
        return;
      }
      const secs = Math.floor(diff / 1000);
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      setRemaining(`${m}:${String(s).padStart(2, "0")}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  return (
    <Text style={[styles.cooldownValue, { color: colors.primary }]}>{remaining}</Text>
  );
}

function StatusRow({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: string;
  color?: string;
  icon: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.statusRow, { borderBottomColor: colors.border }]}>
      <View style={styles.statusRowLeft}>
        <View style={styles.statusIcon}>{icon}</View>
        <Text style={[styles.statusRowLabel, { color: colors.mutedForeground }]}>{label}</Text>
      </View>
      <Text style={[styles.statusRowValue, { color: color ?? colors.foreground }]}>{value}</Text>
    </View>
  );
}

export default function StatusScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  const { data, isLoading, isError, refetch, isFetching } = useGetSystemStatus({
    query: { queryKey: getGetSystemStatusQueryKey(), refetchInterval: 5000 },
  });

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
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>Cannot reach API</Text>
        <Pressable onPress={() => refetch()} style={[styles.retryBtn, { borderColor: colors.primary }]}>
          <Text style={[styles.retryText, { color: colors.primary }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const isActive = data.active && !data.paused && !data.hardStopTriggered;

  const overallStatus = data.hardStopTriggered
    ? "HARD STOP"
    : data.paused
    ? "PAUSED"
    : data.inCooldown
    ? "IN COOLDOWN"
    : data.active
    ? "ACTIVE"
    : "INACTIVE";

  const overallColor = data.hardStopTriggered
    ? colors.destructive
    : data.paused
    ? "#f5a623"
    : data.inCooldown
    ? "#f5a623"
    : data.active
    ? colors.positive
    : colors.mutedForeground;

  const lastTrade = data.lastTradeTime
    ? new Date(data.lastTradeTime).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "Never";

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: topPad + 16, paddingBottom: botPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>SYSTEM</Text>
      </View>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <StatusRow
          label="Status"
          value={overallStatus}
          color={overallColor}
          icon={<Ionicons name="pulse" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Paper Trading"
          value={data.paperTrading ? "YES" : "NO"}
          color={data.paperTrading ? "#f5a623" : colors.foreground}
          icon={<MaterialCommunityIcons name="file-outline" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Hard Stop"
          value={data.hardStopTriggered ? "TRIGGERED" : "OK"}
          color={data.hardStopTriggered ? colors.destructive : colors.positive}
          icon={<Ionicons name="stop-circle-outline" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Consecutive Losses"
          value={String(data.consecutiveLosses ?? 0)}
          color={(data.consecutiveLosses ?? 0) > 2 ? colors.destructive : colors.foreground}
          icon={<Ionicons name="trending-down" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Last Trade"
          value={lastTrade}
          icon={<Ionicons name="time-outline" size={16} color={colors.mutedForeground} />}
        />
      </View>

      {data.inCooldown && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>COOLDOWN</Text>
          </View>
          <View
            style={[
              styles.cooldownCard,
              { backgroundColor: colors.card, borderColor: "#f5a623" },
            ]}
          >
            <Ionicons name="timer-outline" size={32} color="#f5a623" />
            <Text style={[styles.cooldownLabel, { color: colors.mutedForeground }]}>
              RESUMES IN
            </Text>
            <CooldownTimer cooldownUntil={data.cooldownUntil} />
          </View>
        </>
      )}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>EXCHANGES</Text>
      </View>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {(data.exchanges ?? []).length === 0 ? (
          <View style={styles.noExchanges}>
            <Text style={[styles.noExchangesText, { color: colors.mutedForeground }]}>
              No exchanges configured
            </Text>
          </View>
        ) : (
          (data.exchanges ?? []).map((ex, i) => (
            <View
              key={ex}
              style={[
                styles.exchangeRow,
                {
                  borderBottomColor: colors.border,
                  borderBottomWidth: i < (data.exchanges?.length ?? 0) - 1 ? 1 : 0,
                },
              ]}
            >
              <MaterialCommunityIcons name="swap-horizontal" size={16} color={colors.primary} />
              <Text style={[styles.exchangeName, { color: colors.foreground }]}>
                {ex.toUpperCase()}
              </Text>
              <View style={[styles.onlineDot, { backgroundColor: isActive ? colors.positive : colors.mutedForeground }]} />
            </View>
          ))
        )}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>RISK LIMITS</Text>
      </View>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <StatusRow
          label="Daily Loss Limit"
          value={`$${Math.abs(data.dailyLossLimit ?? 0).toFixed(2)}`}
          icon={<Ionicons name="shield-outline" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Hard Stop Balance"
          value={`$${Number(data.hardStopBalance ?? 0).toFixed(2)}`}
          icon={<Ionicons name="alert-circle-outline" size={16} color={colors.mutedForeground} />}
        />
        <StatusRow
          label="Current Daily Loss"
          value={`$${Math.abs(data.dailyLoss ?? 0).toFixed(4)}`}
          color={(data.dailyLoss ?? 0) < 0 ? colors.destructive : colors.foreground}
          icon={<Ionicons name="stats-chart-outline" size={16} color={colors.mutedForeground} />}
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
    gap: 8,
  },
  sectionHeader: {
    paddingTop: 16,
    paddingBottom: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  card: {
    borderWidth: 1,
    overflow: "hidden",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  statusRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusIcon: {
    opacity: 0.8,
  },
  statusRowLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  statusRowValue: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
  },
  cooldownCard: {
    borderWidth: 1,
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  cooldownLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 2,
  },
  cooldownValue: {
    fontSize: 48,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  exchangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  exchangeName: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  noExchanges: {
    paddingVertical: 20,
    alignItems: "center",
  },
  noExchangesText: {
    fontSize: 13,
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
