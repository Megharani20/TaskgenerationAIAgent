import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const NOTIFICATION_IDENTIFIER = 'daily_expense_reminder';

// Configure notification presentation behavior for foreground alerts
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export const notificationService = {
  async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'web') {
      return false;
    }

    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        return false;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('expense-reminders', {
          name: 'Daily Expense Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#4F46E5',
          sound: 'default',
        });
      }

      return true;
    } catch (err) {
      console.warn('Notifications permission error:', err);
      return false;
    }
  },

  async scheduleDailyExpenseReminder(hour: number = 21, minute: number = 0): Promise<boolean> {
    if (Platform.OS === 'web') return false;

    try {
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) return false;

      // Cancel previous scheduled reminders
      await this.cancelDailyExpenseReminder();

      // Schedule daily notification
      await Notifications.scheduleNotificationAsync({
        identifier: NOTIFICATION_IDENTIFIER,
        content: {
          title: '🌙 Log Today\'s Expenses',
          body: 'How did your spending go today? Take 15 seconds to log your expenses and protect your savings goal! 💰',
          sound: true,
          data: { action: 'open_add_expense' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
        },
      });

      console.log(`Daily reminder successfully scheduled for ${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`);
      return true;
    } catch (error) {
      console.error('Failed to schedule daily expense reminder:', error);
      return false;
    }
  },

  async cancelDailyExpenseReminder(): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDENTIFIER);
    } catch (error) {
      console.warn('Error cancelling notification:', error);
    }
  },

  async triggerImmediateTestNotification(): Promise<boolean> {
    if (Platform.OS === 'web') {
      alert('🔔 Reminder Preview: "🌙 Log Today\'s Expenses: Take 15 seconds to record today\'s spending and protect your savings goal! 💰"');
      return true;
    }

    try {
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) return false;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🌙 Log Today\'s Expenses (Test)',
          body: '🔔 This is your daily end-of-day reminder! Tap to add today\'s expenses and review your budget.',
          sound: true,
          data: { action: 'open_add_expense' },
        },
        trigger: null, // Triggers immediately
      });
      return true;
    } catch (error) {
      console.error('Failed to trigger immediate test notification:', error);
      return false;
    }
  },
};
