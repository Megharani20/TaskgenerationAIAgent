import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, Category, UserSettings } from '../types';
import { ExpenseCard } from '../components/ExpenseCard';

interface HistoryScreenProps {
  expenses: Expense[];
  categories: Category[];
  settings: UserSettings;
  onDeleteExpense: (id: string) => void;
  onOpenAddModal: () => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  expenses,
  categories,
  settings,
  onDeleteExpense,
  onOpenAddModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      // Category filter
      if (selectedCategoryFilter !== 'all' && e.categoryId !== selectedCategoryFilter) {
        return false;
      }
      // Search filter
      if (searchQuery.trim().length > 0) {
        const query = searchQuery.toLowerCase();
        const cat = categoryMap.get(e.categoryId);
        const noteMatch = (e.note || '').toLowerCase().includes(query);
        const catMatch = (cat?.name || '').toLowerCase().includes(query);
        return noteMatch || catMatch;
      }
      return true;
    });
  }, [expenses, selectedCategoryFilter, searchQuery, categoryMap]);

  const filteredTotal = useMemo(() => {
    return filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
  }, [filteredExpenses]);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.screenHeader}>
          <Text style={styles.screenTitle}>Expense History</Text>
          <Text style={styles.screenSub}>Search and filter all logged transactions</Text>
        </View>

        {/* Search bar */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by note, merchant, category..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* Category Horizontal Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContainer}
        >
          <TouchableOpacity
            style={[styles.filterChip, selectedCategoryFilter === 'all' && styles.filterChipActive]}
            onPress={() => setSelectedCategoryFilter('all')}
          >
            <Text
              style={[
                styles.filterChipText,
                selectedCategoryFilter === 'all' && styles.filterChipTextActive,
              ]}
            >
              All ({expenses.length})
            </Text>
          </TouchableOpacity>

          {categories.map((cat) => {
            const isSelected = selectedCategoryFilter === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.filterChip,
                  isSelected && { backgroundColor: cat.color, borderColor: cat.color },
                ]}
                onPress={() => setSelectedCategoryFilter(cat.id)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isSelected && styles.filterChipTextActive,
                  ]}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Filter Summary Banner */}
        <View style={styles.summaryBar}>
          <Text style={styles.summaryCount}>
            {filteredExpenses.length} transaction{filteredExpenses.length !== 1 ? 's' : ''}
          </Text>
          <Text style={styles.summaryTotal}>
            Total: <Text style={styles.boldTotal}>{settings.currencySymbol}{filteredTotal.toLocaleString()}</Text>
          </Text>
        </View>

        {/* Expense List */}
        {filteredExpenses.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="search-outline" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No matching expenses found</Text>
            <Text style={styles.emptySub}>Try clearing filters or search terms</Text>
          </View>
        ) : (
          filteredExpenses.map((expense) => {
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
  screenHeader: {
    marginBottom: 14,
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
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  filterScroll: {
    marginBottom: 14,
  },
  filterContainer: {
    paddingVertical: 2,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  summaryCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  summaryTotal: {
    fontSize: 13,
    color: '#64748B',
  },
  boldTotal: {
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 36,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
  },
});
