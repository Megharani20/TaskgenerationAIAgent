import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, Category, UserSettings } from '../types';
import { BudgetProgress } from '../components/BudgetProgress';
import { ExpenseCard } from '../components/ExpenseCard';
import { analyticsService } from '../services/analytics';

interface HomeScreenProps {
  expenses: Expense[];
  categories: Category[];
  settings: UserSettings;
  onOpenAddModal: () => void;
  onDeleteExpense: (id: string) => void;
  onNavigateTab: (tab: any) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  expenses,
  categories,
  settings,
  onOpenAddModal,
  onDeleteExpense,
  onNavigateTab,
}) => {
  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  // Today's expenses calculation (using local calendar date)
  const todayDateString = analyticsService.toLocalDateKey(new Date());
  const todayExpenses = useMemo(() => {
    return expenses.filter((e) => analyticsService.toLocalDateKey(new Date(e.date)) === todayDateString);
  }, [expenses, todayDateString]);

  const todayTotal = useMemo(() => {
    return todayExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [todayExpenses]);

  // Monthly Overview calculation
  const monthlyOverview = useMemo(() => {
    return analyticsService.calculateMonthlyOverview(expenses, settings.monthlyBudget);
  }, [expenses, settings.monthlyBudget]);

  // Recent 6 transactions
  const recentExpenses = useMemo(() => {
    return expenses.slice(0, 6);
  }, [expenses]);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Top Header */}
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.greeting}>Expense Tracker</Text>
            <Text style={styles.subGreeting}>
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.notificationPill}
            onPress={() => onNavigateTab('settings')}
          >
            <Ionicons
              name={settings.dailyReminderEnabled ? 'notifications' : 'notifications-off-outline'}
              size={18}
              color={settings.dailyReminderEnabled ? '#4F46E5' : '#94A3B8'}
            />
            <Text style={styles.pillText}>
              {settings.dailyReminderEnabled
                ? `${settings.dailyReminderHour.toString().padStart(2, '0')}:${settings.dailyReminderMinute.toString().padStart(2, '0')}`
                : 'Off'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Today's Spend Banner */}
        <View style={styles.todayCard}>
          <View style={styles.todayLeft}>
            <Text style={styles.todayLabel}>Today's Spending</Text>
            <Text style={styles.todayAmount}>
              {settings.currencySymbol}{todayTotal.toLocaleString()}
            </Text>
            <Text style={styles.todayCount}>
              {todayExpenses.length === 0
                ? 'No expenses logged today yet'
                : `${todayExpenses.length} transaction${todayExpenses.length > 1 ? 's' : ''} recorded`}
            </Text>
          </View>

          <TouchableOpacity style={styles.todayAddButton} onPress={onOpenAddModal}>
            <Ionicons name="add" size={22} color="#FFFFFF" />
            <Text style={styles.todayAddText}>Add Today</Text>
          </TouchableOpacity>
        </View>

        {/* Monthly Budget Card */}
        <BudgetProgress
          currentMonthTotal={monthlyOverview.currentMonthTotal}
          monthlyBudget={settings.monthlyBudget}
          budgetRemaining={monthlyOverview.budgetRemaining}
          percentUsed={monthlyOverview.percentUsed}
          daysRemaining={monthlyOverview.daysRemaining}
          dailyBudgetRemaining={monthlyOverview.dailyBudgetRemaining}
          currencySymbol={settings.currencySymbol}
        />

        {/* Quick Review Navigation Banner */}
        <TouchableOpacity
          style={styles.weeklyBanner}
          onPress={() => onNavigateTab('weekly')}
        >
          <View style={styles.weeklyBannerIcon}>
            <Ionicons name="stats-chart" size={24} color="#6366F1" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.weeklyBannerTitle}>End-of-Week Analysis</Text>
            <Text style={styles.weeklyBannerSub}>
              View weekly trends, charts, and peak spending days
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        {/* Recent Transactions Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <TouchableOpacity onPress={() => onNavigateTab('history')}>
            <Text style={styles.viewAllText}>View All ({expenses.length})</Text>
          </TouchableOpacity>
        </View>

        {recentExpenses.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Expenses Recorded</Text>
            <Text style={styles.emptySub}>
              Tap the "+ Add Today" button above to log your first expense!
            </Text>
          </View>
        ) : (
          recentExpenses.map((expense) => {
            const cat = categoryMap.get(expense.categoryId) || {
              id: expense.categoryId,
              name: 'General',
              icon: 'pricetag',
              color: '#6366F1',
              type: 'want',
            };
            return (
              <ExpenseCard
                key={expense.id}
                expense={expense}
                category={cat}
                currencySymbol={settings.currencySymbol}
                onDelete={onDeleteExpense}
              />
            );
          })
        )}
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
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    paddingTop: 8,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  subGreeting: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  notificationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
    marginLeft: 4,
  },
  todayCard: {
    backgroundColor: '#4F46E5',
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 5,
  },
  todayLeft: {
    flex: 1,
  },
  todayLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#C7D2FE',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  todayAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    marginVertical: 4,
  },
  todayCount: {
    fontSize: 12,
    color: '#E0E7FF',
  },
  todayAddButton: {
    backgroundColor: '#4338CA',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#818CF8',
  },
  todayAddText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 4,
  },
  weeklyBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  weeklyBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  weeklyBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  weeklyBannerSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  emptyState: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
});
