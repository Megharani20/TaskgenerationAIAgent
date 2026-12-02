import {
  Expense,
  Category,
  UserSettings,
  WeeklyAnalytics,
  SavingsSuggestion,
  DaySpending,
  CategorySpending,
} from '../types';

export const analyticsService = {
  toLocalDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  // Returns start & end date of the week for a given target date
  getWeekRange(targetDate: Date = new Date()): { start: Date; end: Date } {
    const d = new Date(targetDate);
    const day = d.getDay(); // 0 is Sunday, 1 is Monday...
    // Standardise Monday as start of week, Sunday as end
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    return { start: monday, end: sunday };
  },

  calculateWeeklyAnalytics(
    expenses: Expense[],
    categories: Category[],
    targetDate: Date = new Date()
  ): WeeklyAnalytics {
    const { start: currentWeekStart, end: currentWeekEnd } = this.getWeekRange(targetDate);

    // Calculate previous week range
    const prevWeekTarget = new Date(currentWeekStart);
    prevWeekTarget.setDate(prevWeekTarget.getDate() - 2);
    const { start: prevWeekStart, end: prevWeekEnd } = this.getWeekRange(prevWeekTarget);

    const categoryMap = new Map<string, Category>();
    categories.forEach((c) => categoryMap.set(c.id, c));

    // Filter expenses
    const currentWeekExpenses = expenses.filter((e) => {
      const expDate = new Date(e.date);
      return expDate >= currentWeekStart && expDate <= currentWeekEnd;
    });

    const prevWeekExpenses = expenses.filter((e) => {
      const expDate = new Date(e.date);
      return expDate >= prevWeekStart && expDate <= prevWeekEnd;
    });

    const totalSpent = currentWeekExpenses.reduce((sum, e) => sum + e.amount, 0);
    const prevWeekTotal = prevWeekExpenses.reduce((sum, e) => sum + e.amount, 0);

    let percentageChange = 0;
    if (prevWeekTotal > 0) {
      percentageChange = Math.round(((totalSpent - prevWeekTotal) / prevWeekTotal) * 100);
    }

    // Daily breakdown for Monday through Sunday using local calendar date keys
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dailyTotals: DaySpending[] = [];

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(currentWeekStart);
      dayDate.setDate(currentWeekStart.getDate() + i);
      const dateString = this.toLocalDateKey(dayDate);

      const dayExpenses = currentWeekExpenses.filter((e) => {
        return this.toLocalDateKey(new Date(e.date)) === dateString;
      });

      const dayTotal = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
      dailyTotals.push({
        dayName: dayNames[i],
        dateString,
        total: dayTotal,
      });
    }

    // Category breakdown
    const catSpendMap = new Map<string, { total: number; count: number }>();
    let needsSpent = 0;
    let wantsSpent = 0;

    currentWeekExpenses.forEach((e) => {
      const curr = catSpendMap.get(e.categoryId) || { total: 0, count: 0 };
      catSpendMap.set(e.categoryId, {
        total: curr.total + e.amount,
        count: curr.count + 1,
      });

      const cat = categoryMap.get(e.categoryId);
      if (cat?.type === 'need') {
        needsSpent += e.amount;
      } else if (cat?.type === 'want') {
        wantsSpent += e.amount;
      }
    });

    const categoryBreakdown: CategorySpending[] = [];
    catSpendMap.forEach((val, catId) => {
      const cat = categoryMap.get(catId) || {
        id: catId,
        name: 'Unknown',
        icon: 'pricetag',
        color: '#888',
        type: 'want',
      };
      const percentage = totalSpent > 0 ? Math.round((val.total / totalSpent) * 100) : 0;
      categoryBreakdown.push({
        category: cat,
        total: val.total,
        percentage,
        count: val.count,
      });
    });

    // Sort descending by total amount
    categoryBreakdown.sort((a, b) => b.total - a.total);

    const topSpendingCategory = categoryBreakdown.length > 0 ? categoryBreakdown[0] : null;

    // Highest spending day
    let highestSpendingDay: DaySpending | null = null;
    let maxDaySpend = 0;
    dailyTotals.forEach((d) => {
      if (d.total > maxDaySpend) {
        maxDaySpend = d.total;
        highestSpendingDay = d;
      }
    });

    // Format week label
    const startStr = currentWeekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const endStr = currentWeekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    return {
      weekLabel: `${startStr} - ${endStr}`,
      startDate: currentWeekStart.toISOString(),
      endDate: currentWeekEnd.toISOString(),
      totalSpent,
      prevWeekTotal,
      percentageChange,
      dailyTotals,
      categoryBreakdown,
      topSpendingCategory,
      averageDailySpend: Math.round(totalSpent / 7),
      highestSpendingDay,
      needsSpent,
      wantsSpent,
    };
  },

  generateSavingsSuggestions(
    weekly: WeeklyAnalytics,
    settings: UserSettings,
    allExpenses: Expense[]
  ): SavingsSuggestion[] {
    const suggestions: SavingsSuggestion[] = [];
    const sym = settings.currencySymbol;

    // 1. Highlight where the user is spending the most
    if (weekly.topSpendingCategory && weekly.topSpendingCategory.total > 0) {
      const top = weekly.topSpendingCategory;
      if (top.percentage >= 35) {
        const potentialSave = Math.round(top.total * 0.25 * 4); // Saving 25% over a month
        suggestions.push({
          id: 'top_category_overspend',
          title: `High Concentration in ${top.category.name}`,
          description: `You spent ${sym}${top.total.toLocaleString()} on ${top.category.name} this week — which makes up ${top.percentage}% of your entire weekly budget!`,
          potentialSavingsMonthly: potentialSave,
          categoryName: top.category.name,
          severity: 'high',
          actionableStep: `Trimming just 20-25% from ${top.category.name} (e.g. fewer impulse orders or home meals) puts approx ${sym}${potentialSave.toLocaleString()} back into your monthly savings.`,
        });
      }
    }

    // 2. Discretionary ('Wants') spending analysis (50/30/20 budget framework)
    if (weekly.totalSpent > 0) {
      const wantsPercentage = Math.round((weekly.wantsSpent / weekly.totalSpent) * 100);
      if (wantsPercentage > 35) {
        const excess = weekly.wantsSpent - weekly.totalSpent * 0.3;
        const monthlyExcess = Math.round(excess * 4);
        suggestions.push({
          id: 'wants_ratio_high',
          title: 'Discretionary "Wants" Exceed Recommended 30%',
          description: `${wantsPercentage}% of this week's expenses went to non-essential lifestyle wants (${sym}${weekly.wantsSpent.toLocaleString()}). The standard 50/30/20 guideline recommends keeping wants under 30%.`,
          potentialSavingsMonthly: Math.max(1000, monthlyExcess),
          severity: 'high',
          actionableStep: `Try adopting a "48-Hour Wishlist Rule" before purchasing non-essentials like clothing or impulse tech.`,
        });
      }
    }

    // 3. Peak spending day alert
    if (weekly.highestSpendingDay && weekly.highestSpendingDay.total > weekly.averageDailySpend * 2.2 && weekly.totalSpent > 1000) {
      suggestions.push({
        id: 'weekend_spike',
        title: `Spending Spiked on ${weekly.highestSpendingDay.dayName}`,
        description: `On ${weekly.highestSpendingDay.dayName}, you spent ${sym}${weekly.highestSpendingDay.total.toLocaleString()}, which was more than double your daily average of ${sym}${weekly.averageDailySpend.toLocaleString()}.`,
        potentialSavingsMonthly: Math.round(weekly.highestSpendingDay.total * 0.35 * 4),
        severity: 'medium',
        actionableStep: `Set a weekend daily spending cap of ${sym}${Math.round(weekly.averageDailySpend * 1.5).toLocaleString()} to prevent end-of-week budget drain.`,
      });
    }

    // 4. Frequent micro-transactions leak detection
    const foodAndSnacks = allExpenses.filter(
      (e) => (e.categoryId === 'food_dining' || e.categoryId === 'entertainment') && e.amount <= 350
    );
    if (foodAndSnacks.length >= 4) {
      const microSum = foodAndSnacks.reduce((s, e) => s + e.amount, 0);
      const monthlyLeak = Math.round(microSum * 4);
      suggestions.push({
        id: 'micro_transaction_leak',
        title: 'Small Frequent Purchases Adding Up',
        description: `You logged ${foodAndSnacks.length} small snacks/takeaways under ${sym}350. These micro-leaks seem minor daily, but quietly drain ${sym}${monthlyLeak.toLocaleString()} each month.`,
        potentialSavingsMonthly: Math.round(monthlyLeak * 0.5),
        severity: 'medium',
        actionableStep: `Prep daily beverages/snacks at home or set a weekly pocket-cash limit for incidental snacks.`,
      });
    }

    // 5. Positive reinforcement / Budget progress
    if (weekly.percentageChange < 0) {
      suggestions.push({
        id: 'weekly_savings_win',
        title: `Great Progress! Spending is Down ${Math.abs(weekly.percentageChange)}%`,
        description: `You spent ${Math.abs(weekly.percentageChange)}% less this week compared to last week (${sym}${weekly.totalSpent.toLocaleString()} vs ${sym}${weekly.prevWeekTotal.toLocaleString()}).`,
        potentialSavingsMonthly: Math.round((weekly.prevWeekTotal - weekly.totalSpent) * 4),
        severity: 'positive',
        actionableStep: `Transfer this week's saved ${sym}${(weekly.prevWeekTotal - weekly.totalSpent).toLocaleString()} directly into your Emergency Fund or SIP!`,
      });
    } else if (suggestions.length === 0) {
      // General proactive tip
      suggestions.push({
        id: 'general_automation_tip',
        title: 'Pay Yourself First (50/30/20 Rule)',
        description: `Target allocating 50% for Needs, 30% for Wants, and 20% for Savings. Automating 20% right on salary day ensures consistent financial growth.`,
        potentialSavingsMonthly: Math.round(settings.monthlyBudget * 0.2),
        severity: 'positive',
        actionableStep: `Schedule an automatic transfer of 15-20% to your savings/investment account on the 1st of every month.`,
      });
    }

    return suggestions;
  },

  calculateMonthlyOverview(
    expenses: Expense[],
    monthlyBudget: number
  ): {
    currentMonthTotal: number;
    budgetRemaining: number;
    percentUsed: number;
    daysRemaining: number;
    dailyBudgetRemaining: number;
    projectedTotal: number;
    isOverBudget: boolean;
  } {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed

    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0);

    const daysInMonth = endOfMonth.getDate();
    const currentDay = now.getDate();
    const daysRemaining = Math.max(1, daysInMonth - currentDay);

    const monthExpenses = expenses.filter((e) => {
      const d = new Date(e.date);
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });

    const currentMonthTotal = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    const budgetRemaining = Math.max(0, monthlyBudget - currentMonthTotal);
    const percentUsed = monthlyBudget > 0 ? Math.round((currentMonthTotal / monthlyBudget) * 100) : 0;
    const dailyBudgetRemaining = Math.round(budgetRemaining / daysRemaining);

    // Projected spend at end of month based on current burn rate
    const dailyBurnRate = currentDay > 0 ? currentMonthTotal / currentDay : 0;
    const projectedTotal = Math.round(dailyBurnRate * daysInMonth);
    const isOverBudget = currentMonthTotal > monthlyBudget;

    return {
      currentMonthTotal,
      budgetRemaining,
      percentUsed,
      daysRemaining,
      dailyBudgetRemaining,
      projectedTotal,
      isOverBudget,
    };
  },

  async fetchGeminiSavingsTips(
    weekly: WeeklyAnalytics,
    settings: UserSettings
  ): Promise<SavingsSuggestion[] | null> {
    const apiKey = settings.geminiApiKey?.trim();
    if (!apiKey) return null;

    const summary = weekly.categoryBreakdown
      .map((c) => `${c.category.name}: ${settings.currencySymbol}${c.total} (${c.percentage}%)`)
      .join(', ');

    const prompt = `You are a concise personal finance coach. Analyze this user's weekly spending (${weekly.weekLabel}): Total=${settings.currencySymbol}${weekly.totalSpent}, MonthlyBudget=${settings.currencySymbol}${settings.monthlyBudget}, Breakdown=[${summary || 'None'}]. Return ONLY a JSON array of 2 objects with keys: title, description, potentialSavingsMonthly (number), categoryName (optional string), severity ("high"|"medium"|"positive"), actionableStep.`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      if (!response.ok) return null;
      const json = await response.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed)) return null;

      return parsed.slice(0, 3).map((item: any, idx: number) => ({
        id: `gemini_tip_${Date.now()}_${idx}`,
        title: String(item.title || 'AI Savings Tip'),
        description: String(item.description || ''),
        potentialSavingsMonthly: Math.max(0, Number(item.potentialSavingsMonthly) || 0),
        categoryName: item.categoryName ? String(item.categoryName) : undefined,
        severity: item.severity === 'high' || item.severity === 'positive' ? item.severity : 'medium',
        actionableStep: String(item.actionableStep || ''),
      }));
    } catch (err) {
      console.warn('Gemini savings tips fallback to local engine:', err);
      return null;
    }
  },
};
