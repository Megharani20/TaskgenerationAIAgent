import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { DaySpending } from '../types';

interface WeeklyChartProps {
  dailyTotals: DaySpending[];
  currencySymbol: string;
}

export const WeeklyChart: React.FC<WeeklyChartProps> = ({ dailyTotals, currencySymbol }) => {
  const maxSpend = Math.max(...dailyTotals.map((d) => d.total), 1);

  return (
    <View style={styles.container}>
      <View style={styles.chartArea}>
        {dailyTotals.map((item, index) => {
          const heightPercent = Math.max(8, Math.round((item.total / maxSpend) * 100));
          const isHighest = item.total === maxSpend && item.total > 0;

          return (
            <View key={item.dayName + index} style={styles.barColumn}>
              {/* Amount tooltip above bar */}
              <Text style={[styles.amountLabel, isHighest && styles.highestAmountLabel]}>
                {item.total > 0 ? (item.total >= 1000 ? `${(item.total / 1000).toFixed(1)}k` : item.total) : ''}
              </Text>

              {/* Bar track and fill */}
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { height: `${heightPercent}%` },
                    isHighest ? styles.highestBarFill : styles.normalBarFill,
                  ]}
                />
              </View>

              {/* Day Name */}
              <Text style={[styles.dayLabel, isHighest && styles.highestDayLabel]}>
                {item.dayName}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.footerNote}>
        <View style={styles.legendDot} />
        <Text style={styles.legendText}>Highlighted bar indicates peak spending day of the week</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  chartArea: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 180,
    paddingBottom: 4,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 6,
    height: 14,
  },
  highestAmountLabel: {
    color: '#EF4444',
    fontWeight: '700',
  },
  barTrack: {
    width: 22,
    height: 130,
    backgroundColor: '#F1F5F9',
    borderRadius: 11,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 11,
  },
  normalBarFill: {
    backgroundColor: '#6366F1',
  },
  highestBarFill: {
    backgroundColor: '#EF4444',
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 8,
  },
  highestDayLabel: {
    color: '#EF4444',
    fontWeight: '700',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    justifyContent: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginRight: 6,
  },
  legendText: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
