(() => {
  'use strict';

  const STORAGE_KEY = 'nicotine-calendar-v1';
  const TYPE_META = {
    cigarette: { label: 'Сигарета', short: 'сиг.', emoji: '🚬', marker: '🚬' },
    spray: { label: 'Спрей Никоретте', short: 'спрей', emoji: '💨', marker: '💨' }
  };

  const monthLabel = document.getElementById('monthLabel');
  const selectedLabel = document.getElementById('selectedLabel');
  const calendarGrid = document.getElementById('calendarGrid');
  const dayTitle = document.getElementById('dayTitle');
  const dayCigs = document.getElementById('dayCigs');
  const daySpray = document.getElementById('daySpray');
  const monthCigs = document.getElementById('monthCigs');
  const monthSpray = document.getElementById('monthSpray');
  const entriesList = document.getElementById('entriesList');
  const entriesCount = document.getElementById('entriesCount');
  const emptyState = document.getElementById('emptyState');
  const entryTemplate = document.getElementById('entryTemplate');
  const entryForm = document.getElementById('entryForm');
  const timeInput = document.getElementById('timeInput');
  const amountInput = document.getElementById('amountInput');
  const noteInput = document.getElementById('noteInput');
  const amountLabel = document.getElementById('amountLabel');

  const state = {
    data: loadData(),
    viewDate: startOfMonth(new Date()),
    selectedDate: toISODate(new Date())
  };

  init();

  function init() {
    document.getElementById('prevMonth').addEventListener('click', () => {
      state.viewDate = addMonths(state.viewDate, -1);
      render();
    });
    document.getElementById('nextMonth').addEventListener('click', () => {
      state.viewDate = addMonths(state.viewDate, 1);
      render();
    });
    document.getElementById('todayBtn').addEventListener('click', () => {
      const now = new Date();
      state.viewDate = startOfMonth(now);
      state.selectedDate = toISODate(now);
      timeInput.value = currentTime();
      render();
    });

    entryForm.addEventListener('change', (e) => {
      if (e.target.name === 'type') updateAmountLabel();
    });

    entryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      addEntry();
    });

    entriesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-id]');
      if (!btn) return;
      deleteEntry(btn.dataset.deleteId);
    });

    timeInput.value = currentTime();
    updateAmountLabel();
    render();
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { entries: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object') {
        return { entries: {} };
      }
      return { entries: parsed.entries };
    } catch {
      return { entries: {} };
    }
  }

  function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  }

  function getEntries(dateISO) {
    const list = state.data.entries[dateISO];
    return Array.isArray(list) ? list : [];
  }

  function setEntries(dateISO, entries) {
    if (entries.length) state.data.entries[dateISO] = entries;
    else delete state.data.entries[dateISO];
    saveData();
  }

  function addEntry() {
    const type = entryForm.elements.type.value;
    const time = timeInput.value;
    const amount = clamp(parseInt(amountInput.value, 10) || 1, 1, 99);
    const note = noteInput.value.trim();

    if (!type || !TYPE_META[type] || !time) return;

    const entry = {
      id: makeId(),
      type,
      time,
      amount,
      note,
      createdAt: Date.now()
    };

    const entries = getEntries(state.selectedDate).concat(entry);
    entries.sort(compareEntries);
    setEntries(state.selectedDate, entries);

    noteInput.value = '';
    amountInput.value = '1';
    timeInput.value = currentTime();
    render();
  }

  function deleteEntry(id) {
    const entries = getEntries(state.selectedDate).filter((e) => e.id !== id);
    setEntries(state.selectedDate, entries);
    render();
  }

  function render() {
    renderCalendar();
    renderDay();
    renderStats();
  }

  function renderCalendar() {
    const year = state.viewDate.getFullYear();
    const month = state.viewDate.getMonth();
    const monthName = state.viewDate.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    monthLabel.textContent = monthName;
    selectedLabel.textContent = formatHumanDate(state.selectedDate);

    calendarGrid.innerHTML = '';
    const firstDay = new Date(year, month, 1);
    const offset = (firstDay.getDay() + 6) % 7; // Monday start
    const gridStart = new Date(year, month, 1 - offset);
    const todayISO = toISODate(new Date());

    for (let i = 0; i < 42; i++) {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toISODate(date);
      const inMonth = date.getMonth() === month;
      const entries = getEntries(iso);
      const totals = totalsFor(entries);

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'day-cell';
      cell.dataset.date = iso;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', ariaLabelForDate(date, totals));
      if (!inMonth) cell.classList.add('outside');
      if (iso === todayISO) cell.classList.add('today');
      if (iso === state.selectedDate) {
        cell.classList.add('selected');
        cell.setAttribute('aria-selected', 'true');
      }

      const num = document.createElement('span');
      num.className = 'day-num';
      num.textContent = String(date.getDate());

      const markers = document.createElement('span');
      markers.className = 'markers';
      if (totals.cigarette > 0) {
        const m = document.createElement('span');
        m.className = 'marker cig';
        m.textContent = `${TYPE_META.cigarette.marker}${totals.cigarette}`;
        markers.appendChild(m);
      }
      if (totals.spray > 0) {
        const m = document.createElement('span');
        m.className = 'marker spray';
        m.textContent = `${TYPE_META.spray.marker}${totals.spray}`;
        markers.appendChild(m);
      }

      cell.append(num, markers);
      cell.addEventListener('click', () => {
        state.selectedDate = iso;
        if (!inMonth) state.viewDate = startOfMonth(date);
        render();
      });
      calendarGrid.appendChild(cell);
    }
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
      const badge = frag.querySelector('.entry-badge');
      const title = frag.querySelector('.entry-title');
      const time = frag.querySelector('.entry-time');
      const note = frag.querySelector('.entry-note');
      const del = frag.querySelector('.delete-btn');
      const meta = TYPE_META[entry.type] || TYPE_META.cigarette;

      item.classList.add(entry.type);
      badge.textContent = meta.emoji;
      title.textContent = `${meta.label} · ${entry.amount} ${amountWord(entry.type, entry.amount)}`;
      time.textContent = entry.time;
      note.textContent = entry.note || '';
      del.dataset.deleteId = entry.id;
      del.setAttribute('aria-label', `Удалить запись: ${meta.label} ${entry.time}`);
      entriesList.appendChild(frag);
    }
  }

  function renderStats() {
    const dayTotals = totalsFor(getEntries(state.selectedDate));
    dayCigs.textContent = String(dayTotals.cigarette);
    daySpray.textContent = String(dayTotals.spray);

    const monthTotals = { cigarette: 0, spray: 0 };
    const prefix = monthPrefix(state.viewDate);
    for (const [iso, entries] of Object.entries(state.data.entries)) {
      if (!iso.startsWith(prefix) || !Array.isArray(entries)) continue;
      const t = totalsFor(entries);
      monthTotals.cigarette += t.cigarette;
      monthTotals.spray += t.spray;
    }
    monthCigs.textContent = String(monthTotals.cigarette);
    monthSpray.textContent = String(monthTotals.spray);
  }

  function updateAmountLabel() {
    const type = entryForm.elements.type.value;
    amountLabel.textContent = type === 'spray' ? 'Дозы' : 'Количество';
  }

  function totalsFor(entries) {
    const totals = { cigarette: 0, spray: 0 };
    for (const entry of entries) {
      if (!entry || !totals.hasOwnProperty(entry.type)) continue;
      const amount = clamp(parseInt(entry.amount, 10) || 0, 0, 99);
      totals[entry.type] += amount;
    }
    return totals;
  }

  function compareEntries(a, b) {
    if (a.time !== b.time) return a.time < b.time ? -1 : 1;
    return (a.createdAt || 0) - (b.createdAt || 0);
  }

  function amountWord(type, amount) {
    if (type === 'spray') return plural(amount, ['доза', 'дозы', 'доз']);
    return plural(amount, ['шт.', 'шт.', 'шт.']);
  }

  function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }

  function formatHumanDate(iso) {
    const date = fromISODate(iso);
    return date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function ariaLabelForDate(date, totals) {
    const base = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const parts = [];
    if (totals.cigarette) parts.push(`${totals.cigarette} ${plural(totals.cigarette, ['сигарета', 'сигареты', 'сигарет'])}`);
    if (totals.spray) parts.push(`${totals.spray} ${plural(totals.spray, ['доза спрея', 'дозы спрея', 'доз спрея'])}`);
    return parts.length ? `${base}: ${parts.join(', ')}` : base;
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function fromISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function addMonths(date, delta) {
    return new Date(date.getFullYear(), date.getMonth() + delta, 1);
  }

  function monthPrefix(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-`;
  }

  function currentTime() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
})();