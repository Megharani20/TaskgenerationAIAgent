import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StatusBar as RNStatusBar,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';

import { Expense, Category, UserSettings, ActiveTab } from './src/types';
import { storageService } from './src/services/storage';
import { notificationService } from './src/services/notifications';
import { DEFAULT_SETTINGS } from './src/constants/categories';

import { HomeScreen } from './src/screens/HomeScreen';
import { WeeklyAnalysisScreen } from './src/screens/WeeklyAnalysisScreen';
import { SavingsInsightsScreen } from './src/screens/SavingsInsightsScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AddExpenseModal } from './src/components/AddExpenseModal';

export default function App() {
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  // Load storage data & schedule notification on mount
  useEffect(() => {
    async function initApp() {
      try {
        const [loadedSettings, loadedCats, loadedExpenses] = await Promise.all([
          storageService.getSettings(),
          storageService.getCategories(),
          storageService.getExpenses(),
        ]);

        setSettings(loadedSettings);
        setCategories(loadedCats);
        setExpenses(loadedExpenses);

        // Schedule daily notification if enabled in settings
        if (loadedSettings.dailyReminderEnabled) {
          await notificationService.scheduleDailyExpenseReminder(
            loadedSettings.dailyReminderHour,
            loadedSettings.dailyReminderMinute
          );
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        setLoading(false);
      }
    }

    initApp();

    // Listen for notification taps to open Add Expense modal directly
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.action === 'open_add_expense') {
        setIsAddModalOpen(true);
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Handlers
  const handleAddExpense = useCallback(async (newExpData: Omit<Expense, 'id' | 'createdAt'>) => {
    try {
      const created = await storageService.addExpense(newExpData);
      setExpenses((prev) => [created, ...prev]);
    } catch (e) {
      Alert.alert('Error', 'Failed to save expense. Please try again.');
    }
  }, []);

  const handleDeleteExpense = useCallback(async (id: string) => {
    try {
      const updated = await storageService.deleteExpense(id);
      setExpenses(updated);
    } catch (e) {
      Alert.alert('Error', 'Failed to delete expense.');
    }
  }, []);

  const handleUpdateSettings = useCallback(async (newSettings: Partial<UserSettings>) => {
    try {
      const updated = await storageService.saveSettings(newSettings);
      setSettings(updated);
    } catch (e) {
      Alert.alert('Error', 'Failed to update settings.');
    }
  }, []);

  const handleResetSampleData = useCallback(async () => {
    const samples = await storageService.resetToSampleExpenses();
    setSettings(DEFAULT_SETTINGS);
    setExpenses(samples);
    Alert.alert('Sample Data Restored', 'Seeded 2 weeks of realistic expenses across all categories.');
  }, []);

  const handleClearAllData = useCallback(async () => {
    Alert.alert(
      'Clear All Data',
      'Are you sure you want to delete all transactions and reset settings?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            await storageService.clearAllData();
            setExpenses([]);
            setSettings(DEFAULT_SETTINGS);
            Alert.alert('Cleared', 'All expense data has been cleared.');
          },
        },
      ]
    );
  }, []);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>Loading Expense Tracker...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />

        {/* Main Content Area */}
        <View style={styles.screenWrapper}>
          {activeTab === 'dashboard' && (
            <HomeScreen
              expenses={expenses}
              categories={categories}
              settings={settings}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onDeleteExpense={handleDeleteExpense}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'weekly' && (
            <WeeklyAnalysisScreen
              expenses={expenses}
              categories={categories}
              settings={settings}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'savings' && (
            <SavingsInsightsScreen
              expenses={expenses}
              categories={categories}
              settings={settings}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'history' && (
            <HistoryScreen
              expenses={expenses}
              categories={categories}
              settings={settings}
              onDeleteExpense={handleDeleteExpense}
              onOpenAddModal={() => setIsAddModalOpen(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onResetSampleData={handleResetSampleData}
              onClearAllData={handleClearAllData}
            />
          )}
        </View>

        {/* Floating Action Button (FAB) to Add Today's Expense */}
        <TouchableOpacity
          style={styles.floatingAddBtn}
          onPress={() => setIsAddModalOpen(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={30} color="#FFFFFF" />
        </TouchableOpacity>

        {/* Bottom Tab Bar */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('dashboard')}
          >
            <Ionicons
              name={activeTab === 'dashboard' ? 'home' : 'home-outline'}
              size={22}
              color={activeTab === 'dashboard' ? '#4F46E5' : '#94A3B8'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'dashboard' && styles.tabLabelActive,
              ]}
            >
              Today
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('weekly')}
          >
            <Ionicons
              name={activeTab === 'weekly' ? 'stats-chart' : 'stats-chart-outline'}
              size={22}
              color={activeTab === 'weekly' ? '#4F46E5' : '#94A3B8'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'weekly' && styles.tabLabelActive,
              ]}
            >
              Weekly
            </Text>
          </TouchableOpacity>

          {/* Spacer for center floating button */}
          <View style={styles.tabSpacer} />

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('savings')}
          >
            <Ionicons
              name={activeTab === 'savings' ? 'sparkles' : 'sparkles-outline'}
              size={22}
              color={activeTab === 'savings' ? '#4F46E5' : '#94A3B8'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'savings' && styles.tabLabelActive,
              ]}
            >
              Savings
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('settings')}
          >
            <Ionicons
              name={activeTab === 'settings' ? 'settings' : 'settings-outline'}
              size={22}
              color={activeTab === 'settings' ? '#4F46E5' : '#94A3B8'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'settings' && styles.tabLabelActive,
              ]}
            >
              Settings
            </Text>
          </TouchableOpacity>
        </View>

        {/* Add Expense Modal */}
        <AddExpenseModal
          visible={isAddModalOpen}
          categories={categories}
          currencySymbol={settings.currencySymbol}
          onClose={() => setIsAddModalOpen(false)}
          onSave={handleAddExpense}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '600',
  },
  screenWrapper: {
    flex: 1,
  },
  floatingAddBtn: {
    position: 'absolute',
    bottom: 28,
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 100,
  },
  tabBar: {
    flexDirection: 'row',
    height: 64,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  tabSpacer: {
    width: 60,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 3,
  },
  tabLabelActive: {
    color: '#4F46E5',
    fontWeight: '700',
  },
});
