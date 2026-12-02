export type CategoryType = 'need' | 'want' | 'savings_investment';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: CategoryType;
  budgetMonthly?: number;
}

export type PaymentMethod = 'UPI' | 'Card' | 'Cash' | 'NetBanking' | 'Wallet';

export interface Expense {
  id: string;
  amount: number;
  categoryId: string;
  note: string;
  date: string; // ISO 8601 string (e.g. "2026-11-25T11:15:00.000Z")
  paymentMethod: PaymentMethod;
  createdAt: number;
}

export interface UserSettings {
  currency: string;
  currencySymbol: string;
  monthlyBudget: number;
  dailyReminderEnabled: boolean;
  dailyReminderHour: number; // 0-23
  dailyReminderMinute: number; // 0-59
  weeklyReviewDay: 'Sunday' | 'Saturday' | 'Monday';
  geminiApiKey?: string;
  hasSeenOnboarding?: boolean;
}

export interface DaySpending {
  dayName: string; // 'Mon', 'Tue', etc.
  dateString: string; // 'YYYY-MM-DD'
  total: number;
}

export interface CategorySpending {
  category: Category;
  total: number;
  percentage: number; // 0 - 100
  count: number;
}

export interface WeeklyAnalytics {
  weekLabel: string;
  startDate: string;
  endDate: string;
  totalSpent: number;
  prevWeekTotal: number;
  percentageChange: number; // e.g. +12.5% or -8%
  dailyTotals: DaySpending[];
  categoryBreakdown: CategorySpending[];
  topSpendingCategory: CategorySpending | null;
  averageDailySpend: number;
  highestSpendingDay: DaySpending | null;
  needsSpent: number;
  wantsSpent: number;
}

export interface SavingsSuggestion {
  id: string;
  title: string;
  description: string;
  potentialSavingsMonthly: number;
  categoryName?: string;
  severity: 'high' | 'medium' | 'positive';
  actionableStep: string;
}

export type ActiveTab = 'dashboard' | 'weekly' | 'savings' | 'history' | 'settings';
