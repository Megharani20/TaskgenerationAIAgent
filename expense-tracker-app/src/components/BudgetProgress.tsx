import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface BudgetProgressProps {
  currentMonthTotal: number;
  monthlyBudget: number;
  budgetRemaining: number;
  percentUsed: number;
  daysRemaining: number;
  dailyBudgetRemaining: number;
  currencySymbol: string;
}

export const BudgetProgress: React.FC<BudgetProgressProps> = ({
  currentMonthTotal,
  monthlyBudget,
  budgetRemaining,
  percentUsed,
  daysRemaining,
  dailyBudgetRemaining,
  currencySymbol,
}) => {
  const isOver = currentMonthTotal > monthlyBudget;
  const isNear = percentUsed >= 80 && !isOver;

  const barColor = isOver ? '#EF4444' : isNear ? '#F59E0B' : '#10B981';
  const statusText = isOver ? 'Budget Exceeded' : isNear ? 'Approaching Limit' : 'On Track';
  const statusIcon = isOver ? 'alert-circle' : isNear ? 'warning' : 'checkmark-circle';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Monthly Budget</Text>
          <Text style={styles.budgetAmount}>
            {currencySymbol}{currentMonthTotal.toLocaleString()}
            <Text style={styles.budgetLimit}> / {currencySymbol}{monthlyBudget.toLocaleString()}</Text>
          </Text>
        </View>

        <View style={[styles.statusBadge, { backgroundColor: isOver ? '#FEE2E2' : isNear ? '#FEF3C7' : '#D1FAE5' }]}>
          <Ionicons name={statusIcon as any} size={14} color={barColor} style={{ marginRight: 4 }} />
          <Text style={[styles.statusText, { color: barColor }]}>{statusText}</Text>
        </View>
      </View>

      {/* Progress Track */}
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.min(100, percentUsed)}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      {/* Footer stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCol}>
          <Text style={styles.statLabel}>Remaining</Text>
          <Text style={[styles.statValue, { color: isOver ? '#EF4444' : '#1E293B' }]}>
            {isOver ? '-' : ''}{currencySymbol}{Math.abs(monthlyBudget - currentMonthTotal).toLocaleString()}
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.statCol}>
          <Text style={styles.statLabel}>Days Left</Text>
          <Text style={styles.statValue}>{daysRemaining} days</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.statCol}>
          <Text style={styles.statLabel}>Daily Allowance</Text>
          <Text style={styles.statValue}>
            {currencySymbol}{Math.max(0, dailyBudgetRemaining).toLocaleString()}/day
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 18,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  budgetAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  budgetLimit: {
    fontSize: 15,
    fontWeight: '500',
    color: '#94A3B8',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  track: {
    height: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 16,
  },
  fill: {
    height: '100%',
    borderRadius: 5,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  statLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
});
