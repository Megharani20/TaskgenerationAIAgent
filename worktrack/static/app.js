const { createApp, ref, computed, onMounted } = Vue;

createApp({
  setup() {
    // Permission Gate State
    const permissionGranted = ref(false);

    const viewMode = ref('daily');
    const selectedDate = ref(new Date().toISOString().split('T')[0]);
    const tasks = ref([]);
    const dailySummary = ref('');
    const syncing = ref(false);
    const lastGeneratedTime = ref('');
    const toast = ref({ show: false, message: '', type: 'success' });

    // Weekly State
    const weeklyData = ref({
      week_start: '',
      week_end: '',
      tasks: [],
      report: null
    });
    const weeklySummary = ref('');

    // Task Modal State
    const modal = ref({
      show: false,
      isAdd: false,
      taskId: null,
      form: {
        project_name: '',
        title: '',
        description: '',
        status: 'Completed',
        category: 'Development'
      }
    });

    // Permissions & Scope Modal State
    const permsModal = ref({
      show: false,
      newFolder: '',
      form: {
        allow_antigravity: true,
        allow_git: true,
        allow_local_files: true,
        author_name: '',
        monitored_folders: []
      }
    });

    const showToast = (message, type = 'success') => {
      toast.value = { show: true, message, type };
      setTimeout(() => {
        toast.value.show = false;
      }, 3500);
    };

    const setToday = () => {
      selectedDate.value = new Date().toISOString().split('T')[0];
      loadTasks();
    };


    // Stats
    const stats = computed(() => {
      const t = tasks.value;
      return {
        total: t.length,
        completed: t.filter(x => x.status === 'Completed').length,
        inProgress: t.filter(x => x.status === 'In Progress').length,
        investigated: t.filter(x => x.status === 'Investigated').length,
      };
    });

    // Group tasks by project
    const groupedTasks = computed(() => {
      const groups = {};
      for (const t of tasks.value) {
        const proj = t.project_name || 'General';
        if (!groups[proj]) groups[proj] = [];
        groups[proj].push(t);
      }
      return groups;
    });

    const weeklyGroupedTasks = computed(() => {
      const groups = {};
      for (const t of weeklyData.value.tasks || []) {
        const proj = t.project_name || 'General';
        if (!groups[proj]) groups[proj] = [];
        groups[proj].push(t);
      }
      return groups;
    });

    const apiFetch = async (url, options = {}) => {
      options.headers = {
        ...(options.headers || {}),
        'X-Access-Token': 'worktrack-session-auth'
      };
      const res = await fetch(url, options);
      if (!res.ok) {
        let msg = `HTTP Error ${res.status}`;
        try {
          const errData = await res.json();
          if (errData.detail) msg = errData.detail;
        } catch (_) {}
        throw new Error(msg);
      }
      return res;
    };


    // Fetch Tasks & Daily Report
    const loadTasks = async () => {
      if (!permissionGranted.value) return;
      try {
        const res = await apiFetch(`/api/reports/daily?date=${selectedDate.value}`);
        const data = await res.json();
        tasks.value = data.tasks || [];
        if (data.report && data.report.summary) {
          dailySummary.value = data.report.summary;
        } else {
          dailySummary.value = '';
        }
      } catch (err) {
        console.error('Error loading tasks:', err);
      }
    };

    // On-Demand Generation: Generate tasks up to this exact minute

    const generateTasksNow = async () => {
      syncing.value = true;
      try {
        const res = await apiFetch(`/api/generate-tasks?target_date=${selectedDate.value}`, { method: 'POST' });
        const data = await res.json();
        tasks.value = data.tasks || [];
        lastGeneratedTime.value = data.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (data.report && data.report.summary) {
          dailySummary.value = data.report.summary;
        }
        showToast(`⚡ Generated ${data.count || 0} tasks up to ${lastGeneratedTime.value}!`, 'success');
      } catch (err) {
        showToast('Generation failed: ' + err.message, 'error');
      } finally {
        syncing.value = false;
      }
    };

    // Trigger Scan
    const triggerSync = async () => {
      syncing.value = true;
      try {
        const res = await apiFetch(`/api/sync?target_date=${selectedDate.value}`, { method: 'POST' });
        const data = await res.json();
        await loadTasks();
        lastGeneratedTime.value = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        showToast(`Sync complete! Found ${data.result?.tasks_synced || 0} activities.`, 'success');
      } catch (err) {
        showToast('Sync failed: ' + err.message, 'error');
      } finally {
        syncing.value = false;
      }
    };

    // Quick Status Update
    const updateTaskStatus = async (task) => {
      try {
        await apiFetch(`/api/tasks/${task.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: task.status })
        });
        showToast(`Updated status to ${task.status}`, 'success');
      } catch (err) {
        showToast('Failed to update status', 'error');
      }
    };

    // Modal Actions
    const openAddModal = () => {
      modal.value = {
        show: true,
        isAdd: true,
        taskId: null,
        form: {
          project_name: Object.keys(groupedTasks.value)[0] || 'Healthcare',
          title: '',
          description: '',
          status: 'Completed',
          category: 'Development'
        }
      };
    };

    const openEditModal = (task) => {
      modal.value = {
        show: true,
        isAdd: false,
        taskId: task.id,
        form: {
          project_name: task.project_name,
          title: task.title,
          description: task.description || '',
          status: task.status,
          category: task.category || 'Development'
        }
      };
    };

    const saveModalTask = async () => {
      if (!modal.value.form.title.trim()) {
        showToast('Please enter a task title', 'error');
        return;
      }

      try {
        if (modal.value.isAdd) {
          const payload = {
            ...modal.value.form,
            task_date: selectedDate.value
          };
          await apiFetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          showToast('New task added successfully', 'success');
        } else {
          await apiFetch(`/api/tasks/${modal.value.taskId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(modal.value.form)
          });
          showToast('Task updated and changes locked', 'success');
        }
        modal.value.show = false;
        await loadTasks();
      } catch (err) {
        showToast('Failed to save task: ' + err.message, 'error');
      }
    };

    // Permissions & Scope Handlers
    const loadPermissions = async () => {
      try {
        const res = await apiFetch('/api/permissions');
        const data = await res.json();
        permsModal.value.form = {
          allow_antigravity: data.allow_antigravity !== false,
          allow_git: data.allow_git !== false,
          allow_local_files: data.allow_local_files !== false,
          author_name: data.author_name || '',
          monitored_folders: data.monitored_folders || []
        };
        permissionGranted.value = data.permission_granted === true;
      } catch (err) {
        console.error('Error loading permissions:', err);
      }
    };

    const openPermissionsModal = async () => {
      await loadPermissions();
      permsModal.value.newFolder = '';
      permsModal.value.show = true;
    };

    const addMonitoredFolder = () => {
      const f = (permsModal.value.newFolder || '').trim();
      if (!f) {
        showToast('Please type a folder path first (e.g. /home/shiid/abdm-bench)', 'error');
        return;
      }
      if (!Array.isArray(permsModal.value.form.monitored_folders)) {
        permsModal.value.form.monitored_folders = [];
      }
      if (permsModal.value.form.monitored_folders.includes(f)) {
        showToast('This folder is already in your monitored list', 'info');
        permsModal.value.newFolder = '';
        return;
      }
      permsModal.value.form.monitored_folders.push(f);
      permsModal.value.newFolder = '';
      showToast(`Added folder: ${f}`, 'success');
    };

    const addSuggestedFolder = (folderPath) => {
      if (!Array.isArray(permsModal.value.form.monitored_folders)) {
        permsModal.value.form.monitored_folders = [];
      }
      if (!permsModal.value.form.monitored_folders.includes(folderPath)) {
        permsModal.value.form.monitored_folders.push(folderPath);
        showToast(`Added: ${folderPath}`, 'success');
      } else {
        showToast('Folder already in monitored list', 'info');
      }
    };

    const removeMonitoredFolder = (idx) => {
      permsModal.value.form.monitored_folders.splice(idx, 1);
    };

    const clearAllMonitoredFolders = () => {
      permsModal.value.form.monitored_folders = [];
      showToast('Cleared monitored folders', 'info');
    };

    const pasteAndAddFolder = async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          permsModal.value.newFolder = text.trim();
          addMonitoredFolder();
        } else {
          showToast('Clipboard is empty. Copy a folder path first.', 'info');
        }
      } catch (err) {
        showToast('Please paste the folder path directly into the input box.', 'info');
      }
    };




    const grantPermissionsAndScan = async () => {
      syncing.value = true;
      try {
        await apiFetch('/api/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(permsModal.value.form)
        });
        permissionGranted.value = true;
        permsModal.value.show = false;
        showToast('Permissions granted! Analyzing system activities...', 'success');
        await generateTasksNow();
      } catch (err) {
        showToast('Failed to save permissions: ' + err.message, 'error');
      } finally {
        syncing.value = false;
      }
    };

    const resetPermissions = async () => {
      if (!confirm('Do you want to reset system read permissions? You will be prompted to grant access again.')) return;
      try {
        await apiFetch('/api/permissions/reset', { method: 'POST' });
        permissionGranted.value = false;
        tasks.value = [];
        showToast('Permissions reset. Please grant permission to analyze.', 'info');
        await loadPermissions();
      } catch (err) {
        showToast('Failed to reset permissions: ' + err.message, 'error');
      }
    };

    const savePermissionsAndScan = grantPermissionsAndScan;

    const deleteTask = async (taskId) => {
      if (!confirm('Are you sure you want to dismiss this task?')) return;
      try {
        await apiFetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
        showToast('Task removed', 'success');
        await loadTasks();
      } catch (err) {
        showToast('Failed to delete task', 'error');
      }
    };

    const saveSummary = async () => {
      try {
        await apiFetch(`/api/reports/daily?date=${selectedDate.value}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summary: dailySummary.value })
        });
        showToast('Daily summary saved successfully', 'success');
      } catch (err) {
        showToast('Failed to save summary', 'error');
      }
    };

    // Weekly Report
    const loadWeeklyReport = async () => {
      try {
        const res = await apiFetch('/api/reports/weekly');
        const data = await res.json();
        weeklyData.value = data;
        weeklySummary.value = data.report?.summary || '';
      } catch (err) {
        showToast('Error loading weekly report', 'error');
      }
    };

    const saveWeeklySummary = async () => {
      try {
        await apiFetch(`/api/reports/weekly?week_start=${weeklyData.value.week_start}&week_end=${weeklyData.value.week_end}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summary: weeklySummary.value })
        });
        showToast('Weekly summary saved successfully', 'success');
      } catch (err) {
        showToast('Failed to save weekly summary', 'error');
      }
    };

    // Copy Markdown
    const copyMarkdown = async (mode) => {
      try {
        let url = `/api/export/markdown?type=${mode}`;
        if (mode === 'daily') {
          url += `&date=${selectedDate.value}`;
        } else {
          url += `&week_start=${weeklyData.value.week_start}&week_end=${weeklyData.value.week_end}`;
        }
        const res = await apiFetch(url);
        const text = await res.text();
        await navigator.clipboard.writeText(text);
        showToast('Markdown copied to clipboard! Ready to paste into Slack/Email.', 'success');
      } catch (err) {
        showToast('Could not copy markdown: ' + err.message, 'error');
      }
    };

    onMounted(async () => {
      await loadPermissions();
      if (permissionGranted.value) {
        await loadTasks();
      }
    });

    return {
      permissionGranted,
      grantPermissionsAndScan,
      resetPermissions,
      viewMode,
      selectedDate,
      setToday,
      tasks,
      groupedTasks,
      stats,
      dailySummary,
      saveSummary,
      syncing,
      generateTasksNow,
      lastGeneratedTime,
      triggerSync,
      updateTaskStatus,
      modal,
      openAddModal,
      openEditModal,
      saveModalTask,
      permsModal,
      openPermissionsModal,
      addMonitoredFolder,
      addSuggestedFolder,
      removeMonitoredFolder,
      clearAllMonitoredFolders,
      pasteAndAddFolder,
      savePermissionsAndScan,
      deleteTask,
      weeklyData,
      weeklySummary,
      weeklyGroupedTasks,
      loadWeeklyReport,
      saveWeeklySummary,
      copyMarkdown,
      toast
    };
  }
}).mount('#app');
