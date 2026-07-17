import { useGetTrades, getGetTradesQueryKey } from "@workspace/api-client-react";
import type { TradeRecord } from "@workspace/api-client-react";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

function TradeRow({ trade }: { trade: TradeRecord }) {
  const colors = useColors();
  const netPnl = trade.netPnl ?? 0;
  const isWin = netPnl > 0;
  const pnlColor = netPnl === 0 ? colors.mutedForeground : isWin ? colors.positive : colors.destructive;
  const pnlSign = netPnl > 0 ? "+" : "";

  const statusColor =
    trade.status === "executed"
      ? colors.positive
      : trade.status === "failed"
      ? colors.destructive
      : colors.mutedForeground;

  const time = trade.timestamp
    ? new Date(trade.timestamp).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";

  const date = trade.timestamp
    ? new Date(trade.timestamp).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "";

  return (
    <View style={[styles.tradeRow, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.tradeLeft}>
        <Text style={[styles.tradePair, { color: colors.foreground }]}>{trade.pair}</Text>
        <View style={styles.tradeExchanges}>
          <Text style={[styles.exchangeText, { color: colors.mutedForeground }]}>
            {trade.buyExchange}
          </Text>
          <Ionicons name="arrow-forward" size={10} color={colors.mutedForeground} />
          <Text style={[styles.exchangeText, { color: colors.mutedForeground }]}>
            {trade.sellExchange}
          </Text>
        </View>
        <View style={[styles.statusChip, { borderColor: statusColor }]}>
          <Text style={[styles.statusChipText, { color: statusColor }]}>
            {(trade.status ?? "—").toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={styles.tradeRight}>
        <Text style={[styles.pnlValue, { color: pnlColor }]}>
          {pnlSign}${Math.abs(netPnl).toFixed(6)}
        </Text>
        <Text style={[styles.tradeSize, { color: colors.mutedForeground }]}>
          sz {(trade.size ?? 0).toFixed(4)}
        </Text>
        <Text style={[styles.tradeTime, { color: colors.mutedForeground }]}>
          {date} {time}
        </Text>
      </View>
    </View>
  );
}

export default function TradesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  const { data, isLoading, isError, refetch, isFetching } = useGetTrades(
    { limit: 100 },
    { query: { queryKey: getGetTradesQueryKey({ limit: 100 }), refetchInterval: 8000 } }
  );

  const trades = data?.trades ?? [];

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <Ionicons name="warning-outline" size={40} color={colors.destructive} />
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
          Cannot load trades
        </Text>
        <Pressable onPress={() => refetch()} style={[styles.retryBtn, { borderColor: colors.primary }]}>
          <Text style={[styles.retryText, { color: colors.primary }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      data={trades}
      keyExtractor={(item) => item.id ?? String(Math.random())}
      renderItem={({ item }) => <TradeRow trade={item} />}
      scrollEnabled={!!trades.length}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: topPad + 16,
        paddingBottom: botPad + 100,
        flexGrow: 1,
      }}
      ListHeaderComponent={
        <View style={styles.listHeader}>
          <Text style={[styles.listTitle, { color: colors.foreground }]}>TRADE FEED</Text>
          <Text style={[styles.listCount, { color: colors.mutedForeground }]}>
            {trades.length} trades
          </Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="swap-horizontal-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No trades yet</Text>
          <Text style={[styles.emptySubText, { color: colors.mutedForeground }]}>
            Trades will appear here once the bot is live
          </Text>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !isLoading}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => (
        <View style={{ height: 1, backgroundColor: colors.border, opacity: 0.3 }} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  listTitle: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  listCount: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  tradeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  tradeLeft: {
    flex: 1,
    gap: 4,
  },
  tradePair: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
  },
  tradeExchanges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  exchangeText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  statusChip: {
    alignSelf: "flex-start",
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginTop: 2,
  },
  statusChipText: {
    fontSize: 9,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
  },
  tradeRight: {
    alignItems: "flex-end",
    gap: 3,
  },
  pnlValue: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  tradeSize: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  tradeTime: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  emptySubText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingHorizontal: 40,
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
