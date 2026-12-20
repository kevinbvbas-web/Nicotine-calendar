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
    ecig:      { label: 'Электронная сигарета', short: 'эл. сиг.', emoji: '🔋', marker: '🔋', color: '#0ea5e9', soft: '#ebf8ff', unit: ['сессия', 'сессии', 'сессий'], amountLabel: 'Сессии' },
    iqos:      { label: 'Айкос', short: 'айкос', emoji: '🟪', marker: '🟪', color: '#e11d8f', soft: '#fdecf5', unit: ['стик', 'стика', 'стиков'], amountLabel: 'Стики' },
    hookah:    {
      label: 'Кальян', short: 'кальян', emoji: '🪔', marker: '🪔', color: '#0d9488', soft: '#e8f7f4', unit: ['сессия', 'сессии', 'сессий'], amountLabel: 'Сессии',
      // Чаша + шахта + колба + шланг с мундштуком
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.6" y="2" width="6.8" height="2.4" rx="1.2"/><rect x="11.2" y="4.4" width="1.6" height="7"/><path d="M10.7 11.4h2.6v2.9l2.4 5.4c.4.9-.2 1.8-1.2 1.8H9.5c-1 0-1.6-.9-1.2-1.8l2.4-5.4z"/><path d="M12.9 5.6c3.3 0 5.6 1.7 5.6 4.7 0 2.1-.9 3.6-2.4 4.7l-1.1-1.3c1.2-.9 1.9-2 1.9-3.4 0-2-1.7-3.1-4-3.1z"/><rect x="15.2" y="13.9" width="3" height="1.8" rx="0.9"/></svg>'
    },
    cigar:     {
      label: 'Сигара', short: 'сигара', emoji: '🟫', marker: '🟫', color: '#a16207', soft: '#faf3e6', unit: ['шт.', 'шт.', 'шт.'], amountLabel: 'Количество',
      // Сигара с полосой-бандеролью + дымок
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2 15.6a2.3 2.3 0 0 1 3.2-1.2l13 6.1a1.1 1.1 0 0 1-.1 2l-2.6.6L4 17.6a2.3 2.3 0 0 1-.8-2z" transform="rotate(-8 12 17)"/><path d="M16.7 20.6l3-1.4c.9-.4 1.9.5 1.5 1.4l-1 2.2z" transform="rotate(-8 17 20)" opacity="0.45"/><path d="M17.5 3.2c-1.3 1.3-1.3 2.6 0 3.9 1.3 1.3 1.3 2.6 0 3.9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M13.8 2.2c-.9.9-.9 1.8 0 2.7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.6"/></svg>'
    }
  };
  const DEFAULT_TRACKED = ['cigarette', 'spray'];
  const TYPE_META_KEYS = Object.keys(TYPE_META);

  // Оценка усвоенного никотина на единицу измерения (мг). Средние справочные
  // значения, не редактируются — сознательно, ради простоты.
  // Эквивалент в сигаретах = суммарные мг / мг одной сигареты.
  const NICOTINE_MG_PER_UNIT = {
    cigarette: 1.1, // сигарета
    spray: 1,       // доза спрея
    snus: 3,        // порция снюса
    gum: 2,         // жвачка (2 мг, усваивается меньше — берём номинал)
    vape: 0.15,     // затяжка вейпа
    ecig: 1.5,      // сессия электронной сигареты
    iqos: 0.5,      // стик HEETS
    hookah: 10,     // сессия кальяна (грубая оценка)
    cigar: 15       // сигара целиком (крупная, грубая оценка)
  };
  const CIG_EQUIV_BASE = NICOTINE_MG_PER_UNIT.cigarette; // мг в одной сигарете
  const CIGS_PER_PACK = 20;

  const RANGES = {    '1d':  { label: '1 день', days: 1 },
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
  // Суммарный никотин (мг) в списке записей по зашитым коэффициентам.
  function nicotineMg(entries) {
    if (!Array.isArray(entries)) return 0;
    let mg = 0;
    for (const e of entries) {
      const perUnit = NICOTINE_MG_PER_UNIT[e.type];
      if (!perUnit) continue;
      mg += perUnit * clamp(parseInt(e.amount, 10) || 1, 1, 99);
    }
    return mg;
  }
  // Сигаретный эквивалент: сколько «сигарет» набралось по никотину.
  function cigaretteEquiv(entries) { return nicotineMg(entries) / CIG_EQUIV_BASE; }
  // Сумма по типу за последние N дней (включая сегодня).
  function sumTypeForDays(type, days) {
    const today = new Date();
    let sum = 0;
    for (let i = 0; i < days; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      sum += totalsFor(getEntries(toISODate(d)))[type] || 0;
    }
    return sum;
  }
  // Дата последней записи с сигаретой (ISO) или null.
  function lastCigaretteISO() {
    let last = null;
    for (const [iso, list] of Object.entries(state.data.entries)) {
      if (!Array.isArray(list)) continue;
      if (list.some(e => e.type === 'cigarette') && (!last || iso > last)) last = iso;
    }
    return last;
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
      if (!raw) return { tracked: DEFAULT_TRACKED.slice(), packPrice: null };
      const parsed = JSON.parse(raw);
      const tracked = Array.isArray(parsed.tracked) ? parsed.tracked.filter(t => TYPE_META[t]) : [];
      const price = Number(parsed.packPrice);
      return {
        tracked: tracked.length ? tracked : DEFAULT_TRACKED.slice(),
        packPrice: Number.isFinite(price) && price > 0 ? price : null,
        animEnabled: parsed.animEnabled !== false,
        swipesEnabled: parsed.swipesEnabled !== false,
        barDragEnabled: parsed.barDragEnabled !== false,
        checkinEnabled: parsed.checkinEnabled === true,
        checkinTime: typeof parsed.checkinTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.checkinTime) ? parsed.checkinTime : '21:00',
        lastCheckin: typeof parsed.lastCheckin === 'string' ? parsed.lastCheckin : null
      };
    } catch {
      return { tracked: DEFAULT_TRACKED.slice(), packPrice: null, animEnabled: true, swipesEnabled: true, barDragEnabled: true, checkinEnabled: false, checkinTime: '21:00', lastCheckin: null };
    }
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
    bindSwipes();
    bindCalendar();
    bindEntries();
    bindCharts();
    bindSettings();
    bindDataTransfer();
    bindTheme();
    bindFab();
    scheduleCheckinTimer();

    timeInput.value = currentTime();
    renderTypeControls();
    render();
    renderProfile();
    refreshThemeControls();
    positionTabIndicator();
    document.documentElement.classList.toggle('no-anim', !state.settings.animEnabled);
    renderCharts(); // панель графиков видна в карусели — рисуем сразу для превью при свайпе
    window.addEventListener('resize', debounce(() => { positionTabIndicator(); moveCarousel(TAB_ORDER.indexOf(state.tab)); renderCharts(); }, 120));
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
  // «Пилюля»-подсветка активной вкладки: плавно переезжает между кнопками.
  function positionTabIndicator() {
    const ind = $('tabIndicator');
    const active = document.querySelector('.tab-btn.active');
    if (!ind || !active) return;
    ind.style.width = active.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + active.offsetLeft + 'px)';
  }

  // Перетаскивание пилюли по бару: схватил — едет за пальцем, отпустил
  // над вкладкой — вкладка открывается (с обычными анимациями).
  function bindTabBarDrag() {
    const bar = document.querySelector('.tabs');
    const ind = $('tabIndicator');
    if (!bar || !ind) return;
    const btns = [...bar.querySelectorAll('.tab-btn')];
    let startX = null, pillStartLeft = 0;

    const pillCenterX = () => {
      const ir = ind.getBoundingClientRect(), br = bar.getBoundingClientRect();
      return ir.left + ir.width / 2 - br.left;
    };
    const btnUnder = (centerX) => btns.find((b) => {
      const r = b.getBoundingClientRect();
      const left = r.left - bar.getBoundingClientRect().left;
      return centerX >= left && centerX <= left + r.width;
    });

    bar.addEventListener('touchstart', (e) => {
      if (!state.settings.barDragEnabled) { startX = null; return; }
      if (e.touches.length !== 1) { startX = null; return; }
      startX = e.touches[0].clientX;
      const ir = ind.getBoundingClientRect(), br = bar.getBoundingClientRect();
      pillStartLeft = ir.left - br.left;
    }, { passive: true });

    bar.addEventListener('touchmove', (e) => {
      if (startX === null) return;
      const dx = e.touches[0].clientX - startX;
      if (Math.abs(dx) < 10) return; // лёгкое касание — это просто тап по вкладке
      ind.style.transition = 'none';
      const br = bar.getBoundingClientRect();
      const minX = btns[0].offsetLeft;
      const maxX = btns[btns.length - 1].offsetLeft;
      const target = Math.min(maxX, Math.max(minX, pillStartLeft + dx));
      ind.style.transform = 'translateX(' + target + 'px)';
    }, { passive: true });

    bar.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      const moved = Math.abs(dx) >= 10;
      startX = null;
      if (!moved) return; // обычный тап отработает нативный click
      ind.style.transition = '';
      const t = btnUnder(pillCenterX());
      const current = bar.querySelector('.tab-btn.active');
      if (t && t !== current) t.click();      // смена вкладки + анимация пилюли и панели
      else positionTabIndicator();            // вернули на место — пружина назад
    }, { passive: true });
  }

  function bindTabs() {
    bindTabBarDrag();
    const order = ['calendar', 'charts', 'profile'];
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        positionTabIndicator();
        moveCarousel(order.indexOf(state.tab));
        if (state.tab === 'charts') renderCharts();
        if (state.tab === 'profile') renderProfile();
      });
    });
  }

  // ---- Карусель: лента трёх экранов ----
  const TAB_ORDER = ['calendar', 'charts', 'profile'];

  const CAROUSEL_GAP = 16; // px, зазор между панелями (синхронно с styles.css)

  function moveCarousel(idx) {
    const track = $('carouselTrack');
    if (!track) return;
    track.classList.remove('dragging');
    track.style.transform = 'translateX(calc(' + (-idx * 100) + '% + ' + (-idx * CAROUSEL_GAP) + 'px))';
  }

  // ---- Swipe: перелистывание вкладок календарь → графики → профиль ----
  // Лента карусели следует за пальцем 1:1 — соседний экран виден во время
  // жеста. Довёл — вкладка сменилась, вернул — лента отпружинила назад.
  // На крайних вкладках — «сопротивление» (двигается вполсилы).
  function bindSwipes() {
    let startX = null, startY = null, startTarget = null, axis = null;
    const THRESHOLD = 70; // длина свапа, после которой вкладка сменится
    let dragBase = 0;     // базовое смещение ленты в px (считается один раз на жест)

    document.addEventListener('touchstart', (e) => {
      if (!state.settings.swipesEnabled) { startX = null; return; }
      // Жест в нижнем баре — это перетаскивание пилюли, не свап карусели
      if (e.target.closest('.tabs')) { startX = null; return; }
      if (e.touches.length !== 1) { startX = null; return; }
      const t = e.touches[0];
      startX = t.clientX; startY = t.clientY;
      startTarget = e.target;
      axis = null;
      // База в чистых пикселях: transform без calc() идёт по GPU-композитору,
      // это заметно плавнее при быстром пальце
      const idx = TAB_ORDER.indexOf(state.tab);
      const w = (document.querySelector('.carousel') || {}).clientWidth || 0;
      dragBase = -idx * (w + CAROUSEL_GAP);
    }, { passive: true });

    let rafId = null, pendingDx = null;
    const applyDrag = () => {
      rafId = null;
      if (pendingDx === null) return;
      const track = $('carouselTrack');
      if (!track) return;
      track.classList.add('dragging');
      track.style.transform = 'translateX(' + (dragBase + pendingDx) + 'px)';
      pendingDx = null;
    };

    document.addEventListener('touchmove', (e) => {
      if (startX === null) return;
      const t = e.touches[0];
      const dx = t.clientX - startX, dy = t.clientY - startY;
      // Ловим ось жеста один раз. Порог строгий и с запасом по горизонтали:
      // иначе быстрый вертикальный свайп с лёгким наклоном пальца ложно
      // распознаётся как карусель и пружинит скролл обратно.
      if (!axis && Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        axis = 'x';
      } else if (!axis && Math.abs(dy) > 18) {
        axis = 'y';
      }
      if (axis !== 'x') return;
      // Не перехватываем жесты внутри полей ввода (там свап двигает курсор)
      if (startTarget && startTarget.closest('input, textarea, select')) return;
      const idx = TAB_ORDER.indexOf(state.tab);
      if (idx === -1) return;
      // Горизонтальный жест — наш: запрещаем браузеру параллельный скролл,
      // иначе страница дёргается между нашим transform и скроллом
      if (e.cancelable) e.preventDefault();
      const canGo = dx < 0 ? idx < TAB_ORDER.length - 1 : idx > 0;
      // За краем списка лента двигается вполсилы (resistance)
      const eff = canGo ? dx : (dx > 0 ? Math.max(0, dx * 0.35) : Math.min(0, dx * 0.35));
      // Обновляем не чаще одного раза на кадр — без очереди событий между кадрами
      pendingDx = eff;
      if (rafId === null) rafId = requestAnimationFrame(applyDrag);
    }, { passive: false });

    document.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const wasHorizontal = axis === 'x';
      const target = startTarget;
      startX = startY = null; axis = null; startTarget = null;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; pendingDx = null; }
      if (!wasHorizontal) return;
      if (target && target.closest('input, textarea, select')) { moveCarousel(TAB_ORDER.indexOf(state.tab)); return; }
      const idx = TAB_ORDER.indexOf(state.tab);
      if (idx === -1) { moveCarousel(idx); return; }

      if (Math.abs(dx) >= THRESHOLD) {
        const next = dx < 0 ? idx + 1 : idx - 1; // влево — следующая, вправо — предыдущая
        if (next >= 0 && next < TAB_ORDER.length) {
          const btn = document.querySelector(`.tab-btn[data-tab="${TAB_ORDER[next]}"]`);
          if (btn) btn.click(); // лента докатывается через moveCarousel + анимации
          return;
        }
      }
      // Недоведённый или краевой свап — лента возвращается на место
      moveCarousel(idx);
    }, { passive: true });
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
        if (totals[t] > 0) {
          const meta = TYPE_META[t];
          const m = markerEl(t, meta.svg ? '' : meta.marker + totals[t], meta.color, meta.soft);
          // SVG-иконка + число рядом (вместо «квадратного» эмодзи в тексте)
          if (meta.svg) m.innerHTML = meta.svg + '<span class="marker-count">' + totals[t] + '</span>';
          markers.appendChild(m);
        }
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
    // При редактировании записи показываем и её исходный тип — даже если
    // продукт отключён в профиле: иначе непонятно, что именно редактируешь.
    let list = trackedTypes();
    if (state.editingId && state.editingDate) {
      const edited = getEntries(state.editingDate).find((e) => e.id === state.editingId);
      if (edited && TYPE_META[edited.type] && !list.includes(edited.type)) {
        list = TYPE_META_KEYS.filter((t) => list.includes(t) || t === edited.type);
      }
    }
    const hint = $('noTypesHint');
    if (hint) hint.hidden = list.length > 0;
    list.forEach((t, idx) => {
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
      if (TYPE_META[t].svg) icon.innerHTML = TYPE_META[t].svg;
      else icon.textContent = TYPE_META[t].emoji;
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
    const type = entryForm.elements.type ? entryForm.elements.type.value : primaryType();
    const time = timeInput.value;
    const amount = clamp(parseInt(amountInput.value, 10) || 1, 1, 99);
    const note = noteInput.value.trim();
    // Проверяем только валидность типа: при редактировании разрешён и исходный
    // тип записи, даже если продукт сейчас отключён в профиле.
    if (!type || !TYPE_META[type] || !time) return null;
    return { type, time, amount, note };
  }

  // Короткое зелёное подтверждение над нижним баром
  let toastTimer = null;
  function showToast(text) {
    const t = $('toast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }

  // Прокрутка списка записей к последней добавленной (она отсортирована последней).
  // Докручиваем так, чтобы запись встала ПОД нижний бар, а не под ним —
  // поэтому scrollIntoView с block:'nearest' тут недостаточно.
  function scrollToListEnd() {
    const last = entriesList.lastElementChild;
    const panel = document.getElementById('tab-' + state.tab);
    if (!last || !panel) return;
    const reserve = 90; // высота нижнего бара + небольшой отступ
    const pr = panel.getBoundingClientRect();
    const lr = last.getBoundingClientRect();
    const delta = lr.bottom - (pr.bottom - reserve);
    if (delta > 0) {
      panel.scrollTo({ top: panel.scrollTop + delta, behavior: 'smooth' });
    }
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
      showToast('Изменения сохранены');
      scrollToListEnd();
      return;
    }

    const entry = { id: makeId(), ...form, createdAt: Date.now() };
    const entries = getEntries(state.selectedDate).concat(entry).sort(compareEntries);
    setEntries(state.selectedDate, entries);
    noteInput.value = '';
    amountInput.value = '1';
    timeInput.value = currentTime();
    render();
    showToast('Добавлено: ' + TYPE_META[form.type].label);
    scrollToListEnd();
  }

  function startEdit(id) {
    const entry = getEntries(state.selectedDate).find((e) => e.id === id);
    if (!entry) return;
    state.editingId = id;
    state.editingDate = state.selectedDate;
    // Перерисовываем пилюли типов: для записи с типом вне профиля
    // добавляется её исходный тип (см. renderTypeControls).
    renderTypeControls();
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
    // Убираем пилюлю исходного типа редактируемой записи
    renderTypeControls();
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
      if (meta.svg) { badge.innerHTML = meta.svg; badge.style.color = meta.color; }
      else badge.textContent = meta.emoji;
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
    renderSmokeFree();
  }

  // Счётчик «дней без сигарет»: считается сам, настраивать нечего.
  function renderSmokeFree() {
    const el = $('smokeFree');
    if (!el) return;
    const last = lastCigaretteISO();
    el.hidden = true;
    if (!last) return;
    const [y, m, d] = last.split('-').map(Number);
    const days = Math.floor((new Date(toISODate(new Date())) - new Date(y, m - 1, d)) / 86400000);
    const word = days % 10 === 1 && days % 100 !== 11 ? 'день' : ([2,3,4].includes(days % 10) && ![12,13,14].includes(days % 100) ? 'дня' : 'дней');
    el.hidden = false;
    if (days <= 0) {
      el.innerHTML = `🚭 Последняя сигарета была сегодня — <b>день 1</b> начнётся завтра`;
    } else {
      el.innerHTML = `🚭 Последняя сигарета: <b>${days} ${word}</b> назад (${new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })})`;
    }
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
    drawBarChart($('mainChart'), chartData, series, { hitRegions: [], lastChart: chartData });
    // Никотин (мг) за тот же период — один агрегированный ряд
    const mgSeries = buildNicotineSeries(chartData);
    drawBarChart($('nicotineChart'), chartData, mgSeries, { hitRegions: [], lastChart: chartData });
    state.lastChart = chartData;
    renderSummary(range);
    renderInsights();
    renderHeatmap();
    $('chartNote').textContent = chartNoteText(state.chartRange);
    const nicNote = $('nicotineChartNote');
    if (nicNote) nicNote.textContent =
      'Суммарный никотин по всем продуктам за выбранный выше период. Для справки: одна сигарета ≈ ' +
      NICOTINE_MG_PER_UNIT.cigarette + ' мг никотина — все значения приводятся к этой шкале.';
  }

  // Суммарный никотин (мг) по всем отображаемым продуктам для каждой точки графика.
  function buildNicotineSeries(chartData) {
    const tracked = displayTypes();
    const data = (chartData.labels || []).map((_, i) => {
      let mg = 0;
      for (const t of tracked) {
        const v = chartData.series[t] && chartData.series[t][i];
        if (v) mg += v * (NICOTINE_MG_PER_UNIT[t] || 0);
      }
      return Math.round(mg * 10) / 10;
    });
    return [{ label: 'Никотин, мг', key: '__mg__', data, color: '#6366f1' }];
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
      // Клик вне любого из графиков и подсказки — закрываем подсказку
      if (!e.target.closest('#mainChart') && !e.target.closest('#nicotineChart') && !e.target.closest('#chartTooltip')) tip.hidden = true;
    });
    // Скролл панели или жест пальцем — подсказка неактуальна, прячем
    document.querySelectorAll('.carousel-track > .tab-panel').forEach((p) =>
      p.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true }));
    document.addEventListener('touchmove', () => { tip.hidden = true; }, { passive: true });
    return tip;
  }

  // ---- drawBarChart / bindChartClicks: hit-регионы передаются в chartCtx ----

  function canvasTheme() {
    return currentTheme() === 'dark'
      ? { grid: '#2b3545', tick: '#8b99ad', label: '#8b99ad' }
      : { grid: '#e9eef4', tick: '#8595a8', label: '#68778a' };
  }

  function drawBarChart(canvas, chartData, series, chartCtx) {
    // Обработчик тапов привязан один раз и читает геометрию отсюда —
    // всегда актуальную, а не из замыкания первой отрисовки
    canvas._chartCtx = chartCtx;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    // Ширину берём из контейнера: после фиксации style.width у канваса
    // clientWidth всегда возвращает старую ширину и график перестаёт расти
    const cssW = canvas.parentElement.clientWidth || canvas.clientWidth || 300;
    const cssH = 260;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    // CSS-размер должен совпадать с логическим, иначе на экранах с DPR > 1
    // (iPhone и др.) канвас растягивается и координаты тапа не совпадают
    // с нарисованными столбиками
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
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
    chartCtx.hitRegions = chartCtx.hitRegions || [];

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
      chartCtx.hitRegions.push(region);
    }

    bindChartClicks(canvas, chartCtx);
  }

  function bindChartClicks(canvas, chartCtx) {
    if (canvas.dataset.clickBound) return;
    canvas.dataset.clickBound = '1';
    const tip = ensureChartTooltip();
    let shownRegion = null; // индекс региона, для которого сейчас показана подсказка
    let tipHideTimer = null;
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const cc = canvas._chartCtx || chartCtx;
      const regions = cc.hitRegions || [];
      let region = regions.find(r => x >= r.x && x < r.x + r.w);
      // Тап в пустой слот: если слева/справа вплотную есть день с записями,
      // показываем его — пальцем сложно попасть в узкий слот мимо столбика.
      if (region && !region.bars.some(b => b.value > 0)) {
        const neighbours = regions.filter(r => r.i === region.i - 1 || r.i === region.i + 1)
          .filter(r => r.bars.some(b => b.value > 0));
        if (neighbours.length) {
          neighbours.sort((a, b) => Math.abs(a.x + a.w / 2 - x) - Math.abs(b.x + b.w / 2 - x));
          const best = neighbours[0];
          if (Math.abs(best.x + best.w / 2 - x) <= best.w) region = best;
        }
      }
      // Повторный тап по тому же столбику — просто закрываем подсказку
      if (region && shownRegion === region.i && !tip.hidden) {
        tip.hidden = true;
        shownRegion = null;
        return;
      }
      shownRegion = region ? region.i : null;
      if (!region || !cc.lastChart) { tip.hidden = true; return; }
      const rows = region.bars.filter(b => b.value > 0);
      const title = cc.lastChart.fullLabels[region.i] || '';
      if (!rows.length) {
        tip.innerHTML = `<div class="tip-title">${escapeHtml(title)}</div><div class="tip-row"><span class="tip-name">Нет записей</span></div>`;
      } else {
        tip.innerHTML = `<div class="tip-title">${escapeHtml(title)}</div>` + rows.map(b =>
          `<div class="tip-row"><span class="tip-dot" style="background:${b.color}"></span><span class="tip-name">${escapeHtml(b.label)}</span><span class="tip-val">${b.value}</span></div>`
        ).join('');
      }
      tip.hidden = false;
      // Подсказка не должна висеть вечно — сама скрывается через 4 секунды
      clearTimeout(tipHideTimer);
      tipHideTimer = setTimeout(() => { tip.hidden = true; shownRegion = null; }, 4000);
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
    // Шкала из 4 делений: берём ближайшее целое, кратное 4 (и не меньше 4),
    // чтобы подписи оси всегда были целыми — без 1.5 и 2.5.
    return Math.max(4, Math.ceil(maxVal / 4) * 4);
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

  // ---- Мотивационные блоки ----
  function formatMoney(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽'; }

  function renderInsights() {
    const grid = $('insightsGrid');
    if (!grid) return;
    const items = [];

    // 📉 Тренд: эта неделя (7 дней) против предыдущей, по сигаретам.
    const thisWeek = sumTypeForDays('cigarette', 7);
    const prevWeek = sumTypeForDays('cigarette', 14) - thisWeek;
    if (prevWeek > 0 || thisWeek > 0) {
      let trendHtml;
      if (prevWeek === 0) {
        trendHtml = `<span class="insight-value">${thisWeek}</span><span class="insight-sub">Сигарет за неделю: первая неделя с записями</span>`;
      } else {
        const diff = Math.round((thisWeek - prevWeek) / prevWeek * 100);
        const cls = diff < 0 ? 'good' : diff > 0 ? 'bad' : 'neutral';
        const arrow = diff < 0 ? '↓' : diff > 0 ? '↑' : '→';
        trendHtml = `<span class="insight-value">${thisWeek} <span class="insight-delta ${cls}">${arrow} ${Math.abs(diff)}%</span></span><span class="insight-sub">Сигарет за неделю: было ${prevWeek} на прошлой</span>`;
      }
      items.push({ icon: '📉', title: 'Тренд недели', html: trendHtml });
    }

    // 🏅 Рекорд: минимальная неделя за 12 недель (по сигаретам)
    const weeks = [];
    const today0 = new Date();
    for (let w = 0; w < 12; w++) {
      let s = 0, hasAny = false;
      for (let i = w * 7; i < w * 7 + 7; i++) {
        const d = new Date(today0.getFullYear(), today0.getMonth(), today0.getDate() - i);
        const t = totalsFor(getEntries(toISODate(d)));
        s += t.cigarette || 0;
        if (Object.values(t).some(v => v > 0)) hasAny = true;
      }
      if (hasAny) weeks.push(s);
    }
    if (weeks.length >= 2) {
      const minWeek = Math.min(...weeks);
      const isRecord = weeks[0] === minWeek;
      items.push({
        icon: '🏅',
        title: 'Рекорд',
        html: `<span class="insight-value">${minWeek}</span><span class="insight-sub">минимум сигарет за неделю из ${weeks.length} нед.${isRecord ? ' — текущая неделя бьёт рекорд!' : ''}</span>`
      });
    }

    // 💰 Траты за месяц: считаем только если задана цена пачки
    const packPrice = state.settings.packPrice;
    if (packPrice > 0) {
      const today = new Date();
      const prefix = monthPrefix(today);
      let equiv = 0;
      for (const [iso, list] of Object.entries(state.data.entries)) {
        if (!iso.startsWith(prefix) || !Array.isArray(list)) continue;
        equiv += cigaretteEquiv(list);
      }
      if (equiv > 0) {
        const money = equiv * (packPrice / CIGS_PER_PACK);
        items.push({
          icon: '💰',
          title: 'Траты за месяц',
          html: `<span class="insight-value">${formatMoney(money)}</span><span class="insight-sub">эквивалент ${Math.round(equiv)} сигарет по ${(packPrice / CIGS_PER_PACK).toFixed(2)} ₽ за шт.</span>`
        });
      }
    }

    // 🧠 Эквивалент за месяц по всем продуктам (мг никотина → сигареты)
    {
      const today = new Date();
      const prefix = monthPrefix(today);
      let mg = 0;
      for (const [iso, list] of Object.entries(state.data.entries)) {
        if (!iso.startsWith(prefix) || !Array.isArray(list)) continue;
        mg += nicotineMg(list);
      }
      if (mg > 0) {
        items.push({
          icon: '🧠',
          title: 'Эквивалент за месяц',
          html: `<span class="insight-value">${Math.round(mg / CIG_EQUIV_BASE)} сиг.</span><span class="insight-sub">${Math.round(mg)} мг никотина из всех продуктов</span>`
        });
      }
    }

    grid.innerHTML = items.length
      ? items.map(it => `<article class="insight-item"><span class="insight-icon">${it.icon}</span><div><p class="insight-title">${it.title}</p>${it.html}</div></article>`).join('')
      : '<p class="insight-empty">Появится, когда накопятся записи.</p>';
  }

  // ⏱ Heatmap: частота записей по часам за 30 дней (все продукты).
  function renderHeatmap() {
    const box = $('hourHeatmap');
    if (!box) return;
    const today = new Date();
    const counts = new Array(24).fill(0);
    for (let i = 0; i < 30; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      for (const e of getEntries(toISODate(d))) {
        const h = clamp(parseInt(String(e.time).slice(0, 2), 10) || 0, 0, 23);
        counts[h] += 1;
      }
    }
    const max = Math.max(...counts);
    box.innerHTML = counts.map((c, h) => {
      const pct = max ? c / max : 0;
      const title = `${String(h).padStart(2, '0')}:00 — записей: ${c}`;
      return `<div class="heat-col" title="${title}"><div class="heat-bar" style="height:${max ? Math.round(8 + pct * 92) : 4}%; opacity:${max ? (0.25 + pct * 0.75).toFixed(2) : 0.15}"></div><span class="heat-label">${h}</span></div>`;
    }).join('');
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
    // Цена пачки: пусто = null, monetary-блоки скрываются
    const priceInput = $('packPriceInput');
    if (priceInput) {
      if (state.settings.packPrice) priceInput.value = String(state.settings.packPrice);
      priceInput.addEventListener('change', () => {
        const v = parseFloat(priceInput.value);
        state.settings.packPrice = Number.isFinite(v) && v > 0 ? v : null;
        if (!state.settings.packPrice) priceInput.value = '';
        saveSettings();
        render();
        setMsg('settingsMessage', state.settings.packPrice ? 'Цена сохранена.' : 'Цена сброшена.', 'success');
      });
    }
    // Настройки интерфейса: анимации, свайпы, перетаскивание бара
    const uiToggles = [
      { id: 'animEnabled', key: 'animEnabled', apply: () => document.documentElement.classList.toggle('no-anim', !state.settings.animEnabled) },
      { id: 'swipesEnabled', key: 'swipesEnabled' },
      { id: 'barDragEnabled', key: 'barDragEnabled' }
    ];
    uiToggles.forEach(({ id, key, apply }) => {
      const el = $(id);
      if (!el) return;
      el.checked = state.settings[key] !== false;
      el.addEventListener('change', () => {
        state.settings[key] = el.checked;
        saveSettings();
        if (apply) apply();
        setMsg('uiSettingsMessage', el.checked ? 'Включено.' : 'Выключено.', 'success');
      });
    });
    // Вечерний чек-ин: выключатель и время
    const checkinEnabled = $('checkinEnabled');
    const checkinTime = $('checkinTime');
    if (checkinEnabled && checkinTime) {
      checkinEnabled.checked = !!state.settings.checkinEnabled;
      checkinTime.value = state.settings.checkinTime;
      checkinEnabled.addEventListener('change', async () => {
        state.settings.checkinEnabled = checkinEnabled.checked;
        if (state.settings.checkinEnabled) {
          // Разрешение спрашиваем в момент включения — так пользователь видит системный диалог
          const perm = await requestNotificationPermission();
          if (perm !== 'granted') {
            state.settings.checkinEnabled = false;
            checkinEnabled.checked = false;
            setMsg('settingsMessage', perm === 'denied'
              ? 'Уведомления запрещены в настройках браузера. Разрешите их для этого сайта и включите снова.'
              : 'Разрешение на уведомления не выдано.', 'error');
          } else {
            setMsg('settingsMessage', 'Чек-ин включён: ' + state.settings.checkinTime + '.', 'success');
          }
        } else {
          setMsg('settingsMessage', 'Чек-ин выключен.', 'success');
        }
        saveSettings();
        scheduleCheckinTimer();
      });
      checkinTime.addEventListener('change', () => {
        const v = checkinTime.value;
        if (/^\d{2}:\d{2}$/.test(v)) {
          state.settings.checkinTime = v;
          saveSettings();
          scheduleCheckinTimer();
          if (state.settings.checkinEnabled) setMsg('settingsMessage', 'Время чек-ина: ' + v + '.', 'success');
        }
      });
    }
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
      if (meta.svg) icon.innerHTML = meta.svg;
      else icon.textContent = meta.emoji;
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

  // ---- Вечерний чек-ин (локальные уведомления) ----
  function notificationSupported() { return 'Notification' in window; }

  async function requestNotificationPermission() {
    if (!notificationSupported()) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    try { return await Notification.requestPermission(); } catch { return 'denied'; }
  }

  function todayCheckinDone() { return state.settings.lastCheckin === toISODate(new Date()); }

  async function checkinTick() {
    if (!state.settings.checkinEnabled || todayCheckinDone()) return;
    const now = new Date();
    const [h, m] = state.settings.checkinTime.split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (now < target) return;
    // Пуш: время настало. Текст мягче, если записи за день уже есть.
    state.settings.lastCheckin = toISODate(now);
    saveSettings();
    const count = getEntries(toISODate(now)).length;
    const body = count
      ? `Сегодня уже отмечено записей: ${count}. Проверьте, что ничего не забыли.`
      : 'Записей за сегодня пока нет. Отметьте, что было.';
    try {
      const n = new Notification('Никотиновый календарь — чек-ин', { body, tag: 'nicotine-checkin' });
      n.addEventListener('click', () => { window.focus(); n.close(); });
    } catch { /* нет поддержки — просто отметили день */ }
    scheduleCheckinTimer(); // перепланировать на завтра
  }

  function scheduleCheckinTimer() {
    if (!state.settings.checkinEnabled) return;
    // Проверка раз в минуту, пока вкладка открыта; в установленном PWA
    // с включёнными пуше-событиями сработает и при закрытой вкладке (если SW активен).
    clearTimeout(state.checkinTimer);
    const now = new Date();
    const [h, m] = state.settings.checkinTime.split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (now >= target && !todayCheckinDone()) {
      checkinTick();
    } else {
      const next = (now >= target ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m) : target);
      state.checkinTimer = setTimeout(checkinTick, Math.min(next - now + 1000, 3600000));
    }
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
