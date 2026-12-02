import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, Category } from '../types';

interface ExpenseCardProps {
  expense: Expense;
  category: Category;
  currencySymbol: string;
  onDelete: (id: string) => void;
}

export const ExpenseCard: React.FC<ExpenseCardProps> = ({
  expense,
  category,
  currencySymbol,
  onDelete,
}) => {
  const dateObj = new Date(expense.date);
  const formattedDate = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const formattedTime = dateObj.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const handleDeletePress = () => {
    Alert.alert(
      'Delete Expense',
      `Are you sure you want to remove "${expense.note || category.name}" (${currencySymbol}${expense.amount})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(expense.id) },
      ]
    );
  };

  return (
    <View style={styles.card}>
      <View style={[styles.iconContainer, { backgroundColor: `${category.color}18` }]}>
        <Ionicons name={(category.icon as any) || 'pricetag'} size={22} color={category.color} />
      </View>

      <View style={styles.detailsContainer}>
        <Text style={styles.note} numberOfLines={1}>
          {expense.note || category.name}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.categoryName}>{category.name}</Text>
          <Text style={styles.metaDot}>•</Text>
          <Text style={styles.metaTime}>{formattedDate}, {formattedTime}</Text>
        </View>
      </View>

      <View style={styles.rightContainer}>
        <Text style={styles.amount}>
          -{currencySymbol}{expense.amount.toLocaleString()}
        </Text>
        <View style={styles.badgeRow}>
          <View style={styles.paymentBadge}>
            <Text style={styles.paymentText}>{expense.paymentMethod || 'UPI'}</Text>
          </View>
          <TouchableOpacity onPress={handleDeletePress} style={styles.deleteButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="trash-outline" size={15} color="#94A3B8" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  detailsContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  note: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  metaDot: {
    fontSize: 12,
    color: '#CBD5E1',
    marginHorizontal: 4,
  },
  metaTime: {
    fontSize: 11,
    color: '#94A3B8',
  },
  rightContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: 10,
  },
  amount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 8,
  },
  paymentText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  deleteButton: {
    padding: 2,
  },
});
