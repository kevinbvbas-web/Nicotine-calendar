(() => {
  'use strict';

  // ---- Constants ----
  const STORAGE_KEY = 'nicotine-calendar-v1';
  const SETTINGS_KEY = 'nicotine-calendar-settings-v1';
  const THEME_KEY = 'nicotine-calendar-theme';

  // ---- Тема: системная / светлая / тёмная (константы до вызова init()) ----
  const THEME_MEDIA = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const THEME_ORDER = ['system', 'light', 'dark'];
  const THEME_LABELS = { system: 'Системная тема', light: 'Светлая тема', dark: 'Тёмная тема' };
  const THEME_ICONS = { system: '📱', light: '☀️', dark: '🌙' };

  const TYPE_META = {
    cigarette: { label: 'Сигарета', short: 'сиг.', emoji: '🚬', marker: '🚬', color: '#ff7a59', soft: '#fff0ec', unit: ['шт.', 'шт.', 'шт.'], amountLabel: 'Количество' },
    spray:     { label: 'Спрей Никоретте', short: 'спрей', emoji: '💨', marker: '💨', color: '#2aa876', soft: '#ebf8f2', unit: ['доза', 'дозы', 'доз'], amountLabel: 'Дозы' },
    snus:      { label: 'Снюс', short: 'снюс', emoji: '⚪', marker: '⚪', color: '#7c8a99', soft: '#f0f3f7', unit: ['порция', 'порции', 'порций'], amountLabel: 'Порции' },
    gum:       { label: 'Никотиновая жвачка', short: 'жвачка', emoji: '🍬', marker: '🍬', color: '#f59e0b', soft: '#fff8e6', unit: ['шт.', 'шт.', 'шт.'], amountLabel: 'Количество' },
    vape:      { label: 'Вейп', short: 'вейп', emoji: '🫧', marker: '🫧', color: '#8b5cf6', soft: '#f3efff', unit: ['затяжка', 'затяжки', 'затяжек'], amountLabel: 'Затяжки' },
    ecig:      { label: 'Электронная сигарета', short: 'эл. сиг.', emoji: '🔋', marker: '🔋', color: '#0ea5e9', soft: '#ebf8ff', unit: ['сессия', 'сессии', 'сессий'], amountLabel: 'Сессии' }
  };
  const DEFAULT_TRACKED = ['cigarette', 'spray'];
  const TYPE_META_KEYS = Object.keys(TYPE_META);

  const RANGES = {
    '1d':  { label: '1 день', days: 1 },
    '3d':  { label: '3 дня', days: 3 },
    '7d':  { label: 'Неделя', days: 7 },
    '14d': { label: '14 дней', days: 14 },
    '1m':  { label: 'Месяц', days: 30 },
    '3m':  { label: '3 месяца', days: 91 },
    '6m':  { label: '6 месяцев', days: 182 },
    '1y':  { label: 'Год', days: 365 },
    '2y':  { label: '2 года', days: 730 }
  };

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);

  const monthLabel = $('monthLabel');
  const selectedLabel = $('selectedLabel');
  const calendarGrid = $('calendarGrid');
  const legend = $('legend');
  const dayTitle = $('dayTitle');
  const entriesList = $('entriesList');
  const entriesCount = $('entriesCount');
  const emptyState = $('emptyState');
  const entryTemplate = $('entryTemplate');
  const entryForm = $('entryForm');
  const timeInput = $('timeInput');
  const amountInput = $('amountInput');
  const noteInput = $('noteInput');
  const amountLabel = $('amountLabel');
  const submitEntryBtn = $('submitEntryBtn');
  const cancelEditBtn = $('cancelEditBtn');

  // ---- State ----
  const state = {
    data: loadData(),
    settings: loadSettings(),
    viewDate: startOfMonth(new Date()),
    selectedDate: toISODate(new Date()),
    tab: 'calendar',
    chartRange: '14d',
    editingId: null,
    editingDate: null
  };

  // ---- Helpers ----
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }
  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
  function monthPrefix(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
  function formatHumanDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const todayISO = toISODate(new Date());
    if (iso === todayISO) return 'Сегодня, ' + date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    if (iso === toISODate(yesterday)) return 'Вчера, ' + date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    return date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function currentTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function compareEntries(a, b) {
    if (a.time === b.time) return (a.createdAt || 0) - (b.createdAt || 0);
    return a.time < b.time ? -1 : 1;
  }
  function amountWord(type, n) {
    const meta = TYPE_META[type];
    if (!meta) return '';
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return meta.unit[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return meta.unit[1];
    return meta.unit[2];
  }
  function totalsFor(entries) {
    const t = {};
    for (const key of Object.keys(TYPE_META)) t[key] = 0;
    if (!Array.isArray(entries)) return t;
    for (const e of entries) {
      if (!TYPE_META[e.type]) continue;
      t[e.type] += clamp(parseInt(e.amount, 10) || 1, 1, 99);
    }
    return t;
  }
  function countAllEntries(entriesByDate) {
    let n = 0;
    for (const list of Object.values(entriesByDate)) if (Array.isArray(list)) n += list.length;
    return n;
  }
  function ariaLabelForDate(date, totals) {
    const parts = displayTypes().filter(t => totals[t] > 0).map(t => `${TYPE_META[t].label}: ${totals[t]}`);
    return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + (parts.length ? ', ' + parts.join(', ') : ', нет записей');
  }

  // ---- Data ----
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { tracked: DEFAULT_TRACKED.slice() };
      const parsed = JSON.parse(raw);
      const tracked = Array.isArray(parsed.tracked) ? parsed.tracked.filter(t => TYPE_META[t]) : [];
      return { tracked: tracked.length ? tracked : DEFAULT_TRACKED.slice() };
    } catch { return { tracked: DEFAULT_TRACKED.slice() }; }
  }
  function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); }
  function trackedTypes() { return state.settings.tracked.filter(t => TYPE_META[t]); }
  // Продукты для отображения в статистике, графиках и календаре:
  // выбранные в профиле + все реально использованные (есть хотя бы одна запись).
  // Форма ввода при этом показывает только выбранные в профиле (trackedTypes()).
  function displayTypes() {
    const set = new Set(trackedTypes());
    for (const list of Object.values(state.data.entries)) {
      if (!Array.isArray(list)) continue;
      for (const e of list) if (TYPE_META[e.type]) set.add(e.type);
    }
    // Сохраняем канонический порядок TYPE_META
    return TYPE_META_KEYS.filter(t => set.has(t));
  }
  function primaryType() { return trackedTypes()[0] || 'cigarette'; }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { entries: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object' || !parsed.entries) return { entries: {} };
      return { entries: parsed.entries };
    } catch { return { entries: {} }; }
  }
  function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); }
  function getEntries(dateISO) { const list = state.data.entries[dateISO]; return Array.isArray(list) ? list : []; }
  function setEntries(dateISO, entries) {
    if (entries.length) state.data.entries[dateISO] = entries;
    else delete state.data.entries[dateISO];
    saveData();
  }

  // ---- Init ----
  init();

  function init() {
    bindTabs();
    bindCalendar();
    bindEntries();
    bindCharts();
    bindSettings();
    bindDataTransfer();
    bindTheme();
    bindFab();

    timeInput.value = currentTime();
    renderTypeControls();
    render();
    renderProfile();
    refreshThemeControls();

    window.addEventListener('resize', debounce(() => { if (state.tab === 'charts') renderCharts(); }, 120));
    registerServiceWorker();
  }

  // ---- Плавающая кнопка быстрого добавления (FAB) ----
  function bindFab() {
    const fab = $('fabAdd');
    const form = $('entryForm');
    if (!fab || !form) return;

    // Скрываем кнопку, когда форма и так видна на экране
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        fab.classList.toggle('is-hidden', entries[0].isIntersecting);
      }, { threshold: 0.5 });
      io.observe(form);
    }

    fab.addEventListener('click', () => {
      // Если мы на другой вкладке — возвращаемся на «Календарь»
      if (state.tab !== 'calendar') {
        const calendarTabBtn = document.querySelector('.tab-btn[data-tab="calendar"]');
        if (calendarTabBtn) calendarTabBtn.click();
      }
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.classList.remove('flash');
      void form.offsetWidth; // перезапуск анимации подсветки
      form.classList.add('flash');
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    // Отключено для file:// — работает только на GitHub Pages / http(s)
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }

  // ---- Тема: системная / светлая / тёмная ----
  function themePreference() {
    try {
      const t = localStorage.getItem(THEME_KEY);
      if (t === 'light' || t === 'dark' || t === 'system') return t;
    } catch {}
    return 'system';
  }
  function systemTheme() { return THEME_MEDIA && THEME_MEDIA.matches ? 'dark' : 'light'; }
  function currentTheme() {
    const pref = themePreference();
    return pref === 'system' ? systemTheme() : pref;
  }
  function applyTheme(pref) {
    try { localStorage.setItem(THEME_KEY, pref); } catch {}
    const resolved = pref === 'system' ? systemTheme() : pref;
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#12161d' : '#f6f7fb');
    refreshThemeControls();
  }
  function refreshThemeControls() {
    const pref = themePreference();
    const btn = $('themeBtn');
    if (btn) {
      btn.textContent = THEME_ICONS[pref];
      btn.setAttribute('aria-label', THEME_LABELS[pref]);
      btn.title = THEME_LABELS[pref] + ' — нажмите, чтобы сменить';
    }
    document.querySelectorAll('#themeSeg .theme-seg-btn').forEach((b) => {
      const active = b.dataset.pref === pref;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  function bindTheme() {
    const btn = $('themeBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        const next = THEME_ORDER[(THEME_ORDER.indexOf(themePreference()) + 1) % THEME_ORDER.length];
        applyTheme(next);
        if (state.tab === 'charts') renderCharts();
      });
    }
    document.querySelectorAll('#themeSeg .theme-seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        applyTheme(b.dataset.pref);
        if (state.tab === 'charts') renderCharts();
      });
    });
    // Если выбрана «Системная» — реагируем на смену темы телефона
    if (THEME_MEDIA) {
      const onSystemChange = () => {
        if (themePreference() === 'system') {
          applyTheme('system');
          if (state.tab === 'charts') renderCharts();
        }
      };
      if (THEME_MEDIA.addEventListener) THEME_MEDIA.addEventListener('change', onSystemChange);
      else if (THEME_MEDIA.addListener) THEME_MEDIA.addListener(onSystemChange);
    }
  }

  // ---- Tabs ----
  function bindTabs() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => {
          const active = p.id === `tab-${state.tab}`;
          p.classList.toggle('active', active);
          p.hidden = !active;
        });
        if (state.tab === 'charts') renderCharts();
        if (state.tab === 'profile') renderProfile();
      });
    });
  }

  // ---- Calendar ----
  function bindCalendar() {
    $('prevMonth').addEventListener('click', () => { state.viewDate = addMonths(state.viewDate, -1); render(); });
    $('nextMonth').addEventListener('click', () => { state.viewDate = addMonths(state.viewDate, 1); render(); });
    $('todayBtn').addEventListener('click', () => {
      const now = new Date();
      state.viewDate = startOfMonth(now);
      state.selectedDate = toISODate(now);
      if (!state.editingId) timeInput.value = currentTime();
      render();
    });
  }

  function render() {
    renderCalendar();
    renderDay();
    renderStats();
    if (state.tab === 'charts') renderCharts();
  }

  function renderCalendar() {
    const year = state.viewDate.getFullYear();
    const month = state.viewDate.getMonth();
    monthLabel.textContent = state.viewDate.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    selectedLabel.textContent = formatHumanDate(state.selectedDate);

    calendarGrid.innerHTML = '';
    const firstDay = new Date(year, month, 1);
    const offset = (firstDay.getDay() + 6) % 7; // Пн = 0
    const gridStart = new Date(year, month, 1 - offset);
    const todayISO = toISODate(new Date());
    const tracked = displayTypes();

    for (let i = 0; i < 42; i++) {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toISODate(date);
      const inMonth = date.getMonth() === month;
      const totals = totalsFor(getEntries(iso));

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'day-cell';
      cell.dataset.date = iso;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', ariaLabelForDate(date, totals));
      if (!inMonth) cell.classList.add('outside');
      if (iso === todayISO) cell.classList.add('today');
      if (iso === state.selectedDate) { cell.classList.add('selected'); cell.setAttribute('aria-selected', 'true'); }

      const num = document.createElement('span');
      num.className = 'day-num';
      num.textContent = String(date.getDate());

      const markers = document.createElement('span');
      markers.className = 'markers';
      tracked.forEach(t => {
        if (totals[t] > 0) markers.appendChild(markerEl(t, TYPE_META[t].marker + totals[t], TYPE_META[t].color, TYPE_META[t].soft));
      });

      cell.append(num, markers);
      cell.addEventListener('click', () => {
        state.selectedDate = iso;
        if (!inMonth) state.viewDate = startOfMonth(date);
        if (state.editingId && state.editingDate !== iso) cancelEdit();
        render();
      });
      calendarGrid.appendChild(cell);
    }
    renderLegend();
  }

  function markerEl(type, text, color, bg) {
    const m = document.createElement('span');
    m.className = 'marker ' + type;
    m.textContent = text;
    m.style.color = color; m.style.background = bg;
    return m;
  }

  function renderLegend() {
    if (!legend) return;
    legend.innerHTML = '';
    // В легенде календаря показываем только продукты, реально использованные
    // в просматриваемом месяце (есть хотя бы одна запись с этим типом).
    const prefix = monthPrefix(state.viewDate);
    const usedInMonth = new Set();
    for (const [iso, entries] of Object.entries(state.data.entries)) {
      if (!iso.startsWith(prefix) || !Array.isArray(entries)) continue;
      for (const e of entries) if (TYPE_META[e.type]) usedInMonth.add(e.type);
    }
    const list = TYPE_META_KEYS.filter(t => usedInMonth.has(t));
    if (!list.length) {
      const span = document.createElement('span');
      span.className = 'legend-empty';
      span.textContent = 'В этом месяце записей нет';
      legend.appendChild(span);
      return;
    }
    list.forEach(t => {
      const span = document.createElement('span');
      const dot = document.createElement('i');
      dot.className = 'dot';
      dot.style.background = TYPE_META[t].color;
      span.append(dot, document.createTextNode(TYPE_META[t].label));
      legend.appendChild(span);
    });
  }

  // ---- Day entries ----
  function renderTypeControls() {
    const toggle = $('typeToggle');
    if (!toggle) return;
    toggle.innerHTML = '';
    const tracked = trackedTypes();
    const hint = $('noTypesHint');
    if (hint) hint.hidden = tracked.length > 0;
    tracked.forEach((t, idx) => {
      const label = document.createElement('label');
      label.className = 'type-option';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'type';
      input.value = t;
      if (idx === 0) input.checked = true;
      const pill = document.createElement('span');
      pill.className = 'type-pill';
      const icon = document.createElement('span');
      icon.className = 'pill-icon';
      icon.textContent = TYPE_META[t].emoji;
      pill.append(icon, document.createTextNode(TYPE_META[t].label));
      label.append(input, pill);
      toggle.appendChild(label);
    });
    updateAmountLabel();
  }

  function updateAmountLabel() {
    if (!amountLabel) return;
    const type = entryForm.elements.type ? entryForm.elements.type.value : primaryType();
    const meta = TYPE_META[type] || TYPE_META.cigarette;
    amountLabel.textContent = meta.amountLabel;
  }

  function bindEntries() {
    entryForm.addEventListener('change', (e) => { if (e.target.name === 'type') updateAmountLabel(); });
    entryForm.addEventListener('submit', (e) => { e.preventDefault(); saveEntry(); });
    cancelEditBtn.addEventListener('click', () => cancelEdit());
    entriesList.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) { startEdit(editBtn.dataset.editId); return; }
      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) deleteEntry(delBtn.dataset.deleteId);
    });
  }

  function readForm() {
    const tracked = trackedTypes();
    const type = entryForm.elements.type ? entryForm.elements.type.value : primaryType();
    const time = timeInput.value;
    const amount = clamp(parseInt(amountInput.value, 10) || 1, 1, 99);
    const note = noteInput.value.trim();
    if (!type || !TYPE_META[type] || !time) return null;
    if (tracked.length && !tracked.includes(type)) return null;
    return { type, time, amount, note };
  }

  function saveEntry() {
    const form = readForm();
    if (!form) return;

    if (state.editingId && state.editingDate) {
      const oldDate = state.editingDate;
      const id = state.editingId;
      const oldEntries = getEntries(oldDate);
      const existing = oldEntries.find((e) => e.id === id);
      const createdAt = existing ? existing.createdAt : Date.now();
      const updated = { id, ...form, createdAt };

      setEntries(oldDate, oldEntries.filter((e) => e.id !== id));
      const targetEntries = getEntries(state.selectedDate).filter((e) => e.id !== id).concat(updated).sort(compareEntries);
      setEntries(state.selectedDate, targetEntries);

      cancelEdit(true);
      render();
      return;
    }

    const entry = { id: makeId(), ...form, createdAt: Date.now() };
    const entries = getEntries(state.selectedDate).concat(entry).sort(compareEntries);
    setEntries(state.selectedDate, entries);
    noteInput.value = '';
    amountInput.value = '1';
    timeInput.value = currentTime();
    render();
  }

  function startEdit(id) {
    const entry = getEntries(state.selectedDate).find((e) => e.id === id);
    if (!entry) return;
    state.editingId = id;
    state.editingDate = state.selectedDate;
    if (entryForm.elements.type) entryForm.elements.type.value = entry.type;
    timeInput.value = entry.time;
    amountInput.value = String(entry.amount);
    noteInput.value = entry.note || '';
    updateAmountLabel();
    submitEntryBtn.textContent = 'Сохранить изменения';
    cancelEditBtn.hidden = false;
    $('editIndicator').hidden = false;
    entryForm.classList.add('editing');
    renderDay();
    entryForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function cancelEdit(quiet) {
    state.editingId = null;
    state.editingDate = null;
    submitEntryBtn.textContent = 'Добавить запись';
    cancelEditBtn.hidden = true;
    $('editIndicator').hidden = true;
    entryForm.classList.remove('editing');
    if (!quiet) {
      noteInput.value = '';
      amountInput.value = '1';
      timeInput.value = currentTime();
      if (entryForm.elements.type) entryForm.elements.type.value = primaryType();
      updateAmountLabel();
      renderDay();
    }
  }

  function deleteEntry(id) {
    if (state.editingId === id) cancelEdit();
    const entries = getEntries(state.selectedDate).filter((e) => e.id !== id);
    setEntries(state.selectedDate, entries);
    render();
  }

  function renderDay() {
    const entries = getEntries(state.selectedDate).slice().sort(compareEntries);
    dayTitle.textContent = formatHumanDate(state.selectedDate);
    entriesList.innerHTML = '';
    entriesCount.textContent = String(entries.length);
    emptyState.hidden = entries.length > 0;

    for (const entry of entries) {
      const frag = entryTemplate.content.cloneNode(true);
      const item = frag.querySelector('.entry-item');
      const meta = TYPE_META[entry.type] || TYPE_META.cigarette;
      item.classList.add(entry.type);
      if (state.editingId === entry.id) item.classList.add('editing');
      const badge = frag.querySelector('.entry-badge');
      badge.textContent = meta.emoji;
      badge.style.background = meta.soft;
      frag.querySelector('.entry-title').textContent = `${meta.label} · ${entry.amount} ${amountWord(entry.type, entry.amount)}`;
      frag.querySelector('.entry-time').textContent = entry.time;
      frag.querySelector('.entry-note').textContent = entry.note || '';
      frag.querySelector('.edit-btn').dataset.editId = entry.id;
      frag.querySelector('.edit-btn').setAttribute('aria-label', `Редактировать запись: ${meta.label} ${entry.time}`);
      const del = frag.querySelector('.delete-btn');
      del.dataset.deleteId = entry.id;
      del.setAttribute('aria-label', `Удалить запись: ${meta.label} ${entry.time}`);
      entriesList.appendChild(frag);
    }
  }

  // ---- Stats ----
  function renderStats() {
    const tracked = displayTypes();
    const dayTotals = totalsFor(getEntries(state.selectedDate));
    const prefix = monthPrefix(state.viewDate);
    const monthTotals = {}; tracked.forEach(t => monthTotals[t] = 0);
    for (const [iso, entries] of Object.entries(state.data.entries)) {
      if (!iso.startsWith(prefix) || !Array.isArray(entries)) continue;
      const t = totalsFor(entries);
      tracked.forEach(k => monthTotals[k] += (t[k] || 0));
    }
    $('dayStats').innerHTML = tracked.map(t => `<div class="stat-value"><span style="color:${TYPE_META[t].color}">${dayTotals[t] || 0}</span><small>${TYPE_META[t].short}</small></div>`).join('');
    $('monthStats').innerHTML = tracked.map(t => `<div class="stat-value"><span style="color:${TYPE_META[t].color}">${monthTotals[t] || 0}</span><small>${TYPE_META[t].short}</small></div>`).join('');
  }

  // ---- Charts ----
  function bindCharts() {
    $('rangePicker').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-range]');
      if (!btn || !RANGES[btn.dataset.range]) return;
      state.chartRange = btn.dataset.range;
      document.querySelectorAll('.range-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderCharts();
    });
  }

  function renderCharts() {
    const range = RANGES[state.chartRange] || RANGES['14d'];
    $('chartTitle').textContent = rangeLabelTitle(state.chartRange);
    const chartData = getChartData(state.chartRange);
    // В график и его легенду попадают только продукты, у которых есть
    // хотя бы одна ненулевая точка в выбранном диапазоне — лишние
    // (использованные в другие месяцы) нулевые серии не показываем.
    const series = displayTypes()
      .map(t => ({
        label: TYPE_META[t].label, key: t, data: chartData.series[t] || [], color: TYPE_META[t].color
      }))
      .filter(s => (s.data || []).some(v => v > 0));
    renderChartLegend(series);
    drawBarChart($('mainChart'), chartData, series);
    state.lastChart = chartData;
    renderSummary(range);
    $('chartNote').textContent = chartNoteText(state.chartRange);
  }

  function renderChartLegend(series) {
    const box = $('chartLegend');
    if (!box) return;
    box.innerHTML = '';
    series.forEach(s => {
      const span = document.createElement('span');
      const dot = document.createElement('i');
      dot.className = 'dot';
      dot.style.background = s.color;
      span.append(dot, document.createTextNode(s.label));
      box.appendChild(span);
    });
  }

  function rangeLabelTitle(key) {
    const titles = { '1d': 'За сегодня', '3d': 'Последние 3 дня', '7d': 'Последняя неделя', '14d': 'Последние 14 дней', '1m': 'Последний месяц', '3m': 'Последние 3 месяца', '6m': 'Последние 6 месяцев', '1y': 'Последний год', '2y': 'Последние 2 года' };
    return titles[key] || (RANGES[key] ? RANGES[key].label : key);
  }
  function chartNoteText(key) {
    if (key === '1d') return 'По часам за сегодня. Нажмите на столбик, чтобы увидеть детали.';
    if (['3d', '7d', '14d', '1m'].includes(key)) return 'По дням. Нажмите на столбик, чтобы увидеть детали.';
    return 'По месяцам. Нажмите на столбик, чтобы увидеть детали.';
  }

  function getChartData(key) {
    const range = RANGES[key] || RANGES['14d'];
    const today = new Date();
    const labels = [], fullLabels = [];
    const tracked = displayTypes();
    const series = {}; tracked.forEach(t => series[t] = []);

    if (key === '1d') {
      const iso = toISODate(today);
      const buckets = Array.from({ length: 24 }, () => { const o = {}; tracked.forEach(t => o[t] = 0); return o; });
      for (const e of getEntries(iso)) {
        if (!series[e.type]) continue;
        const h = clamp(parseInt(String(e.time).slice(0, 2), 10) || 0, 0, 23);
        buckets[h][e.type] += clamp(parseInt(e.amount, 10) || 0, 0, 99);
      }
      for (let h = 0; h < 24; h++) {
        labels.push(String(h));
        fullLabels.push(`${String(h).padStart(2, '0')}:00`);
        tracked.forEach(t => series[t].push(buckets[h][t] || 0));
      }
      return { labels, series, fullLabels };
    }

    if (['3d', '7d', '14d', '1m'].includes(key)) {
      const days = range.days;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const iso = toISODate(d);
        const t = totalsFor(getEntries(iso));
        labels.push(shortDayLabel(d, days));
        fullLabels.push(d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }));
        tracked.forEach(k => series[k].push(t[k] || 0));
      }
      return { labels, series, fullLabels };
    }

    // По месяцам
    const months = key === '3m' ? 3 : key === '6m' ? 6 : key === '1y' ? 12 : 24;
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const prefix = monthPrefix(d);
      const sums = {}; tracked.forEach(k => sums[k] = 0);
      for (const [iso, entries] of Object.entries(state.data.entries)) {
        if (!iso.startsWith(prefix) || !Array.isArray(entries)) continue;
        const t = totalsFor(entries);
        tracked.forEach(k => sums[k] += (t[k] || 0));
      }
      labels.push(shortMonthLabel(d, months));
      fullLabels.push(d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }));
      tracked.forEach(k => series[k].push(sums[k]));
    }
    return { labels, series, fullLabels };
  }

  function shortDayLabel(d, span) {
    if (span <= 7) return d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric' }).replace('.', '');
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
  }
  function shortMonthLabel(d, span) {
    if (span <= 6) return d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
    const m = d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
    const y = String(d.getFullYear()).slice(2);
    return `${m} '${y}`;
  }

  function ensureChartTooltip() {
    let tip = document.getElementById('chartTooltip');
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = 'chartTooltip';
    tip.className = 'chart-tooltip';
    tip.hidden = true;
    document.body.appendChild(tip);
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#mainChart') && !e.target.closest('#chartTooltip')) tip.hidden = true;
    });
    return tip;
  }

  let chartHitRegions = [];

  function canvasTheme() {
    return currentTheme() === 'dark'
      ? { grid: '#2b3545', tick: '#8b99ad', label: '#8b99ad' }
      : { grid: '#e9eef4', tick: '#8595a8', label: '#68778a' };
  }

  function drawBarChart(canvas, chartData, series) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.parentElement.clientWidth || 300;
    const cssH = 260;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    canvas.style.touchAction = 'manipulation';

    const pad = { top: 16, right: 10, bottom: 44, left: 36 };
    const innerW = cssW - pad.left - pad.right;
    const innerH = cssH - pad.top - pad.bottom;
    const labels = chartData.labels;
    const n = labels.length || 1;
    const maxVal = Math.max(1, ...series.flatMap(s => s.data || []));
    const yMax = niceMax(maxVal);
    const yTicks = buildTicks(yMax);

    const ct = canvasTheme();
    ctx.strokeStyle = ct.grid; ctx.lineWidth = 1;
    ctx.fillStyle = ct.tick; ctx.font = '11px Manrope, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const val of yTicks) {
      const y = pad.top + innerH - (val / yMax) * innerH;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + innerW, y); ctx.stroke();
      ctx.fillText(String(val), pad.left - 6, y);
    }

    const groupW = innerW / n;
    const seriesCount = Math.max(1, series.length);
    const barW = Math.min(20, Math.max(2, (groupW - 8) / seriesCount));
    const labelStep = Math.max(1, Math.ceil(52 / Math.max(groupW, 1)));
    chartHitRegions = [];

    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    let lastLabelEnd = -Infinity;
    for (let i = 0; i < labels.length; i++) {
      const gx = pad.left + i * groupW + groupW / 2;
      const isLast = i === labels.length - 1;
      if (i % labelStep === 0 || isLast) {
        ctx.fillStyle = canvasTheme().label;
        ctx.font = '10px Manrope, sans-serif';
        const slotW = Math.max(24, groupW * labelStep - 4);
        const text = fitLabelText(ctx, labels[i], slotW);
        const w = ctx.measureText(text).width;
        // Не даем подписи выйти за края холста
        let tx = gx;
        if (tx - w / 2 < 2) tx = w / 2 + 2;
        if (tx + w / 2 > cssW - 2) tx = cssW - w / 2 - 2;
        // Подпись рисуется только если не наезжает на предыдущую
        if (tx - w / 2 > lastLabelEnd + 4) {
          ctx.fillText(text, tx, pad.top + innerH + 8);
          lastLabelEnd = tx + w / 2;
        }
      }
      const region = { i, x: pad.left + i * groupW, w: groupW, bars: [] };
      series.forEach((s, si) => {
        const val = (s.data && s.data[i]) || 0;
        const h = (val / yMax) * innerH;
        const x = gx - (seriesCount * barW) / 2 + si * barW;
        const y = pad.top + innerH - h;
        ctx.fillStyle = s.color;
        roundRect(ctx, x + 1, y, Math.max(1, barW - 2), Math.max(0, h), 3);
        ctx.fill();
        region.bars.push({ label: s.label, color: s.color, value: val });
      });
      chartHitRegions.push(region);
    }

    bindChartClicks(canvas, chartData);
  }

  function bindChartClicks(canvas, chartData) {
    if (canvas.dataset.clickBound) return;
    canvas.dataset.clickBound = '1';
    const tip = ensureChartTooltip();
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const region = chartHitRegions.find(r => x >= r.x && x < r.x + r.w);
      if (!region || !state.lastChart) { tip.hidden = true; return; }
      const rows = region.bars.filter(b => b.value > 0);
      const title = state.lastChart.fullLabels[region.i] || '';
      if (!rows.length) {
        tip.innerHTML = `<div class="tip-title">${escapeHtml(title)}</div><div class="tip-row"><span class="tip-name">Нет записей</span></div>`;
      } else {
        tip.innerHTML = `<div class="tip-title">${escapeHtml(title)}</div>` + rows.map(b =>
          `<div class="tip-row"><span class="tip-dot" style="background:${b.color}"></span><span class="tip-name">${escapeHtml(b.label)}</span><span class="tip-val">${b.value}</span></div>`
        ).join('');
      }
      tip.hidden = false;
      const tipW = tip.offsetWidth || 180;
      const cssW = canvas.clientWidth || 300;
      const left = clamp(x + 12, 8, Math.max(8, cssW - tipW - 8));
      const canvasTop = rect.top + window.scrollY;
      tip.style.left = left + 'px';
      tip.style.top = (canvasTop + 20) + 'px';
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fitLabelText(ctx, text, maxW) {
    let t = String(text);
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 2 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t.length < String(text).length ? t + '…' : t;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x, y + h); ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  function niceMax(maxVal) {
    const ticks = 4;
    const raw = maxVal / ticks;
    const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const norm = raw / pow;
    const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    return nice * pow * ticks;
  }

  function buildTicks(yMax) {
    const ticks = [];
    for (let i = 0; i <= 4; i++) ticks.push((yMax / 4) * i);
    return ticks;
  }

  function renderSummary(range) {
    const today = new Date();
    const days = range.days;
    const tracked = displayTypes();
    const sums = {}; tracked.forEach(t => sums[t] = 0);
    let activeDays = 0;
    for (let i = 0; i < days; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const entries = getEntries(toISODate(d));
      if (entries.length) activeDays++;
      const t = totalsFor(entries);
      tracked.forEach(k => sums[k] += (t[k] || 0));
    }
    let html = tracked.map(t => `
      <div class="summary-item">
        <span class="label">${escapeHtml(TYPE_META[t].label)} за период</span>
        <span class="value" style="color:${TYPE_META[t].color}">${sums[t]}</span>
      </div>
      <div class="summary-item">
        <span class="label">Среднее в день (${escapeHtml(TYPE_META[t].short)})</span>
        <span class="value">${(sums[t] / days).toFixed(1).replace(/\.0$/, '')}</span>
      </div>`).join('');
    html += `
      <div class="summary-item" style="grid-column:1/-1">
        <span class="label">Активных дней в периоде</span>
        <span class="value">${activeDays} из ${days}</span>
      </div>`;
    $('summaryGrid').innerHTML = html;
  }

  // ---- Profile (настройки и данные) ----
  function bindSettings() {
    const box = $('productSettings');
    if (!box) return;
    box.addEventListener('change', (e) => {
      const input = e.target.closest('input[name="product"]');
      if (!input) return;
      const type = input.value;
      let tracked = trackedTypes();
      if (input.checked) {
        if (!tracked.includes(type)) tracked = TYPE_META_KEYS.filter(t => tracked.includes(t) || t === type);
      } else {
        tracked = tracked.filter(t => t !== type);
        if (!tracked.length) {
          input.checked = true;
          setMsg('settingsMessage', 'Нужен хотя бы один продукт.', 'error');
          return;
        }
      }
      // Сохраняем порядок как в TYPE_META
      state.settings.tracked = TYPE_META_KEYS.filter(t => tracked.includes(t));
      saveSettings();
      renderTypeControls();
      render();
      setMsg('settingsMessage', 'Сохранено.', 'success');
    });
  }

  function renderSettings() {
    const box = $('productSettings');
    if (!box) return;
    box.innerHTML = '';
    const tracked = trackedTypes();
    for (const key of TYPE_META_KEYS) {
      const meta = TYPE_META[key];
      const label = document.createElement('label');
      label.className = 'product-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = 'product';
      input.value = key;
      input.checked = tracked.includes(key);
      const pill = document.createElement('span');
      pill.className = 'product-pill';
      const icon = document.createElement('span');
      icon.className = 'pill-icon';
      icon.textContent = meta.emoji;
      const name = document.createElement('span');
      name.className = 'product-name';
      name.textContent = meta.label;
      pill.append(icon, name);
      label.append(input, pill);
      box.appendChild(label);
    }
  }

  function renderProfile() {
    renderSettings();
    const stats = $('profileStats');
    if (stats) {
      const total = countAllEntries(state.data.entries);
      const days = Object.keys(state.data.entries).filter(k => Array.isArray(state.data.entries[k]) && state.data.entries[k].length).length;
      stats.innerHTML = `
        <div class="profile-stat"><span class="num">${total}</span><span class="lbl">записей всего</span></div>
        <div class="profile-stat"><span class="num">${days}</span><span class="lbl">дней с записями</span></div>
        <div class="profile-stat"><span class="num">${trackedTypes().length}</span><span class="lbl">продуктов</span></div>`;
    }
  }

  function setMsg(id, text, kind) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.remove('error', 'success');
    if (kind) el.classList.add(kind);
  }

  // ---- Экспорт / импорт ----
  function bindDataTransfer() {
    $('exportBtn').addEventListener('click', exportData);
    $('importInput').addEventListener('change', importData);
  }

  function exportData() {
    try {
      const payload = {
        app: 'nicotine-calendar',
        version: 1,
        exportedAt: new Date().toISOString(),
        entries: state.data.entries
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nicotine-calendar-${toISODate(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg('dataMessage', 'Файл сохранен.', 'success');
    } catch (err) {
      setMsg('dataMessage', 'Не удалось экспортировать: ' + (err.message || err), 'error');
    }
  }

  function importData(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const entries = parsed && typeof parsed === 'object' ? parsed.entries : null;
        if (!entries || typeof entries !== 'object') throw new Error('неверный формат файла');
        // Валидация: чистим неизвестные типы и битые записи
        const clean = {};
        let count = 0;
        for (const [iso, list] of Object.entries(entries)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Array.isArray(list)) continue;
          const valid = list.filter(en => en && TYPE_META[en.type] && en.time);
          if (valid.length) { clean[iso] = valid; count += valid.length; }
        }
        if (!count) throw new Error('в файле нет корректных записей');
        state.data.entries = clean;
        saveData();
        render();
        renderProfile();
        setMsg('dataMessage', `Импортировано записей: ${count}.`, 'success');
      } catch (err) {
        setMsg('dataMessage', 'Ошибка импорта: ' + (err.message || err), 'error');
      }
    };
    reader.onerror = () => setMsg('dataMessage', 'Не удалось прочитать файл.', 'error');
    reader.readAsText(file);
  }
})();
