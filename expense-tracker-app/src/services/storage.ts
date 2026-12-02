import AsyncStorage from '@react-native-async-storage/async-storage';
import { Expense, Category, UserSettings } from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../constants/categories';

const EXPENSES_KEY = '@expenses_data_v1';
const CATEGORIES_KEY = '@categories_data_v1';
const SETTINGS_KEY = '@user_settings_v1';

export const storageService = {
  async getSettings(): Promise<UserSettings> {
    try {
      const data = await AsyncStorage.getItem(SETTINGS_KEY);
      if (data) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
      }
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
      return DEFAULT_SETTINGS;
    } catch (e) {
      console.error('Error reading settings', e);
      return DEFAULT_SETTINGS;
    }
  },

  async saveSettings(settings: Partial<UserSettings>): Promise<UserSettings> {
    try {
      const current = await this.getSettings();
      const updated = { ...current, ...settings };
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
      return updated;
    } catch (e) {
      console.error('Error saving settings', e);
      throw e;
    }
  },

  async getCategories(): Promise<Category[]> {
    try {
      const data = await AsyncStorage.getItem(CATEGORIES_KEY);
      if (data) {
        return JSON.parse(data);
      }
      await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(DEFAULT_CATEGORIES));
      return DEFAULT_CATEGORIES;
    } catch (e) {
      console.error('Error reading categories', e);
      return DEFAULT_CATEGORIES;
    }
  },

  async saveCategory(category: Category): Promise<Category[]> {
    const categories = await this.getCategories();
    const existingIndex = categories.findIndex((c) => c.id === category.id);
    let updated: Category[];
    if (existingIndex >= 0) {
      updated = [...categories];
      updated[existingIndex] = category;
    } else {
      updated = [...categories, category];
    }
    await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(updated));
    return updated;
  },

  async getExpenses(): Promise<Expense[]> {
    try {
      const data = await AsyncStorage.getItem(EXPENSES_KEY);
      if (data) {
        return JSON.parse(data);
      }
      // If first run, seed initial sample data for quick preview
      const initialSeed = this.generateSampleExpenses();
      await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(initialSeed));
      return initialSeed;
    } catch (e) {
      console.error('Error reading expenses', e);
      return [];
    }
  },

  async addExpense(expense: Omit<Expense, 'id' | 'createdAt'>): Promise<Expense> {
    const expenses = await this.getExpenses();
    const newExpense: Expense = {
      ...expense,
      id: 'exp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      createdAt: Date.now(),
    };
    const updated = [newExpense, ...expenses];
    await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(updated));
    return newExpense;
  },

  async updateExpense(updatedExpense: Expense): Promise<Expense[]> {
    const expenses = await this.getExpenses();
    const index = expenses.findIndex((e) => e.id === updatedExpense.id);
    if (index >= 0) {
      const updated = [...expenses];
      updated[index] = updatedExpense;
      await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(updated));
      return updated;
    }
    return expenses;
  },

  async deleteExpense(id: string): Promise<Expense[]> {
    const expenses = await this.getExpenses();
    const updated = expenses.filter((e) => e.id !== id);
    await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(updated));
    return updated;
  },

  async resetToSampleExpenses(): Promise<Expense[]> {
    const samples = this.generateSampleExpenses();
    await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(samples));
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
    return samples;
  },

  async clearAllData(): Promise<void> {
    await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify([]));
    await AsyncStorage.multiRemove([CATEGORIES_KEY, SETTINGS_KEY]);
  },

  generateSampleExpenses(): Expense[] {
    const now = new Date();
    const sampleExpenses: Expense[] = [];

    // Helper to format date offset by days
    const makeDate = (daysAgo: number, hour = 14, min = 30) => {
      const d = new Date(now);
      d.setDate(d.getDate() - daysAgo);
      d.setHours(hour, min, 0, 0);
      return d.toISOString();
    };

    const samples = [
      // Today & yesterday
      { amount: 450, cat: 'food_dining', note: 'Lunch with colleagues', daysAgo: 0, method: 'UPI' },
      { amount: 120, cat: 'transport', note: 'Metro / Auto commute', daysAgo: 0, method: 'UPI' },
      { amount: 780, cat: 'groceries', note: 'Weekly fresh vegetables & milk', daysAgo: 1, method: 'Card' },
      { amount: 1400, cat: 'food_dining', note: 'Weekend dinner takeout', daysAgo: 1, method: 'UPI' },

      // Past 5-7 days (This Week)
      { amount: 249, cat: 'entertainment', note: 'OTT Subscription renewal', daysAgo: 2, method: 'Card' },
      { amount: 650, cat: 'food_dining', note: 'Dinner out with friend', daysAgo: 2, method: 'UPI' },
      { amount: 1800, cat: 'shopping', note: 'New sneakers on sale', daysAgo: 3, method: 'Card' },
      { amount: 350, cat: 'transport', note: 'Cab ride to client office', daysAgo: 3, method: 'UPI' },
      { amount: 500, cat: 'health', note: 'Pharmacy & vitamins', daysAgo: 4, method: 'UPI' },
      { amount: 950, cat: 'groceries', note: 'Supermarket essentials', daysAgo: 5, method: 'UPI' },
      { amount: 1600, cat: 'food_dining', note: 'Family restaurant lunch', daysAgo: 6, method: 'Card' },

      // Past 8-14 days (Last Week)
      { amount: 2200, cat: 'bills_utilities', note: 'Electricity Bill', daysAgo: 8, method: 'NetBanking' },
      { amount: 899, cat: 'bills_utilities', note: 'WiFi broadband bill', daysAgo: 9, method: 'UPI' },
      { amount: 320, cat: 'food_dining', note: 'Coffee & snacks', daysAgo: 10, method: 'UPI' },
      { amount: 2500, cat: 'shopping', note: 'Winter jacket', daysAgo: 11, method: 'Card' },
      { amount: 1200, cat: 'groceries', note: 'Monthly pantry staples', daysAgo: 12, method: 'UPI' },
      { amount: 550, cat: 'food_dining', note: 'Quick burger lunch', daysAgo: 13, method: 'Cash' },
      { amount: 600, cat: 'transport', note: 'Petrol fill up', daysAgo: 14, method: 'Card' },
    ];

    samples.forEach((s, idx) => {
      sampleExpenses.push({
        id: `sample_${idx}_${Date.now()}`,
        amount: s.amount,
        categoryId: s.cat,
        note: s.note,
        date: makeDate(s.daysAgo),
        paymentMethod: s.method as any,
        createdAt: Date.now() - s.daysAgo * 86400000,
      });
    });

    return sampleExpenses;
  },
};
