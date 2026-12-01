(() => {
  'use strict';

  const STORAGE_KEY = 'nicotine-calendar-v1';
  const TYPE_META = {
    cigarette: { label: 'Сигарета', short: 'сиг.', emoji: '🚬', marker: '🚬' },
    spray: { label: 'Спрей Никоретте', short: 'спрей', emoji: '💨', marker: '💨' }
  };

  const $ = (id) => document.getElementById(id);
  const monthLabel = $('monthLabel');
  const selectedLabel = $('selectedLabel');
  const calendarGrid = $('calendarGrid');
  const dayTitle = $('dayTitle');
  const dayCigs = $('dayCigs');
  const daySpray = $('daySpray');
  const monthCigs = $('monthCigs');
  const monthSpray = $('monthSpray');
  const entriesList = $('entriesList');
  const entriesCount = $('entriesCount');
  const emptyState = $('emptyState');
  const entryTemplate = $('entryTemplate');
  const entryForm = $('entryForm');
  const timeInput = $('timeInput');
  const amountInput = $('amountInput');
  const noteInput = $('noteInput');
  const amountLabel = $('amountLabel');
  const syncBadge = $('syncBadge');
  const footerText = $('footerText');

  const config = window.APP_CONFIG || {};
  const supabaseConfigured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && window.supabase);
  const sb = supabaseConfigured ? window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY) : null;

  const state = {
    data: loadData(),
    viewDate: startOfMonth(new Date()),
    selectedDate: toISODate(new Date()),
    tab: 'calendar',
    user: null,
    syncing: false
  };

  init();

  async function init() {
    bindTabs();
    bindCalendar();
    bindEntries();
    bindAuth();
    bindDataTransfer();

    timeInput.value = currentTime();
    updateAmountLabel();
    render();

    if (supabaseConfigured) {
      sb.auth.onAuthStateChange(async (_event, session) => {
        state.user = session?.user || null;
        renderProfile();
        updateSyncBadge();
        if (state.user) await syncFromCloud({ migrateLocal: true });
        else render();
      });
      const { data } = await sb.auth.getSession();
      state.user = data.session?.user || null;
      renderProfile();
      updateSyncBadge();
      if (state.user) await syncFromCloud({ migrateLocal: true });
    } else {
      renderProfile();
      updateSyncBadge();
    }

    window.addEventListener('resize', debounce(() => { if (state.tab === 'charts') renderCharts(); }, 120));
  }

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

  function bindCalendar() {
    $('prevMonth').addEventListener('click', () => { state.viewDate = addMonths(state.viewDate, -1); render(); });
    $('nextMonth').addEventListener('click', () => { state.viewDate = addMonths(state.viewDate, 1); render(); });
    $('todayBtn').addEventListener('click', () => {
      const now = new Date();
      state.viewDate = startOfMonth(now);
      state.selectedDate = toISODate(now);
      timeInput.value = currentTime();
      render();
    });
  }

  function bindEntries() {
    entryForm.addEventListener('change', (e) => { if (e.target.name === 'type') updateAmountLabel(); });
    entryForm.addEventListener('submit', (e) => { e.preventDefault(); addEntry(); });
    entriesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-id]');
      if (!btn) return;
      deleteEntry(btn.dataset.deleteId);
    });
  }

  function bindAuth() {
    const authForm = $('authForm');
    const signUpBtn = $('signUpBtn');
    const signOutBtn = $('signOutBtn');
    const syncNowBtn = $('syncNowBtn');

    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await signIn();
    });
    signUpBtn.addEventListener('click', signUp);
    signOutBtn.addEventListener('click', async () => {
      if (!sb) return;
      await sb.auth.signOut();
      state.user = null;
      renderProfile();
      updateSyncBadge();
      setMsg('profileMessage', 'Вы вышли из аккаунта.', 'success');
    });
    syncNowBtn.addEventListener('click', async () => {
      await syncFromCloud({ migrateLocal: false, manual: true });
    });
  }

  function bindDataTransfer() {
    $('exportBtn').addEventListener('click', exportData);
    $('importInput').addEventListener('change', importData);
  }

  // ---- Data ----
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { entries: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object') return { entries: {} };
      return { entries: parsed.entries };
    } catch { return { entries: {} }; }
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

  async function addEntry() {
    const type = entryForm.elements.type.value;
    const time = timeInput.value;
    const amount = clamp(parseInt(amountInput.value, 10) || 1, 1, 99);
    const note = noteInput.value.trim();
    if (!type || !TYPE_META[type] || !time) return;

    const entry = { id: makeId(), type, time, amount, note, createdAt: Date.now() };
    const entries = getEntries(state.selectedDate).concat(entry).sort(compareEntries);
    setEntries(state.selectedDate, entries);

    noteInput.value = '';
    amountInput.value = '1';
    timeInput.value = currentTime();
    render();

    if (state.user && sb) {
      setSyncing(true);
      const { error } = await sb.from('entries').upsert(toRemoteRow(entry, state.selectedDate, state.user.id));
      setSyncing(false, error ? 'error' : 'ok');
      if (error) setMsg('profileMessage', 'Не удалось синхронизировать запись: ' + error.message, 'error');
    }
  }

  async function deleteEntry(id) {
    const entries = getEntries(state.selectedDate).filter((e) => e.id !== id);
    setEntries(state.selectedDate, entries);
    render();
    if (state.user && sb) {
      setSyncing(true);
      const { error } = await sb.from('entries').delete().eq('user_id', state.user.id).eq('id', id);
      setSyncing(false, error ? 'error' : 'ok');
      if (error) setMsg('profileMessage', 'Не удалось удалить запись в облаке: ' + error.message, 'error');
    }
  }

  // ---- Auth ----
  async function signIn() {
    if (!sb) return;
    const email = $('authEmail').value.trim();
    const password = $('authPassword').value;
    setMsg('authMessage', 'Входим...', '');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) setMsg('authMessage', error.message, 'error');
    else setMsg('authMessage', 'Готово. Синхронизируем...', 'success');
  }

  async function signUp() {
    if (!sb) return;
    const email = $('authEmail').value.trim();
    const password = $('authPassword').value;
    if (!email || password.length < 6) { setMsg('authMessage', 'Введите email и пароль (минимум 6 символов).', 'error'); return; }
    setMsg('authMessage', 'Создаем аккаунт...', '');
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) { setMsg('authMessage', error.message, 'error'); return; }
    if (data.session) setMsg('authMessage', 'Аккаунт создан. Синхронизируем...', 'success');
    else setMsg('authMessage', 'Аккаунт создан. Проверьте почту для подтверждения, затем войдите.', 'success');
  }

  // ---- Sync ----
  async function syncFromCloud({ migrateLocal, manual }) {
    if (!sb || !state.user) return;
    setSyncing(true);
    setMsg('profileMessage', manual ? 'Синхронизация...' : '', '');
    try {
      const remote = await fetchAllRemoteEntries();
      if (remote.error) throw remote.error;
      const remoteEntries = remote.data;
      const localCount = countAllEntries(state.data.entries);

      if (remoteEntries.length === 0 && localCount > 0 && migrateLocal) {
        const rows = flattenEntries(state.data.entries, state.user.id);
        const { error } = await sb.from('entries').upsert(rows);
        if (error) throw error;
        setMsg('profileMessage', `Локальные записи (${localCount}) загружены в аккаунт.`, 'success');
      } else {
        state.data.entries = groupRemoteEntries(remoteEntries);
        saveData();
        if (manual) setMsg('profileMessage', 'Синхронизация завершена.', 'success');
      }
      setSyncing(false, 'ok');
      render();
      renderProfile();
    } catch (err) {
      setSyncing(false, 'error');
      setMsg('profileMessage', 'Ошибка синхронизации: ' + (err.message || err), 'error');
    }
  }

  async function fetchAllRemoteEntries() {
    const all = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await sb.from('entries')
        .select('id,date,type,time,amount,note,created_at')
        .eq('user_id', state.user.id)
        .order('date', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) return { error };
      all.push(...(data || []));
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }
    return { data: all };
  }

  function toRemoteRow(entry, date, userId) {
    return {
      id: entry.id,
      user_id: userId,
      date,
      type: entry.type,
      time: entry.time,
      amount: entry.amount,
      note: entry.note || '',
      created_at: new Date(entry.createdAt || Date.now()).toISOString()
    };
  }

  function flattenEntries(entriesByDate, userId) {
    const rows = [];
    for (const [date, entries] of Object.entries(entriesByDate)) {
      if (!Array.isArray(entries)) continue;
      for (const e of entries) rows.push(toRemoteRow(e, date, userId));
    }
    return rows;
  }

  function groupRemoteEntries(rows) {
    const grouped = {};
    for (const r of rows) {
      if (!r.date || !TYPE_META[r.type]) continue;
      if (!grouped[r.date]) grouped[r.date] = [];
      grouped[r.date].push({
        id: String(r.id),
        type: r.type,
        time: r.time || '00:00',
        amount: clamp(parseInt(r.amount, 10) || 1, 1, 99),
        note: r.note || '',
        createdAt: r.created_at ? Date.parse(r.created_at) : Date.now()
      });
    }
    for (const k of Object.keys(grouped)) grouped[k].sort(compareEntries);
    return grouped;
  }

  // ---- Render ----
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
    const offset = (firstDay.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - offset);
    const todayISO = toISODate(new Date());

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
      if (totals.cigarette > 0) markers.appendChild(markerEl('cig', TYPE_META.cigarette.marker + totals.cigarette));
      if (totals.spray > 0) markers.appendChild(markerEl('spray', TYPE_META.spray.marker + totals.spray));

      cell.append(num, markers);
      cell.addEventListener('click', () => {
        state.selectedDate = iso;
        if (!inMonth) state.viewDate = startOfMonth(date);
        render();
      });
      calendarGrid.appendChild(cell);
    }
  }

  function markerEl(cls, text) {
    const m = document.createElement('span');
    m.className = 'marker ' + cls;
    m.textContent = text;
    return m;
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
      frag.querySelector('.entry-badge').textContent = meta.emoji;
      frag.querySelector('.entry-title').textContent = `${meta.label} · ${entry.amount} ${amountWord(entry.type, entry.amount)}`;
      frag.querySelector('.entry-time').textContent = entry.time;
      frag.querySelector('.entry-note').textContent = entry.note || '';
      const del = frag.querySelector('.delete-btn');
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

  // ---- Charts ----
  function renderCharts() {
    renderDailyChart();
    renderMonthlyChart();
    renderSummary();
  }

  function renderDailyChart() {
    const labels = [];
    const cigs = [];
    const sprays = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = toISODate(d);
      const t = totalsFor(getEntries(iso));
      labels.push(d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', ''));
      cigs.push(t.cigarette);
      sprays.push(t.spray);
    }
    drawBarChart($('dailyChart'), labels, [
      { label: 'Сигареты', data: cigs, color: '#ff7a59' },
      { label: 'Спрей', data: sprays, color: '#2aa876' }
    ]);
  }

  function renderMonthlyChart() {
    const labels = [];
    const cigs = [];
    const sprays = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const prefix = monthPrefix(d);
      let cig = 0, spray = 0;
      for (const [iso, entries] of Object.entries(state.data.entries)) {
        if (!iso.startsWith(prefix) || !Array.isArray(entries)) continue;
        const t = totalsFor(entries);
        cig += t.cigarette; spray += t.spray;
      }
      labels.push(d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', ''));
      cigs.push(cig);
      sprays.push(spray);
    }
    drawBarChart($('monthlyChart'), labels, [
      { label: 'Сигареты', data: cigs, color: '#ff7a59' },
      { label: 'Спрей', data: sprays, color: '#2aa876' }
    ]);
  }

  function drawBarChart(canvas, labels, series) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.parentElement.clientWidth || 300;
    const cssH = 240;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const pad = { top: 16, right: 10, bottom: 34, left: 32 };
    const innerW = cssW - pad.left - pad.right;
    const innerH = cssH - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...series.flatMap(s => s.data));
    const yTicks = 4;
    const yMax = niceMax(maxVal, yTicks);

    ctx.strokeStyle = '#e9eef4';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#8595a8';
    ctx.font = '11px Manrope, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yTicks; i++) {
      const val = (yMax / yTicks) * i;
      const y = pad.top + innerH - (val / yMax) * innerH;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + innerW, y); ctx.stroke();
      ctx.fillText(String(Math.round(val)), pad.left - 6, y);
    }

    const groupW = innerW / labels.length;
    const barW = Math.min(18, (groupW - 10) / series.length);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    labels.forEach((label, i) => {
      const gx = pad.left + i * groupW + groupW / 2;
      ctx.fillStyle = '#68778a';
      ctx.font = '10px Manrope, sans-serif';
      ctx.fillText(label, gx, pad.top + innerH + 8);
      series.forEach((s, si) => {
        const val = s.data[i] || 0;
        const h = (val / yMax) * innerH;
        const x = gx - (series.length * barW) / 2 + si * barW;
        const y = pad.top + innerH - h;
        ctx.fillStyle = s.color;
        roundRect(ctx, x + 1, y, barW - 2, Math.max(0, h), 3);
        ctx.fill();
      });
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  function niceMax(maxVal, ticks) {
    const raw = maxVal / ticks;
    const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const norm = raw / pow;
    let nice;
    if (norm <= 1) nice = 1;
    else if (norm <= 2) nice = 2;
    else if (norm <= 5) nice = 5;
    else nice = 10;
    return nice * pow * ticks;
  }

  function renderSummary() {
    const all = Object.entries(state.data.entries);
    let totalCig = 0, totalSpray = 0, days = 0;
    for (const [, entries] of all) {
      if (!Array.isArray(entries) || !entries.length) continue;
      days++;
      const t = totalsFor(entries);
      totalCig += t.cigarette;
      totalSpray += t.spray;
    }
    // last 7 days
    let last7Cig = 0, last7Spray = 0;
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const t = totalsFor(getEntries(toISODate(d)));
      last7Cig += t.cigarette; last7Spray += t.spray;
    }
    const grid = $('summaryGrid');
    const items = [
      { label: 'Сигарет за 7 дней', value: last7Cig, cls: 'cig' },
      { label: 'Спрея за 7 дней', value: last7Spray, cls: 'spray' },
      { label: 'Сигарет всего', value: totalCig, cls: 'cig' },
      { label: 'Доз спрея всего', value: totalSpray, cls: 'spray' },
    ];
    grid.innerHTML = items.map(it => `
      <div class="summary-item">
        <span class="label">${it.label}</span>
        <span class="value ${it.cls}">${it.value}</span>
      </div>
    `).join('');
  }

  // ---- Profile ----
  function renderProfile() {
    const missing = $('authMissing');
    const signedOut = $('authSignedOut');
    const signedIn = $('authSignedIn');
    missing.hidden = supabaseConfigured;
    signedOut.hidden = !supabaseConfigured || !!state.user;
    signedIn.hidden = !supabaseConfigured || !state.user;

    if (state.user) {
      $('profileEmail').textContent = state.user.email || 'Пользователь';
      $('profileAvatar').textContent = (state.user.email || 'U').charAt(0).toUpperCase();
      const all = countAll(state.data.entries);
      $('profileStats').innerHTML = `
        <div class="profile-stat"><span class="num">${all.entries}</span><span class="lbl">записей</span></div>
        <div class="profile-stat"><span class="num">${all.cigarette}</span><span class="lbl">сигарет</span></div>
        <div class="profile-stat"><span class="num">${all.spray}</span><span class="lbl">доз спрея</span></div>
      `;
    }
    updateSyncBadge();
  }

  function updateSyncBadge() {
    if (!supabaseConfigured) {
      syncBadge.textContent = 'Локально';
      syncBadge.className = 'sync-badge';
      footerText.textContent = 'Данные сохраняются на этом устройстве. Настройте Supabase для синхронизации.';
      return;
    }
    if (!state.user) {
      syncBadge.textContent = 'Не вошли';
      syncBadge.className = 'sync-badge';
      footerText.textContent = 'Войдите в аккаунт, чтобы синхронизировать данные между устройствами.';
      return;
    }
    if (state.syncing) {
      syncBadge.textContent = 'Синхр...';
      syncBadge.className = 'sync-badge syncing';
      footerText.textContent = 'Синхронизация с облаком...';
      return;
    }
    syncBadge.textContent = 'Синхр.';
    syncBadge.className = 'sync-badge online';
    footerText.textContent = 'Данные синхронизируются с вашим аккаунтом.';
  }

  function setSyncing(v, status) {
    state.syncing = v;
    if (!v && status === 'error') {
      syncBadge.textContent = 'Ошибка';
      syncBadge.className = 'sync-badge error';
      footerText.textContent = 'Ошибка синхронизации. Проверьте интернет или настройки.';
      return;
    }
    updateSyncBadge();
  }

  // ---- Export/Import ----
  function exportData() {
    const payload = { version: 1, exportedAt: new Date().toISOString(), entries: state.data.entries };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nicotine-calendar-${toISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('dataMessage', 'Экспорт выполнен.', 'success');
  }

  async function importData(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const entries = parsed.entries || parsed;
      if (!entries || typeof entries !== 'object') throw new Error('Неверный формат файла');
      // merge: imported overrides per day
      for (const [date, list] of Object.entries(entries)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(list)) continue;
        const clean = list.filter(it => it && TYPE_META[it.type]).map(it => ({
          id: String(it.id || makeId()),
          type: it.type,
          time: typeof it.time === 'string' ? it.time : '00:00',
          amount: clamp(parseInt(it.amount, 10) || 1, 1, 99),
          note: typeof it.note === 'string' ? it.note : '',
          createdAt: Number(it.createdAt) || Date.now()
        })).sort(compareEntries);
        if (clean.length) state.data.entries[date] = clean;
      }
      saveData();
      render();
      renderProfile();

      if (state.user && sb) {
        setSyncing(true);
        const rows = flattenEntries(state.data.entries, state.user.id);
        // upsert in chunks
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await sb.from('entries').upsert(rows.slice(i, i + 500));
          if (error) throw error;
        }
        setSyncing(false, 'ok');
      }
      setMsg('dataMessage', 'Импорт выполнен.', 'success');
    } catch (err) {
      setMsg('dataMessage', 'Ошибка импорта: ' + (err.message || err), 'error');
    }
  }

  // ---- Helpers ----
  function totalsFor(entries) {
    const totals = { cigarette: 0, spray: 0 };
    for (const entry of entries) {
      if (!entry || !Object.prototype.hasOwnProperty.call(totals, entry.type)) continue;
      totals[entry.type] += clamp(parseInt(entry.amount, 10) || 0, 0, 99);
    }
    return totals;
  }

  function countAllEntries(entriesByDate) {
    let n = 0;
    for (const entries of Object.values(entriesByDate)) if (Array.isArray(entries)) n += entries.length;
    return n;
  }

  function countAll(entriesByDate) {
    let entries = 0, cigarette = 0, spray = 0;
    for (const list of Object.values(entriesByDate)) {
      if (!Array.isArray(list)) continue;
      entries += list.length;
      const t = totalsFor(list);
      cigarette += t.cigarette; spray += t.spray;
    }
    return { entries, cigarette, spray };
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
    return fromISODate(iso).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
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
  function fromISODate(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
  function startOfMonth(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
  function addMonths(date, delta) { return new Date(date.getFullYear(), date.getMonth() + delta, 1); }
  function monthPrefix(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-`; }
  function currentTime() { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function makeId() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
  function debounce(fn, ms) { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; }
  function setMsg(id, text, cls) { const el = $(id); if (!el) return; el.textContent = text; el.className = 'auth-message' + (cls ? ' ' + cls : ''); }
  function updateAmountLabel() { amountLabel.textContent = entryForm.elements.type.value === 'spray' ? 'Дозы' : 'Количество'; }
})();