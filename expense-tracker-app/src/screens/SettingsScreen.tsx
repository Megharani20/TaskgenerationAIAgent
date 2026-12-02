import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UserSettings } from '../types';
import { notificationService } from '../services/notifications';

interface SettingsScreenProps {
  settings: UserSettings;
  onUpdateSettings: (newSettings: Partial<UserSettings>) => void;
  onResetSampleData: () => void;
  onClearAllData: () => void;
}

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee (₹)' },
  { code: 'USD', symbol: '$', name: 'US Dollar ($)' },
  { code: 'EUR', symbol: '€', name: 'Euro (€)' },
  { code: 'GBP', symbol: '£', name: 'British Pound (£)' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham (AED)' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar (S$)' },
];

const REMINDER_TIMES = [
  { label: '8:00 PM', hour: 20, minute: 0 },
  { label: '8:30 PM', hour: 20, minute: 30 },
  { label: '9:00 PM (Recommended)', hour: 21, minute: 0 },
  { label: '9:30 PM', hour: 21, minute: 30 },
  { label: '10:00 PM', hour: 22, minute: 0 },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onResetSampleData,
  onClearAllData,
}) => {
  const [budgetInput, setBudgetInput] = useState(settings.monthlyBudget.toString());
  const [geminiKeyInput, setGeminiKeyInput] = useState(settings.geminiApiKey || '');
  const [isTestingNotification, setIsTestingNotification] = useState(false);

  useEffect(() => {
    setBudgetInput(settings.monthlyBudget.toString());
    setGeminiKeyInput(settings.geminiApiKey || '');
  }, [settings.monthlyBudget, settings.geminiApiKey]);

  const handleToggleReminder = async (val: boolean) => {
    onUpdateSettings({ dailyReminderEnabled: val });
    if (val) {
      const scheduled = await notificationService.scheduleDailyExpenseReminder(
        settings.dailyReminderHour,
        settings.dailyReminderMinute
      );
      if (scheduled) {
        Alert.alert('Reminder Activated', `You will receive a daily notification at ${formatTime(settings.dailyReminderHour, settings.dailyReminderMinute)} to log your expenses.`);
      }
    } else {
      await notificationService.cancelDailyExpenseReminder();
      Alert.alert('Reminder Disabled', 'Daily reminder notifications turned off.');
    }
  };

  const handleSelectTime = async (hour: number, minute: number) => {
    onUpdateSettings({ dailyReminderHour: hour, dailyReminderMinute: minute });
    if (settings.dailyReminderEnabled) {
      await notificationService.scheduleDailyExpenseReminder(hour, minute);
      Alert.alert('Reminder Time Updated', `Daily reminder updated to ${formatTime(hour, minute)}.`);
    }
  };

  const handleTestNotification = async () => {
    setIsTestingNotification(true);
    await notificationService.triggerImmediateTestNotification();
    setTimeout(() => {
      setIsTestingNotification(false);
    }, 600);
  };

  const handleSaveBudget = () => {
    const val = parseFloat(budgetInput.trim());
    if (isNaN(val) || val <= 0) {
      Alert.alert('Invalid Budget', 'Please enter a valid monthly budget amount.');
      return;
    }
    onUpdateSettings({ monthlyBudget: val });
    Alert.alert('Budget Saved', `Monthly budget updated to ${settings.currencySymbol}${val.toLocaleString()}.`);
  };

  const handleSelectCurrency = (curr: typeof CURRENCIES[0]) => {
    onUpdateSettings({ currency: curr.code, currencySymbol: curr.symbol });
  };

  const formatTime = (h: number, m: number) => {
    const period = h >= 12 ? 'PM' : 'AM';
    const displayHour = h % 12 || 12;
    return `${displayHour}:${m.toString().padStart(2, '0')} ${period}`;
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Screen Header */}
        <View style={styles.screenHeader}>
          <Text style={styles.screenTitle}>Settings</Text>
          <Text style={styles.screenSub}>Preferences, daily reminder & data management</Text>
        </View>

        {/* 1. Daily End-of-Day Notification Setting */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#EEF2FF' }]}>
              <Ionicons name="notifications" size={20} color="#4F46E5" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Daily End-of-Day Reminder</Text>
              <Text style={styles.sectionDescription}>
                Reminds you every evening to log today's expenses
              </Text>
            </View>
            <Switch
              value={settings.dailyReminderEnabled}
              onValueChange={handleToggleReminder}
              trackColor={{ false: '#CBD5E1', true: '#818CF8' }}
              thumbColor={settings.dailyReminderEnabled ? '#4F46E5' : '#F8FAFC'}
            />
          </View>

          {settings.dailyReminderEnabled && (
            <View style={styles.timeSection}>
              <Text style={styles.subLabel}>Select Reminder Time:</Text>
              <View style={styles.timeChipsRow}>
                {REMINDER_TIMES.map((t) => {
                  const isSelected =
                    settings.dailyReminderHour === t.hour &&
                    settings.dailyReminderMinute === t.minute;
                  return (
                    <TouchableOpacity
                      key={t.label}
                      style={[styles.timeChip, isSelected && styles.timeChipActive]}
                      onPress={() => handleSelectTime(t.hour, t.minute)}
                    >
                      <Text style={[styles.timeChipText, isSelected && styles.timeChipTextActive]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.testNotificationBtn}
                onPress={handleTestNotification}
                disabled={isTestingNotification}
              >
                <Ionicons name="paper-plane-outline" size={16} color="#4F46E5" style={{ marginRight: 6 }} />
                <Text style={styles.testNotificationText}>Test Notification Right Now</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 2. Monthly Budget Setting */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="wallet-outline" size={20} color="#10B981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Monthly Budget Limit</Text>
              <Text style={styles.sectionDescription}>
                Used to compute budget burn rate and savings projections
              </Text>
            </View>
          </View>

          <View style={styles.budgetInputRow}>
            <Text style={styles.budgetSymbolPrefix}>{settings.currencySymbol}</Text>
            <TextInput
              style={styles.budgetTextInput}
              keyboardType="numeric"
              value={budgetInput}
              onChangeText={setBudgetInput}
            />
            <TouchableOpacity style={styles.saveBudgetBtn} onPress={handleSaveBudget}>
              <Text style={styles.saveBudgetBtnText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. Currency Selector */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#FFFBEB' }]}>
              <Ionicons name="cash-outline" size={20} color="#F59E0B" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Preferred Currency</Text>
              <Text style={styles.sectionDescription}>Currently {settings.currencySymbol} ({settings.currency})</Text>
            </View>
          </View>

          <View style={styles.currencyChipsGrid}>
            {CURRENCIES.map((c) => {
              const isSelected = settings.currency === c.code;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[styles.currencyChip, isSelected && styles.currencyChipActive]}
                  onPress={() => handleSelectCurrency(c)}
                >
                  <Text style={[styles.currencyChipText, isSelected && styles.currencyChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 4. Optional AI Coach API Key */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#EEF2FF' }]}>
              <Ionicons name="sparkles-outline" size={20} color="#4F46E5" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>AI Savings Coach (Optional)</Text>
              <Text style={styles.sectionDescription}>
                Add a Gemini API key for AI tips, or leave blank for offline insights
              </Text>
            </View>
          </View>

          <View style={styles.budgetInputRow}>
            <TextInput
              style={styles.budgetTextInput}
              placeholder="Optional Gemini API Key"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              autoCapitalize="none"
              value={geminiKeyInput}
              onChangeText={setGeminiKeyInput}
            />
            <TouchableOpacity
              style={[styles.saveBudgetBtn, { backgroundColor: '#4F46E5' }]}
              onPress={() => {
                onUpdateSettings({ geminiApiKey: geminiKeyInput.trim() || undefined });
                Alert.alert('Saved', geminiKeyInput.trim() ? 'Gemini AI coaching enabled.' : 'Using offline algorithmic insights.');
              }}
            >
              <Text style={styles.saveBudgetBtnText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 5. Data Management */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIconWrap, { backgroundColor: '#FEE2E2' }]}>
              <Ionicons name="server-outline" size={20} color="#EF4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Data & Demo Tools</Text>
              <Text style={styles.sectionDescription}>Offline local storage on device</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.secondaryButton} onPress={onResetSampleData}>
            <Ionicons name="refresh-outline" size={18} color="#4F46E5" style={{ marginRight: 8 }} />
            <Text style={styles.secondaryButtonText}>Re-seed Demo Sample Expenses</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryButton, { marginTop: 10, borderColor: '#FCA5A5' }]}
            onPress={onClearAllData}
          >
            <Ionicons name="trash-outline" size={18} color="#EF4444" style={{ marginRight: 8 }} />
            <Text style={[styles.secondaryButtonText, { color: '#EF4444' }]}>Clear All Expenses & Data</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footerNote}>
          <Text style={styles.footerText}>Mobile Expense Tracker • 100% Offline & Private</Text>
        </View>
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
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  timeSection: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 10,
  },
  timeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  timeChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  timeChipActive: {
    backgroundColor: '#4F46E5',
  },
  timeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  timeChipTextActive: {
    color: '#FFFFFF',
  },
  testNotificationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  testNotificationText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  budgetInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
  },
  budgetSymbolPrefix: {
    fontSize: 20,
    fontWeight: '700',
    color: '#10B981',
    marginRight: 8,
  },
  budgetTextInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    height: 46,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  saveBudgetBtn: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingHorizontal: 18,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  saveBudgetBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  currencyChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
  },
  currencyChip: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  currencyChipActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  currencyChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  currencyChipTextActive: {
    color: '#FFFFFF',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 14,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  footerNote: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  footerText: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
