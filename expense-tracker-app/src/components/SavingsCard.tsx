import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SavingsSuggestion } from '../types';

interface SavingsCardProps {
  suggestion: SavingsSuggestion;
  currencySymbol: string;
}

export const SavingsCard: React.FC<SavingsCardProps> = ({ suggestion, currencySymbol }) => {
  const isHigh = suggestion.severity === 'high';
  const isPositive = suggestion.severity === 'positive';

  const accentColor = isHigh ? '#EF4444' : isPositive ? '#10B981' : '#F59E0B';
  const bgColor = isHigh ? '#FEF2F2' : isPositive ? '#ECFDF5' : '#FFFBEB';
  const iconName = isHigh ? 'warning' : isPositive ? 'trophy' : 'bulb';

  return (
    <View style={[styles.card, { borderColor: accentColor }]}>
      <View style={styles.topRow}>
        <View style={[styles.iconWrapper, { backgroundColor: bgColor }]}>
          <Ionicons name={iconName as any} size={20} color={accentColor} />
        </View>

        <View style={styles.headerText}>
          <Text style={styles.title}>{suggestion.title}</Text>
          {suggestion.categoryName && (
            <Text style={[styles.categoryTag, { color: accentColor }]}>
              {suggestion.categoryName} Overspending
            </Text>
          )}
        </View>

        {suggestion.potentialSavingsMonthly > 0 && (
          <View style={[styles.savingsBadge, { backgroundColor: isPositive ? '#D1FAE5' : '#FEE2E2' }]}>
            <Text style={[styles.savingsBadgeText, { color: isPositive ? '#065F46' : '#991B1B' }]}>
              {isPositive ? 'Saved' : 'Save'} ~{currencySymbol}{suggestion.potentialSavingsMonthly.toLocaleString()}/mo
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.description}>{suggestion.description}</Text>

      <View style={styles.actionBox}>
        <Ionicons name="sparkles" size={16} color="#6366F1" style={{ marginRight: 6 }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.actionHeader}>Recommended Savings Action:</Text>
          <Text style={styles.actionText}>{suggestion.actionableStep}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  categoryTag: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  savingsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 6,
  },
  savingsBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  description: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 12,
  },
  actionBox: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  actionText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
    lineHeight: 16,
  },
});
