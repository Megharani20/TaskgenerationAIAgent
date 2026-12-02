const { createApp, ref, computed, onMounted } = Vue;

createApp({
  setup() {
    // Permission & Onboarding State
    const permissionGranted = ref(false);
    const onboardingCompleted = ref(false);
    const setupCancelled = ref(false);
    const lastSyncTime = ref('');

    // System Environment Detection Info
    const systemInfo = ref({
      antigravity_detected: false,
      antigravity_path: '~/.gemini/antigravity/conversation_summaries.db',
      detected_git_name: '',
      detected_git_email: '',
      storage_dir: '~/.local/share/worktrack'
    });

    // Permission Form State
    const permsForm = ref({
      allow_antigravity: false,
      allow_git: false,
      allow_local_files: false,
      ai_consent: false,
      author_name: '',
      author_email: '',
      monitored_folders: []
    });

    const newFolderInput = ref('');

    // UI View State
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

    // Settings Modal State
    const settingsModal = ref({
      show: false
    });

    // Octa Sync State
    const octa = ref({
      busy: false,
      csvText: '',
      items: [],
      stats: {},
      defaults: {
        start_date: '2026-10-04',
        default_project: 'HMS',
        default_user: 'med@weassist.co.in'
      },
      auth: {
        base_url: 'https://octa.weassist.co.in',
        auth_mode: 'token',
        api_key: '',
        api_secret: '',
        username: 'med@weassist.co.in',
        password: ''
      },
      connInfo: {
        connected: false,
        logged_user: '',
        task_user_field: '',
        hms_project_id: '',
        projects: [],
        recent_tasks: []
      }
    });

    const octaSelectedCount = computed(() => {
      return (octa.value.items || []).filter(x => x.include).length;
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

    // Stats Computation
    const stats = computed(() => {
      const t = tasks.value || [];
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
      for (const t of tasks.value || []) {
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

    // API Helper with authentication token & error handling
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

    // Load System Permissions & Detection Info
    const loadPermissions = async () => {
      try {
        const res = await apiFetch('/api/permissions');
        const data = await res.json();

        permissionGranted.value = data.permission_granted === true;
        onboardingCompleted.value = data.onboarding_completed === true;
        lastSyncTime.value = data.last_sync_time || '';

        if (data.system_info) {
          systemInfo.value = {
            antigravity_detected: data.system_info.antigravity_detected || false,
            antigravity_path: data.system_info.antigravity_path || '',
            detected_git_name: data.system_info.detected_git_name || '',
            detected_git_email: data.system_info.detected_git_email || '',
            storage_dir: data.system_info.storage_dir || ''
          };
        }

        permsForm.value = {
          allow_antigravity: data.allow_antigravity === true,
          allow_git: data.allow_git === true,
          allow_local_files: data.allow_local_files === true,
          ai_consent: data.ai_consent === true,
          author_name: data.author_name || (data.system_info ? data.system_info.detected_git_name : ''),
          author_email: data.author_email || (data.system_info ? data.system_info.detected_git_email : ''),
          monitored_folders: Array.isArray(data.monitored_folders) ? data.monitored_folders : []
        };

        if (permissionGranted.value) {
          await loadTasks();
        }
      } catch (err) {
        console.error('Error loading permissions:', err);
      }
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

    // On-Demand Task Generation
    const generateTasksNow = async () => {
      if (!permissionGranted.value) {
        showToast('Please grant permissions first.', 'error');
        return;
      }
      syncing.value = true;
      try {
        const res = await apiFetch(`/api/generate-tasks?target_date=${selectedDate.value}`, { method: 'POST' });
        const data = await res.json();
        tasks.value = data.tasks || [];
        lastGeneratedTime.value = data.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (data.report && data.report.summary) {
          dailySummary.value = data.report.summary;
        }
        showToast(`Discovered ${tasks.value.length} tasks on this computer!`, 'success');
      } catch (err) {
        showToast('Task generation failed: ' + err.message, 'error');
      } finally {
        syncing.value = false;
      }
    };

    // Save Permissions and Continue from First-Time Wizard
    const savePermissionsAndContinue = async () => {
      try {
        const payload = {
          ...permsForm.value,
          permission_granted: true,
          onboarding_completed: true
        };
        const res = await apiFetch('/api/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        permissionGranted.value = true;
        onboardingCompleted.value = true;
        setupCancelled.value = false;
        showToast('Permissions saved! Click "Generate Tasks" when you are ready to scan.', 'success');
        await loadTasks();
      } catch (err) {
        showToast('Failed to save permissions: ' + err.message, 'error');
      }
    };

    // Cancel Setup Wizard
    const cancelSetup = async () => {
      setupCancelled.value = true;
      try {
        await apiFetch('/api/permissions/cancel', { method: 'POST' });
      } catch (_) {}
      showToast('Setup paused. No files were accessed.', 'info');
    };

    const resumeSetup = () => {
      setupCancelled.value = false;
    };

    // Reset Permissions so user is prompted again
    const resetPermissions = async () => {
      if (!confirm('Do you want to reset permissions and re-run the setup wizard? Existing manual task notes will be preserved.')) return;
      try {
        await apiFetch('/api/permissions/reset', { method: 'POST' });
        permissionGranted.value = false;
        onboardingCompleted.value = false;
        setupCancelled.value = false;
        tasks.value = [];
        showToast('Permissions reset. Please review the setup wizard.', 'info');
        await loadPermissions();
      } catch (err) {
        showToast('Failed to reset permissions: ' + err.message, 'error');
      }
    };

    // Folder Management Handlers
    const addMonitoredFolder = () => {
      const f = (newFolderInput.value || '').trim();
      if (!f) {
        showToast('Please type a folder path first (e.g. /home/user/projects/my-app)', 'error');
        return;
      }
      if (!Array.isArray(permsForm.value.monitored_folders)) {
        permsForm.value.monitored_folders = [];
      }
      if (permsForm.value.monitored_folders.includes(f)) {
        showToast('This folder is already in your monitored list', 'info');
        newFolderInput.value = '';
        return;
      }
      permsForm.value.monitored_folders.push(f);
      newFolderInput.value = '';
      showToast(`Added folder: ${f}`, 'success');
    };

    const removeMonitoredFolder = (idx) => {
      permsForm.value.monitored_folders.splice(idx, 1);
    };

    const clearAllMonitoredFolders = () => {
      permsForm.value.monitored_folders = [];
      showToast('Cleared all monitored folders', 'info');
    };

    const pasteAndAddFolder = async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          newFolderInput.value = text.trim();
          addMonitoredFolder();
        } else {
          showToast('Clipboard is empty. Copy a folder path first.', 'info');
        }
      } catch (err) {
        showToast('Please paste the folder path directly into the input box.', 'info');
      }
    };

    // Settings Modal
    const openSettingsModal = () => {
      newFolderInput.value = '';
      settingsModal.value.show = true;
    };

    const saveSettingsAndClose = async () => {
      try {
        const payload = {
          ...permsForm.value,
          permission_granted: true,
          onboarding_completed: true
        };
        await apiFetch('/api/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        settingsModal.value.show = false;
        showToast('Permissions & settings updated successfully!', 'success');
        await loadTasks();
      } catch (err) {
        showToast('Failed to update settings: ' + err.message, 'error');
      }
    };

    // Task Editing & Creation Modal
    const openAddModal = () => {
      modal.value = {
        show: true,
        isAdd: true,
        taskId: null,
        form: {
          project_name: '',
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
          project_name: task.project_name || '',
          title: task.title || '',
          description: task.description || '',
          status: task.status || 'Completed',
          category: task.category || 'Development'
        }
      };
    };

    const saveModalTask = async () => {
      if (!modal.value.form.title.trim()) {
        showToast('Task title is required', 'error');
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
          showToast('Task updated and user changes locked', 'success');
        }
        modal.value.show = false;
        await loadTasks();
      } catch (err) {
        showToast('Failed to save task: ' + err.message, 'error');
      }
    };

    const deleteTask = async (taskId) => {
      if (!confirm('Are you sure you want to remove this task?')) return;
      try {
        await apiFetch(`/api/tasks/${taskId}?permanent=true`, { method: 'DELETE' });
        showToast('Task removed', 'success');
        await loadTasks();
      } catch (err) {
        showToast('Failed to remove task: ' + err.message, 'error');
      }
    };

    // Executive Summary Handlers
    const saveSummary = async () => {
      try {
        await apiFetch(`/api/reports/daily?date=${selectedDate.value}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summary: dailySummary.value, status: 'approved' })
        });
        showToast('Daily summary saved successfully', 'success');
      } catch (err) {
        showToast('Failed to save summary: ' + err.message, 'error');
      }
    };

    const loadWeeklyReport = async () => {
      try {
        const res = await apiFetch('/api/reports/weekly');
        const data = await res.json();
        weeklyData.value = {
          week_start: data.week_start,
          week_end: data.week_end,
          tasks: data.tasks || [],
          report: data.report
        };
        weeklySummary.value = (data.report && data.report.summary) ? data.report.summary : '';
      } catch (err) {
        console.error('Error loading weekly report:', err);
      }
    };

    const saveWeeklySummary = async () => {
      try {
        await apiFetch(`/api/reports/weekly?week_start=${weeklyData.value.week_start}&week_end=${weeklyData.value.week_end}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summary: weeklySummary.value, status: 'approved' })
        });
        showToast('Weekly summary saved successfully', 'success');
      } catch (err) {
        showToast('Failed to save weekly summary: ' + err.message, 'error');
      }
    };

    const copyMarkdown = async (type) => {
      const url = type === 'daily' 
        ? `/api/export/markdown?type=daily&date=${selectedDate.value}`
        : `/api/export/markdown?type=weekly&week_start=${weeklyData.value.week_start}&week_end=${weeklyData.value.week_end}`;
      try {
        const res = await apiFetch(url);
        const text = await res.text();
        await navigator.clipboard.writeText(text);
        showToast('Markdown report copied to clipboard!', 'success');
      } catch (err) {
        showToast('Failed to copy Markdown: ' + err.message, 'error');
      }
    };

    // Octa Sync Handlers
    const loadDefaultOctaSample = async () => {
      try {
        const d = octa.value.defaults;
        const params = new URLSearchParams({
          start_date: d.start_date || '2026-10-04',
          default_project: d.default_project || 'HMS',
          default_user: d.default_user || 'med@weassist.co.in'
        });
        const res = await apiFetch(`/api/octa/local-draft?${params.toString()}`);
        const data = await res.json();
        octa.value.items = data.items || [];
        octa.value.stats = data.stats || {};
        showToast(`Loaded ${octa.value.items.length} tasks from ${d.start_date} onward for review`, 'success');
      } catch (err) {
        showToast('Could not load local draft: ' + err.message, 'error');
      }
    };

    const parseOctaCsvText = async () => {
      if (!octa.value.csvText.trim()) {
        showToast('Please paste CSV text first.', 'error');
        return;
      }
      try {
        const res = await apiFetch('/api/octa/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            csv_text: octa.value.csvText,
            ...octa.value.defaults
          })
        });
        const data = await res.json();
        octa.value.items = data.items || [];
        octa.value.stats = data.stats || {};
        showToast(`Parsed ${octa.value.items.length} tasks for verification`, 'success');
      } catch (err) {
        showToast('Failed to parse CSV: ' + err.message, 'error');
      }
    };

    const handleOctaFileUpload = async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const isXlsx = file.name.toLowerCase().endsWith('.xlsx');
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const payload = { ...octa.value.defaults };
          if (isXlsx) {
            payload.xlsx_base64 = reader.result;
          } else {
            payload.csv_text = reader.result;
          }
          const res = await apiFetch('/api/octa/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          octa.value.items = data.items || [];
          octa.value.stats = data.stats || {};
          showToast(`Loaded ${octa.value.items.length} tasks from ${file.name}`, 'success');
        } catch (err) {
          showToast('File parse failed: ' + err.message, 'error');
        }
      };
      if (isXlsx) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    };

    const setOctaSelection = (mode) => {
      for (const item of octa.value.items) {
        if (mode === 'official') {
          item.include = item.classification === 'official' || item.classification === 'mixed_cleaned';
        } else if (mode === 'none') {
          item.include = false;
        }
      }
    };

    const testOctaConnection = async () => {
      if (!octa.value.auth.base_url.trim()) {
        showToast('Enter Octa Base URL first', 'error');
        return;
      }
      octa.value.busy = true;
      try {
        const res = await apiFetch('/api/octa/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(octa.value.auth)
        });
        const data = await res.json();
        octa.value.connInfo = data;
        showToast(`Connected to Octa as ${data.logged_user}`, 'success');
      } catch (err) {
        octa.value.connInfo = { connected: false, logged_user: '', task_user_field: '', projects: [] };
        showToast('Octa connection failed: ' + err.message, 'error');
      } finally {
        octa.value.busy = false;
      }
    };

    const runOctaSync = async (dryRun) => {
      if (!octa.value.auth.base_url.trim()) {
        showToast('Enter Octa Base URL first', 'error');
        return;
      }
      if (!dryRun && !confirm(`Update ${octaSelectedCount.value} approved task(s) in Octa now?`)) {
        return;
      }
      octa.value.busy = true;
      try {
        const res = await apiFetch('/api/octa/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...octa.value.auth,
            dry_run: dryRun,
            tasks: octa.value.items
          })
        });
        const data = await res.json();
        // Map results back onto rows by index of selected items
        const selected = octa.value.items.filter(x => x.include);
        (data.results || []).forEach((r, i) => {
          if (selected[i]) {
            if (!r.ok) {
              selected[i].sync_status = 'error';
              selected[i].sync_message = r.error || 'Error';
            } else if (r.dry_run) {
              selected[i].sync_status = 'dry_run';
              selected[i].sync_message = 'Preview OK';
            } else {
              selected[i].sync_status = 'synced';
              selected[i].octa_task_id = r.task_id || '';
              selected[i].sync_message = `${r.action} (ToDos closed: ${r.todos_closed})`;
            }
          }
        });
        const modeLabel = dryRun ? 'Dry-run preview' : 'Octa sync';
        showToast(`${modeLabel}: ${data.success_count} succeeded, ${data.error_count} failed`, data.error_count ? 'error' : 'success');
      } catch (err) {
        showToast('Octa sync failed: ' + err.message, 'error');
      } finally {
        octa.value.busy = false;
      }
    };

    onMounted(async () => {
      await loadPermissions();
    });

    return {
      permissionGranted,
      onboardingCompleted,
      setupCancelled,
      systemInfo,
      permsForm,
      newFolderInput,
      viewMode,
      selectedDate,
      tasks,
      dailySummary,
      syncing,
      lastGeneratedTime,
      lastSyncTime,
      toast,
      weeklyData,
      weeklySummary,
      modal,
      settingsModal,
      octa,
      octaSelectedCount,
      stats,
      groupedTasks,
      weeklyGroupedTasks,
      setToday,
      loadTasks,
      generateTasksNow,
      savePermissionsAndContinue,
      cancelSetup,
      resumeSetup,
      resetPermissions,
      addMonitoredFolder,
      removeMonitoredFolder,
      clearAllMonitoredFolders,
      pasteAndAddFolder,
      openSettingsModal,
      saveSettingsAndClose,
      openAddModal,
      openEditModal,
      saveModalTask,
      deleteTask,
      saveSummary,
      loadWeeklyReport,
      saveWeeklySummary,
      copyMarkdown,
      loadDefaultOctaSample,
      parseOctaCsvText,
      handleOctaFileUpload,
      setOctaSelection,
      testOctaConnection,
      runOctaSync
    };
  }
}).mount('#app');
