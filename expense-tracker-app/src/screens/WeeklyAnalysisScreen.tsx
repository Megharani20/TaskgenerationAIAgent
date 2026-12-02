import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, Category, UserSettings } from '../types';
import { analyticsService } from '../services/analytics';
import { WeeklyChart } from '../components/WeeklyChart';

interface WeeklyAnalysisScreenProps {
  expenses: Expense[];
  categories: Category[];
  settings: UserSettings;
  onNavigateTab: (tab: any) => void;
}

export const WeeklyAnalysisScreen: React.FC<WeeklyAnalysisScreenProps> = ({
  expenses,
  categories,
  settings,
  onNavigateTab,
}) => {
  // Offset in weeks: 0 is current week, -1 is last week, etc.
  const [weekOffset, setWeekOffset] = useState<number>(0);

  const targetDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + weekOffset * 7);
    return d;
  }, [weekOffset]);

  const weeklyData = useMemo(() => {
    return analyticsService.calculateWeeklyAnalytics(expenses, categories, targetDate);
  }, [expenses, categories, targetDate]);

  const sym = settings.currencySymbol;
  const isCurrentWeek = weekOffset === 0;

  // 50/30/20 Calculation
  const total = weeklyData.totalSpent;
  const needsPct = total > 0 ? Math.round((weeklyData.needsSpent / total) * 100) : 0;
  const wantsPct = total > 0 ? Math.round((weeklyData.wantsSpent / total) * 100) : 0;

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Screen Header */}
        <View style={styles.screenHeader}>
          <Text style={styles.screenTitle}>Weekly Analysis</Text>
          <Text style={styles.screenSub}>End-of-week financial review & category breakdown</Text>
        </View>

        {/* Week Selector Nav */}
        <View style={styles.weekSelector}>
          <TouchableOpacity
            style={styles.navButton}
            onPress={() => setWeekOffset((prev) => prev - 1)}
          >
            <Ionicons name="chevron-back" size={20} color="#1E293B" />
          </TouchableOpacity>

          <View style={styles.weekLabelContainer}>
            <Text style={styles.weekLabel}>{weeklyData.weekLabel}</Text>
            <Text style={styles.weekSubLabel}>
              {isCurrentWeek ? 'Current Week' : weekOffset === -1 ? 'Last Week' : `${Math.abs(weekOffset)} weeks ago`}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.navButton, isCurrentWeek && styles.navButtonDisabled]}
            disabled={isCurrentWeek}
            onPress={() => setWeekOffset((prev) => prev + 1)}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={isCurrentWeek ? '#CBD5E1' : '#1E293B'}
            />
          </TouchableOpacity>
        </View>

        {/* Weekly Total Card */}
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>Total Weekly Expenditure</Text>
          <View style={styles.totalRow}>
            <Text style={styles.totalAmount}>
              {sym}{weeklyData.totalSpent.toLocaleString()}
            </Text>

            {weeklyData.prevWeekTotal > 0 && (
              <View
                style={[
                  styles.deltaBadge,
                  {
                    backgroundColor:
                      weeklyData.percentageChange > 0 ? '#FEE2E2' : '#D1FAE5',
                  },
                ]}
              >
                <Ionicons
                  name={weeklyData.percentageChange > 0 ? 'arrow-up' : 'arrow-down'}
                  size={14}
                  color={weeklyData.percentageChange > 0 ? '#DC2626' : '#059669'}
                  style={{ marginRight: 2 }}
                />
                <Text
                  style={[
                    styles.deltaText,
                    {
                      color: weeklyData.percentageChange > 0 ? '#DC2626' : '#059669',
                    },
                  ]}
                >
                  {Math.abs(weeklyData.percentageChange)}% vs prior week
                </Text>
              </View>
            )}
          </View>

          {/* Quick Metrics */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Daily Average</Text>
              <Text style={styles.metricValue}>
                {sym}{weeklyData.averageDailySpend.toLocaleString()}/day
              </Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Peak Spend Day</Text>
              <Text style={styles.metricValue}>
                {weeklyData.highestSpendingDay && weeklyData.highestSpendingDay.total > 0
                  ? `${weeklyData.highestSpendingDay.dayName} (${sym}${weeklyData.highestSpendingDay.total.toLocaleString()})`
                  : 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        {/* Daily Spending Bar Chart */}
        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionHeading}>Daily Spending Trend</Text>
        </View>
        <WeeklyChart dailyTotals={weeklyData.dailyTotals} currencySymbol={sym} />

        {/* 50/30/20 Framework Progress */}
        <View style={styles.frameworkCard}>
          <View style={styles.frameworkHeader}>
            <Text style={styles.frameworkTitle}>Needs vs. Wants Allocation</Text>
            <Text style={styles.frameworkTag}>50 / 30 / 20 Rule</Text>
          </View>

          <View style={styles.stackedBar}>
            <View style={[styles.barSegment, { width: `${needsPct}%`, backgroundColor: '#4ECDC4' }]} />
            <View style={[styles.barSegment, { width: `${wantsPct}%`, backgroundColor: '#FF6B6B' }]} />
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendSquare, { backgroundColor: '#4ECDC4' }]} />
              <Text style={styles.legendTitle}>
                Needs: <Text style={styles.legendBold}>{sym}{weeklyData.needsSpent.toLocaleString()} ({needsPct}%)</Text>
              </Text>
            </View>

            <View style={styles.legendItem}>
              <View style={[styles.legendSquare, { backgroundColor: '#FF6B6B' }]} />
              <Text style={styles.legendTitle}>
                Wants: <Text style={styles.legendBold}>{sym}{weeklyData.wantsSpent.toLocaleString()} ({wantsPct}%)</Text>
              </Text>
            </View>
          </View>
        </View>

        {/* Category Breakdown (Categorised List) */}
        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionHeading}>Categorised Breakdown</Text>
          <Text style={styles.sectionSub}>Sorted by highest spend</Text>
        </View>

        {weeklyData.categoryBreakdown.length === 0 ? (
          <View style={styles.emptyCatCard}>
            <Ionicons name="pie-chart-outline" size={40} color="#94A3B8" />
            <Text style={styles.emptyCatText}>No spending recorded for this week</Text>
          </View>
        ) : (
          weeklyData.categoryBreakdown.map((item, idx) => {
            const isTop = idx === 0;
            return (
              <View key={item.category.id} style={styles.catCard}>
                <View style={styles.catTopRow}>
                  <View style={[styles.catIconWrap, { backgroundColor: `${item.category.color}18` }]}>
                    <Ionicons
                      name={(item.category.icon as any) || 'pricetag'}
                      size={20}
                      color={item.category.color}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.catNameRow}>
                      <Text style={styles.catName}>{item.category.name}</Text>
                      {isTop && (
                        <View style={styles.topBadge}>
                          <Text style={styles.topBadgeText}>Top Spend</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.catCount}>
                      {item.count} transaction{item.count > 1 ? 's' : ''} • {item.category.type.toUpperCase()}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.catTotal}>
                      {sym}{item.total.toLocaleString()}
                    </Text>
                    <Text style={styles.catPercentage}>{item.percentage}% of week</Text>
                  </View>
                </View>

                {/* Horizontal Progress Bar */}
                <View style={styles.catProgressBarTrack}>
                  <View
                    style={[
                      styles.catProgressBarFill,
                      {
                        width: `${item.percentage}%`,
                        backgroundColor: item.category.color,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })
        )}

        {/* Savings Suggestion Banner */}
        <TouchableOpacity
          style={styles.savingsBanner}
          onPress={() => onNavigateTab('savings')}
        >
          <Ionicons name="sparkles" size={24} color="#FFFFFF" style={{ marginRight: 12 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.savingsBannerTitle}>Where Can You Increase Savings?</Text>
            <Text style={styles.savingsBannerSub}>
              See actionable tips based on your top categories & overspending
            </Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={26} color="#FFFFFF" />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 90,
  },
  screenHeader: {
    marginBottom: 16,
    paddingTop: 8,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  screenSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  weekSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  navButton: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  navButtonDisabled: {
    opacity: 0.35,
  },
  weekLabelContainer: {
    alignItems: 'center',
  },
  weekLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  weekSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6366F1',
    marginTop: 2,
  },
  totalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  totalAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
  },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  deltaText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metricItem: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 14,
  },
  metricLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 2,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 10,
    marginTop: 18,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionSub: {
    fontSize: 12,
    color: '#94A3B8',
  },
  frameworkCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    marginTop: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  frameworkHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  frameworkTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  frameworkTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stackedBar: {
    height: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 5,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12,
  },
  barSegment: {
    height: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendSquare: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginRight: 6,
  },
  legendTitle: {
    fontSize: 12,
    color: '#64748B',
  },
  legendBold: {
    fontWeight: '700',
    color: '#1E293B',
  },
  catCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  catIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  catNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 6,
  },
  topBadge: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  topBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#EF4444',
  },
  catCount: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  catTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  catPercentage: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  catProgressBarTrack: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  catProgressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyCatCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyCatText: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
    fontWeight: '500',
  },
  savingsBanner: {
    backgroundColor: '#4F46E5',
    borderRadius: 18,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  savingsBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  savingsBannerSub: {
    fontSize: 12,
    color: '#E0E7FF',
    marginTop: 2,
  },
});
