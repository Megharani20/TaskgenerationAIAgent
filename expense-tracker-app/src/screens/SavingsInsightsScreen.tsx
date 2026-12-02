import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, Category, UserSettings, SavingsSuggestion } from '../types';
import { analyticsService } from '../services/analytics';
import { SavingsCard } from '../components/SavingsCard';

interface SavingsInsightsScreenProps {
  expenses: Expense[];
  categories: Category[];
  settings: UserSettings;
  onNavigateTab: (tab: any) => void;
}

export const SavingsInsightsScreen: React.FC<SavingsInsightsScreenProps> = ({
  expenses,
  categories,
  settings,
  onNavigateTab,
}) => {
  const [isGeneratingAiTips, setIsGeneratingAiTips] = useState(false);
  const [extraAiTips, setExtraAiTips] = useState<SavingsSuggestion[]>([]);

  const weeklyData = useMemo(() => {
    return analyticsService.calculateWeeklyAnalytics(expenses, categories, new Date());
  }, [expenses, categories]);

  const baseSuggestions = useMemo(() => {
    return analyticsService.generateSavingsSuggestions(weeklyData, settings, expenses);
  }, [weeklyData, settings, expenses]);

  const allSuggestions = useMemo(() => {
    return [...baseSuggestions, ...extraAiTips];
  }, [baseSuggestions, extraAiTips]);

  const totalPotentialMonthlySavings = useMemo(() => {
    return allSuggestions.reduce((sum, s) => sum + s.potentialSavingsMonthly, 0);
  }, [allSuggestions]);

  const sym = settings.currencySymbol;
  const topCategory = weeklyData.topSpendingCategory;

  const handleGenerateCoachTips = async () => {
    setIsGeneratingAiTips(true);
    try {
      const aiTips = await analyticsService.fetchGeminiSavingsTips(weeklyData, settings);
      if (aiTips && aiTips.length > 0) {
        setExtraAiTips(aiTips);
        return;
      }

      // Offline algorithmic fallback tips
      setExtraAiTips([
        {
          id: 'smart_dining_swap',
          title: 'Smart Grocery vs. Dining Swap',
          description: `You logged ${weeklyData.categoryBreakdown.find((c) => c.category.id === 'food_dining')?.count || 3} restaurant/food orders this week. Batch-prepping 2 dinners on Sunday saves ~${sym}900 every single week.`,
          potentialSavingsMonthly: 3600,
          categoryName: 'Food & Dining',
          severity: 'high',
          actionableStep: 'Pick 2 weeknights to make simple 20-minute home meals instead of ordering takeout.',
        },
        {
          id: 'automated_savings_challenge',
          title: 'The 52-Week Micro-Savings Challenge',
          description: `Transferring just ${sym}500 every Monday into a high-yield liquid fund compounds to over ${sym}26,000 extra savings per year without impacting your daily lifestyle.`,
          potentialSavingsMonthly: 2000,
          severity: 'positive',
          actionableStep: `Set an auto-debit of ${sym}500 every Monday at 9 AM directly into a recurring deposit or liquid fund.`,
        },
      ]);
    } finally {
      setIsGeneratingAiTips(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Screen Header */}
        <View style={styles.screenHeader}>
          <Text style={styles.screenTitle}>Smart Savings & Insights</Text>
          <Text style={styles.screenSub}>
            Analyze overspending hotspots and boost your monthly savings
          </Text>
        </View>

        {/* Potential Savings Banner */}
        <View style={styles.potentialCard}>
          <View style={styles.potentialIconWrap}>
            <Ionicons name="trending-up" size={28} color="#10B981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.potentialLabel}>Estimated Monthly Savings Potential</Text>
            <Text style={styles.potentialAmount}>
              +{sym}{totalPotentialMonthlySavings.toLocaleString()}
              <Text style={styles.potentialPeriod}> / month</Text>
            </Text>
            <Text style={styles.potentialSub}>
              By trimming identified overspending leaks across your top categories
            </Text>
          </View>
        </View>

        {/* Highest Spending Category Focus */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Where You Are Spending The Most</Text>
        </View>

        {topCategory && topCategory.total > 0 ? (
          <View style={styles.hotspotCard}>
            <View style={styles.hotspotTop}>
              <View style={[styles.hotspotIconWrap, { backgroundColor: `${topCategory.category.color}20` }]}>
                <Ionicons
                  name={(topCategory.category.icon as any) || 'pricetag'}
                  size={26}
                  color={topCategory.category.color}
                />
              </View>

              <View style={{ flex: 1 }}>
                <View style={styles.hotspotBadgeRow}>
                  <Text style={styles.hotspotCatName}>{topCategory.category.name}</Text>
                  <View style={styles.alertPill}>
                    <Ionicons name="alert-circle" size={13} color="#EF4444" style={{ marginRight: 3 }} />
                    <Text style={styles.alertPillText}>#1 Spending Drain</Text>
                  </View>
                </View>
                <Text style={styles.hotspotSub}>
                  {topCategory.count} purchases logged this week
                </Text>
              </View>
            </View>

            <View style={styles.hotspotStatsRow}>
              <View style={styles.hotspotStatItem}>
                <Text style={styles.hotspotStatLabel}>Total Spent</Text>
                <Text style={styles.hotspotStatVal}>{sym}{topCategory.total.toLocaleString()}</Text>
              </View>

              <View style={styles.hotspotStatItem}>
                <Text style={styles.hotspotStatLabel}>Share of Budget</Text>
                <Text style={[styles.hotspotStatVal, { color: '#EF4444' }]}>{topCategory.percentage}%</Text>
              </View>

              <View style={styles.hotspotStatItem}>
                <Text style={styles.hotspotStatLabel}>Category Type</Text>
                <Text style={styles.hotspotStatVal}>{topCategory.category.type.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.hotspotAdviceBox}>
              <Text style={styles.adviceTitle}>💡 Optimization Strategy:</Text>
              <Text style={styles.adviceBody}>
                {topCategory.category.type === 'want'
                  ? `Because ${topCategory.category.name} is a lifestyle 'Want', cutting back just 1 out of every 3 purchases will immediately save ${sym}${Math.round(topCategory.total * 0.33 * 4).toLocaleString()} this month.`
                  : `Even for essential ${topCategory.category.name}, buying pantry staples in bulk or comparison shopping can shave 15-20% off your recurring bill.`}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.noDataCard}>
            <Text style={styles.noDataText}>No expenses logged yet to detect spending hotspots.</Text>
          </View>
        )}

        {/* AI Savings Coach Action */}
        <View style={styles.coachCard}>
          <View style={styles.coachTop}>
            <Ionicons name="bulb-outline" size={24} color="#6366F1" style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.coachTitle}>Smart Financial Coach</Text>
              <Text style={styles.coachSub}>
                Run algorithmic pattern analysis to discover customized savings tricks
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.coachButton}
            onPress={handleGenerateCoachTips}
            disabled={isGeneratingAiTips}
          >
            {isGeneratingAiTips ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.coachButtonText}>Analyze & Suggest More Savings</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Actionable Suggestions List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Actionable Savings Recommendations</Text>
          <Text style={styles.sectionSubCount}>({allSuggestions.length} tips)</Text>
        </View>

        {allSuggestions.map((suggestion) => (
          <SavingsCard
            key={suggestion.id}
            suggestion={suggestion}
            currencySymbol={sym}
          />
        ))}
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
  potentialCard: {
    backgroundColor: '#0F172A',
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  potentialIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  potentialLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  potentialAmount: {
    fontSize: 26,
    fontWeight: '800',
    color: '#10B981',
    marginTop: 2,
  },
  potentialPeriod: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },
  potentialSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
    lineHeight: 15,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionSubCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6366F1',
    marginLeft: 6,
  },
  hotspotCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  hotspotTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  hotspotIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  hotspotBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hotspotCatName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  alertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  alertPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#EF4444',
  },
  hotspotSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  hotspotStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#FFF1F2',
    borderRadius: 12,
    padding: 12,
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  hotspotStatItem: {
    alignItems: 'center',
  },
  hotspotStatLabel: {
    fontSize: 10,
    color: '#991B1B',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  hotspotStatVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 2,
  },
  hotspotAdviceBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  adviceTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  adviceBody: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  coachCard: {
    backgroundColor: '#EEF2FF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  coachTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  coachTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#312E81',
  },
  coachSub: {
    fontSize: 11,
    color: '#4338CA',
    marginTop: 1,
  },
  coachButton: {
    backgroundColor: '#4F46E5',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    paddingVertical: 10,
  },
  coachButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  noDataCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noDataText: {
    color: '#94A3B8',
    fontSize: 13,
  },
});
