'use strict';

(() => {
  const el = id => document.getElementById(id);
  const STORAGE_LANG = 'dot-year.language';
  const STORAGE_DATA = 'dot-year.data';
  const STORAGE_PREFS = 'dot-year.prefs';
  const SCHEMA_VERSION = 1;
  const MAX_TRACKS = 3;
  const MAX_NOTE_LEN = 120;
  const VALID_PALETTES = new Set(['sumi', 'earth', 'moss']);

  const PALETTES = {
    sumi: { bg: '#f4f1ea', card: '#fbf9f4', ink: '#2c2924', muted: '#665f54', rule: '#dfd9cc', dots: ['#ece7dc', '#d0cabd', '#aba496', '#7c7568', '#504b43', '#292622'] },
    earth: { bg: '#f4f1ea', card: '#fbf9f4', ink: '#2c2924', muted: '#6a5b4a', rule: '#e1d7c8', dots: ['#eee8dc', '#dfd0b8', '#c6aa87', '#a67d54', '#7f5737', '#4f3522'] },
    moss: { bg: '#f3f2eb', card: '#fafaf5', ink: '#283026', muted: '#5a6656', rule: '#dbe0d4', dots: ['#eaede5', '#cbd5c2', '#a2b497', '#718a66', '#4c6244', '#2d3e2a'] }
  };

  // Safe storage helpers: only direct getItem/setItem/removeItem calls for archive isolation.
  function readStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }
  function removeStorage(key) {
    try { localStorage.removeItem(key); return true; } catch { return false; }
  }

  // Global error escape hatch
  function showErrorBar() {
    const bar = el('errorBar');
    if (bar) bar.hidden = false;
  }
  window.addEventListener('error', showErrorBar);
  window.addEventListener('unhandledrejection', showErrorBar);
  const reloadBtn = el('errorReload');
  if (reloadBtn) reloadBtn.addEventListener('click', () => {
    const bar = el('errorBar');
    if (bar) bar.hidden = true;
    history.go(0);
  });

  // Formatting & date helpers (local calendar time)
  const pad2 = n => String(n).padStart(2, '0');
  const formatDate = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
  const isLeapYear = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
  const daysInYear = y => (isLeapYear(y) ? 366 : 365);

  function todayLocal() {
    const now = new Date();
    return formatDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function validDateKey(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const [y, m, d] = str.split('-').map(Number);
    return y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
  }

  function addDays(dateStr, delta) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return formatDate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  function fmt(template, vars) {
    return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  }

  // Localization
  const language = el('language');
  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  if (!choice) choice = matchLanguage(readStorage(STORAGE_LANG));
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

  const currentLang = () => choice || detectLanguage(navigator.languages, navigator.language);
  const tr = key => messages[currentLang()][key] ?? messages.en[key] ?? key;

  // State creation & validation
  function cloneData(src) {
    const raw = JSON.stringify(src);
    try { return JSON.parse(raw); } catch { return defaultData(); }
  }

  function defaultData() {
    return {
      schemaVersion: SCHEMA_VERSION,
      activeTrackId: 't1',
      tracks: [{ id: 't1', name: '', isDefault: true }],
      entries: { t1: {} }
    };
  }

  function sanitizeData(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const tracksIn = Array.isArray(raw.tracks) ? raw.tracks : [];
    const seen = new Set();
    const tracks = [];
    for (const item of tracksIn) {
      if (tracks.length >= MAX_TRACKS) break;
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,24}$/.test(item.id) ? item.id : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 24) : '';
      tracks.push({ id, name, isDefault: Boolean(item.isDefault) });
    }
    if (!tracks.length) return null;

    const entries = {};
    const rawEntries = raw.entries && typeof raw.entries === 'object' && !Array.isArray(raw.entries) ? raw.entries : {};
    for (const track of tracks) {
      const srcMap = rawEntries[track.id];
      const cleanMap = {};
      if (srcMap && typeof srcMap === 'object' && !Array.isArray(srcMap)) {
        for (const [dateKey, val] of Object.entries(srcMap)) {
          if (!validDateKey(dateKey) || !val || typeof val !== 'object') continue;
          const levelNum = Number(val.level);
          const level = Number.isInteger(levelNum) && levelNum >= 1 && levelNum <= 5 ? levelNum : 0;
          const note = typeof val.note === 'string' ? val.note.slice(0, MAX_NOTE_LEN) : '';
          if (level > 0 || note.trim().length > 0) {
            cleanMap[dateKey] = { level, note };
          }
        }
      }
      entries[track.id] = cleanMap;
    }

    const activeTrackId = tracks.some(t => t.id === raw.activeTrackId) ? raw.activeTrackId : tracks[0].id;
    return { schemaVersion: SCHEMA_VERSION, activeTrackId, tracks, entries };
  }

  let baseline;
  function loadData() {
    const raw = readStorage(STORAGE_DATA);
    baseline = raw;
    if (!raw) return defaultData();
    try {
      return sanitizeData(JSON.parse(raw)) || defaultData();
    } catch {
      return defaultData();
    }
  }

  function loadPrefs() {
    const fallback = { schemaVersion: 1, palette: 'sumi', posterLayout: 'portrait', posterShowStats: true };
    const raw = readStorage(STORAGE_PREFS);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        schemaVersion: 1,
        palette: VALID_PALETTES.has(parsed.palette) ? parsed.palette : 'sumi',
        posterLayout: parsed.posterLayout === 'landscape' ? 'landscape' : 'portrait',
        posterShowStats: parsed.posterShowStats !== false
      };
    } catch {
      return fallback;
    }
  }

  // Keep a short-lived revision marker while other tabs receive the storage
  // event. An out-of-date tab must never overwrite a more recent revision.
  function serialized(key, action) {
    if (!navigator.locks?.request) return Promise.resolve().then(action);
    const marker = key + ':saved:';
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    return navigator.locks.request(key, async () => {
      const { held } = await navigator.locks.query();
      const latest = Math.max(0, ...held.filter(l => l.name.startsWith(marker))
        .map(l => Number(l.name.slice(marker.length))));
      if (latest) {
        for (let i = 0; i < 10; i++) {
          let current;
          try { current = JSON.parse(readStorage(key)); }
          catch { return null; }
          if (current?.revision >= latest) break;
          if (i === 9) return null;
          await delay(10);
        }
      }
      const result = action();
      if (result) {
        await new Promise(resolve => {
          navigator.locks.request(marker + result.revision, {mode:'shared'}, () => {
            resolve();
            return delay(1000);
          }).catch(resolve);
        });
      }
      return result;
    });
  }

  // Compare the edited day to what the user saw before this input.
  // Whole-log commands can only replace the exact version they started on.
  let pending = 0;
  let blocked = false;
  function saveData(trackId, dateKey, previous) {
    const draft = cloneData(data);
    const expected = baseline;
    pending++;
    serialized(STORAGE_DATA, () => {
      const raw = readStorage(STORAGE_DATA);
      if (blocked || (!raw && expected)) return null;
      const parsed = JSON.parse(raw);
      let next = draft;
      if (dateKey) {
        next = raw ? sanitizeData(parsed) : defaultData();
        const map = next?.entries[trackId];
        if (!map || JSON.stringify(map[dateKey]) !== JSON.stringify(previous)) return null;
        const entry = draft.entries[trackId][dateKey];
        if (entry) map[dateKey] = entry;
        else delete map[dateKey];
        next.activeTrackId = trackId;
      } else if (raw !== expected || raw !== baseline) {
        return null;
      }
      const revision = (Number.isSafeInteger(parsed?.revision) ? parsed.revision : 0) + 1;
      const text = JSON.stringify({ ...next, revision });
      if (!writeStorage(STORAGE_DATA, text)) return null;
      baseline = text;
      return { revision, next };
    }).catch(() => null).then(result => {
      pending--;
      if (!result) {
        blocked = true;
        showToast(tr('writeConflict'));
      } else if (!pending && !blocked && dateKey) {
        data = result.next;
        renderAll();
      }
    });
  }

  function savePrefs() {
    writeStorage(STORAGE_PREFS, JSON.stringify(prefs));
  }

  function countStatsForData(target) {
    let entries = 0;
    let notes = 0;
    for (const track of target.tracks) {
      const map = target.entries[track.id] || {};
      for (const item of Object.values(map)) {
        if (item.level > 0) entries++;
        if (item.note && item.note.trim().length > 0) notes++;
      }
    }
    return { tracks: target.tracks.length, entries, notes };
  }

  // Runtime state
  let data = loadData();
  let prefs = loadPrefs();
  const today = todayLocal();
  let viewYear = Number(today.slice(0, 4));
  let selectedDate = today;
  let pendingImport = null;
  let clearAllArmed = false;
  let clearAllTimer = null;
  let noteDirty = false;
  let undoSnapshot = null;
  let toastTimer = null;

  // Exposed for site.js update guard
  window.dotYearHasUnsavedWork = () => noteDirty || pending > 0 || blocked;

  function activeTrack() {
    return data.tracks.find(t => t.id === data.activeTrackId) || data.tracks[0];
  }

  function trackDisplayName(track, idx) {
    if (track.name && track.name.trim()) return track.name.trim();
    return idx === 0 && track.isDefault ? tr('defaultTrack') : fmt(tr('newTrackName'), { n: idx + 1 });
  }

  function getEntry(trackId, dateKey) {
    const map = data.entries[trackId];
    return (map && map[dateKey]) || { level: 0, note: '' };
  }

  function setEntry(trackId, dateKey, level, note) {
    if (!data.entries[trackId]) data.entries[trackId] = {};
    const previous = data.entries[trackId][dateKey];
    const cleanLevel = Number.isInteger(level) && level >= 1 && level <= 5 ? level : 0;
    const cleanNote = String(note || '').slice(0, MAX_NOTE_LEN);
    if (cleanLevel === 0 && !cleanNote.trim()) {
      delete data.entries[trackId][dateKey];
    } else {
      data.entries[trackId][dateKey] = { level: cleanLevel, note: cleanNote };
    }
    saveData(trackId, dateKey, previous);
  }

  // Toast with optional Undo (R098 Top Layer via popover="manual")
  function hideToast() {
    const toast = el('toast');
    if (typeof toast.hidePopover === 'function') {
      try { toast.hidePopover(); } catch {}
    }
    toast.hidden = true;
    undoSnapshot = null;
    el('toastUndo').hidden = true;
  }

  function showToast(text, onUndo) {
    const toast = el('toast');
    const txt = el('toastText');
    const undoBtn = el('toastUndo');
    clearTimeout(toastTimer);
    txt.textContent = text;
    if (onUndo) {
      undoSnapshot = onUndo;
      undoBtn.hidden = false;
    } else {
      undoSnapshot = null;
      undoBtn.hidden = true;
    }
    toast.hidden = false;
    if (typeof toast.showPopover === 'function') {
      try { toast.showPopover(); } catch {}
    }
    toastTimer = setTimeout(hideToast, onUndo ? 4800 : 1800);
  }

  el('toastUndo').addEventListener('click', () => {
    if (typeof undoSnapshot === 'function') {
      const fn = undoSnapshot;
      clearTimeout(toastTimer);
      hideToast();
      fn();
    }
  });

  // Stats computation for active track & viewYear
  function computeYearStats(trackId, year) {
    const map = data.entries[trackId] || {};
    const total = daysInYear(year);
    let logged = 0;
    let notes = 0;
    let longest = 0;
    let run = 0;
    const prefix = `${year}-`;
    for (let m = 1; m <= 12; m++) {
      const dim = daysInMonth(year, m);
      for (let d = 1; d <= dim; d++) {
        const key = `${prefix}${pad2(m)}-${pad2(d)}`;
        const e = map[key];
        if (e && e.level > 0) {
          logged++;
          run++;
          if (run > longest) longest = run;
        } else {
          run = 0;
        }
        if (e && e.note && e.note.trim()) notes++;
      }
    }
    // Current streak ending at today (or yesterday if today is not yet logged)
    let streak = 0;
    let cursor = today;
    if (!(map[cursor]?.level > 0)) {
      const yest = addDays(today, -1);
      if (map[yest]?.level > 0) cursor = yest;
    }
    while (map[cursor]?.level > 0) {
      streak++;
      cursor = addDays(cursor, -1);
      if (streak > 3660) break;
    }
    return { logged, total, notes, longest, streak };
  }

  function applyPalette(p) {
    const safe = VALID_PALETTES.has(p) ? p : 'sumi';
    prefs.palette = safe;
    document.documentElement.dataset.palette = safe;
    el('paletteSelect').value = safe;
    el('posterPalette').value = safe;
    savePrefs();
  }

  // Rendering
  function renderTracks() {
    const tabs = el('trackTabs');
    const strip = tabs.closest('.track-strip');
    const multiple = data.tracks.length > 1;
    tabs.hidden = !multiple;
    if (strip) strip.classList.toggle('has-multiple', multiple);
    tabs.replaceChildren();
    if (!multiple) return;
    data.tracks.forEach((track, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'track-tab';
      btn.setAttribute('aria-selected', String(track.id === data.activeTrackId));
      btn.textContent = trackDisplayName(track, idx);
      btn.addEventListener('click', () => {
        if (data.activeTrackId === track.id) return;
        data.activeTrackId = track.id;
        saveData();
        renderAll();
      });
      tabs.append(btn);
    });
  }

  function renderDotWall() {
    const wall = el('dotWall');
    const frag = document.createDocumentFragment();
    const track = activeTrack();
    const map = data.entries[track.id] || {};
    const ruler = document.createElement('div');
    ruler.className = 'day-ruler';
    ruler.setAttribute('aria-hidden', 'true');
    const corner = document.createElement('span');
    ruler.append(corner);
    const ticks = new Set([1, 5, 10, 15, 20, 25, 31]);
    for (let d = 1; d <= 31; d++) {
      const sp = document.createElement('span');
      sp.textContent = ticks.has(d) ? String(d) : '';
      ruler.append(sp);
    }
    frag.append(ruler);

    const localeCode = currentLang();
    for (let m = 1; m <= 12; m++) {
      const block = document.createElement('div');
      block.className = 'month-block';
      const label = document.createElement('span');
      label.className = 'month-label';
      try {
        label.textContent = new Intl.DateTimeFormat(localeCode, { month: 'short' }).format(new Date(viewYear, m - 1, 1));
      } catch {
        label.textContent = String(m);
      }
      const grid = document.createElement('div');
      grid.className = 'month-dots';
      const dim = daysInMonth(viewYear, m);
      for (let d = 1; d <= dim; d++) {
        const key = formatDate(viewYear, m, d);
        const entry = map[key];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dot-cell';
        btn.dataset.date = key;
        btn.dataset.smokeSkip = '';
        if (entry?.level > 0) btn.dataset.level = String(entry.level);
        if (entry?.note?.trim()) btn.classList.add('has-note');
        if (key > today) btn.classList.add('is-future');
        if (key === today) btn.classList.add('is-today');
        if (key === selectedDate) btn.classList.add('is-selected');
        btn.setAttribute('aria-label', entry?.level > 0 ? `${key} · ${fmt(tr('levelLabel'), { n: entry.level })}` : key);
        btn.addEventListener('click', () => {
          selectDate(key);
        });
        grid.append(btn);
      }
      // Subtle alignment spacer slots for months shorter than 31 days (desktop only via CSS)
      for (let d = dim + 1; d <= 31; d++) {
        const pad = document.createElement('span');
        pad.className = 'dot-cell empty-pad';
        pad.setAttribute('aria-hidden', 'true');
        grid.append(pad);
      }
      block.append(label, grid);
      frag.append(block);
    }

    wall.replaceChildren(frag);
  }

  function updateDotCell(dateKey) {
    const btn = el('dotWall').querySelector(`[data-date="${dateKey}"]`);
    if (!btn) return;
    const entry = getEntry(activeTrack().id, dateKey);
    if (entry.level > 0) btn.dataset.level = String(entry.level);
    else delete btn.dataset.level;
    btn.classList.toggle('has-note', Boolean(entry.note && entry.note.trim()));
    btn.setAttribute('aria-label', entry.level > 0 ? `${dateKey} · ${fmt(tr('levelLabel'), { n: entry.level })}` : dateKey);
  }

  function renderStats() {
    const stats = computeYearStats(activeTrack().id, viewYear);
    const todayYear = Number(today.slice(0, 4));
    el('yearLabel').textContent = String(viewYear);
    el('statsSummary').textContent = fmt(tr('loggedFmt'), { logged: stats.logged, total: stats.total });
    const parts = viewYear === todayYear
      ? [fmt(tr('streakFmt'), { n: stats.streak }), fmt(tr('longestFmt'), { n: stats.longest })]
      : [fmt(tr('longestFmt'), { n: stats.longest })];
    el('streakLabel').textContent = parts.join(' · ');
    const notesBtn = el('openNotes');
    const notesText = fmt(tr('notesCountFmt'), { n: stats.notes });
    notesBtn.textContent = stats.notes > 0 ? `${notesText} ↗` : notesText;
    notesBtn.setAttribute('aria-label', fmt(tr('notesTitle'), { year: viewYear }));
  }

  function autoResizeNote() {
    const input = el('noteInput');
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 84)}px`;
  }

  function renderDock() {
    const entry = getEntry(activeTrack().id, selectedDate);
    el('selectedDate').textContent = selectedDate;
    el('prevDay').disabled = selectedDate <= '1970-01-01';
    el('nextDay').disabled = selectedDate >= '2100-12-31';
    const tag = el('selectedTag');
    if (selectedDate === today) {
      tag.textContent = tr('today');
      tag.hidden = false;
    } else if (selectedDate > today) {
      tag.textContent = tr('futureHint');
      tag.hidden = false;
    } else {
      tag.hidden = true;
    }
    el('jumpToday').hidden = selectedDate === today;
    el('clearDay').disabled = !(entry.level > 0 || (entry.note && entry.note.trim()));
    el('hasNoteDot').hidden = !(entry.note && entry.note.trim());

    ['level1', 'level2', 'level3', 'level4', 'level5'].forEach((id, idx) => {
      const lv = idx + 1;
      const btn = el(id);
      btn.setAttribute('aria-pressed', String(entry.level === lv));
      btn.setAttribute('aria-label', fmt(tr('levelLabel'), { n: lv }));
    });

    const input = el('noteInput');
    if (document.activeElement !== input) {
      input.value = entry.note || '';
      noteDirty = false;
    }
    el('noteCount').textContent = `${input.value.length}/${MAX_NOTE_LEN}`;
    autoResizeNote();
  }

  function renderAll() {
    renderTracks();
    renderDotWall();
    renderStats();
    renderDock();
  }

  function selectDate(dateKey) {
    if (!validDateKey(dateKey)) return;
    const prev = el('dotWall').querySelector('.dot-cell.is-selected');
    if (prev) prev.classList.remove('is-selected');
    selectedDate = dateKey;
    const y = Number(dateKey.slice(0, 4));
    if (y !== viewYear) {
      viewYear = y;
      renderDotWall();
      renderStats();
    } else {
      const next = el('dotWall').querySelector(`[data-date="${dateKey}"]`);
      if (next) next.classList.add('is-selected');
    }
    if (document.activeElement === el('noteInput')) el('noteInput').blur();
    renderDock();
  }

  function toggleLevel(lv) {
    const track = activeTrack();
    const prev = getEntry(track.id, selectedDate);
    const nextLevel = prev.level === lv ? 0 : lv;
    setEntry(track.id, selectedDate, nextLevel, prev.note);
    updateDotCell(selectedDate);
    renderStats();
    renderDock();
  }

  function stepSelectedDay(delta) {
    const next = addDays(selectedDate, delta);
    if (validDateKey(next)) selectDate(next);
  }

  function switchViewYear(nextYear) {
    if (nextYear < 1970 || nextYear > 2100 || nextYear === viewYear) return;
    viewYear = nextYear;
    const todayYear = Number(today.slice(0, 4));
    if (nextYear === todayYear) {
      selectedDate = today;
    } else {
      const [, m, d] = selectedDate.split('-').map(Number);
      const clampedDay = Math.min(d, daysInMonth(nextYear, m));
      selectedDate = formatDate(nextYear, m, clampedDay);
    }
    if (document.activeElement === el('noteInput')) el('noteInput').blur();
    renderDotWall();
    renderStats();
    renderDock();
  }

  function clearSelectedDay() {
    const trackId = activeTrack().id;
    const prev = getEntry(trackId, selectedDate);
    if (!(prev.level > 0 || (prev.note && prev.note.trim()))) return;
    const savedKey = selectedDate;
    const savedEntry = { level: prev.level, note: prev.note };
    setEntry(trackId, savedKey, 0, '');
    el('noteInput').value = '';
    updateDotCell(savedKey);
    renderStats();
    renderDock();
    showToast(fmt(tr('clearedToast'), { date: savedKey }), () => {
      setEntry(trackId, savedKey, savedEntry.level, savedEntry.note);
      updateDotCell(savedKey);
      renderStats();
      renderDock();
    });
  }

  // Intensity buttons (1–5)
  ['level1', 'level2', 'level3', 'level4', 'level5'].forEach((id, idx) => {
    const lv = idx + 1;
    el(id).addEventListener('click', () => toggleLevel(lv));
  });

  // Note input (auto-save, zero lag, auto-expanding textarea)
  const noteInput = el('noteInput');
  noteInput.addEventListener('input', () => {
    noteDirty = true;
    const track = activeTrack();
    const prev = getEntry(track.id, selectedDate);
    const val = noteInput.value.replace(/[\r\n]+/g, ' ').slice(0, MAX_NOTE_LEN);
    if (noteInput.value !== val) noteInput.value = val;
    el('noteCount').textContent = `${val.length}/${MAX_NOTE_LEN}`;
    autoResizeNote();
    setEntry(track.id, selectedDate, prev.level, val);
    updateDotCell(selectedDate);
    renderStats();
    el('clearDay').disabled = !(prev.level > 0 || val.trim().length > 0);
    el('hasNoteDot').hidden = !val.trim();
  });
  noteInput.addEventListener('blur', () => { noteDirty = false; });
  noteInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      noteInput.blur();
    }
  });

  // Year & day navigation
  el('prevYear').addEventListener('click', () => switchViewYear(viewYear - 1));
  el('nextYear').addEventListener('click', () => switchViewYear(viewYear + 1));
  el('prevDay').addEventListener('click', () => stepSelectedDay(-1));
  el('nextDay').addEventListener('click', () => stepSelectedDay(1));
  el('jumpToday').addEventListener('click', () => selectDate(today));

  // Clear day with Undo
  el('clearDay').addEventListener('click', clearSelectedDay);

  // Notes review dialog (year timeline for active track)
  function renderNotesDialog() {
    el('notesTitle').textContent = fmt(tr('notesTitle'), { year: viewYear });
    const list = el('notesList');
    list.replaceChildren();
    const map = data.entries[activeTrack().id] || {};
    const prefix = `${viewYear}-`;
    const items = Object.entries(map)
      .filter(([key, val]) => key.startsWith(prefix) && val?.note && val.note.trim().length > 0)
      .sort(([a], [b]) => (a < b ? 1 : -1));

    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'notes-empty';
      empty.textContent = fmt(tr('notesEmpty'), { year: viewYear });
      list.append(empty);
      return;
    }

    for (const [dateKey, entry] of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-item';
      const head = document.createElement('span');
      head.className = 'note-item-head tabular';
      const dot = document.createElement('i');
      dot.className = `swatch s${entry.level || 0}`;
      dot.setAttribute('aria-hidden', 'true');
      const dateSpan = document.createElement('span');
      dateSpan.dir = 'ltr';
      dateSpan.textContent = dateKey;
      head.append(dot, dateSpan);
      const body = document.createElement('span');
      body.className = 'note-item-body';
      body.textContent = entry.note.trim();
      btn.append(head, body);
      btn.addEventListener('click', () => {
        el('notesDialog').close();
        selectDate(dateKey);
      });
      list.append(btn);
    }
  }

  el('openNotes').addEventListener('click', () => {
    renderNotesDialog();
    el('notesDialog').showModal();
  });

  // Tracks dialog (1–3 tracks)
  function renderTracksDialog() {
    const list = el('tracksList');
    list.replaceChildren();
    data.tracks.forEach((track, idx) => {
      const row = document.createElement('div');
      row.className = 'track-row';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 24;
      input.value = trackDisplayName(track, idx);
      input.setAttribute('aria-label', fmt(tr('newTrackName'), { n: idx + 1 }));
      input.addEventListener('input', () => {
        track.name = input.value.trim().slice(0, 24);
        track.isDefault = false;
        saveData();
        renderTracks();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn subtle-btn';
      del.setAttribute('aria-label', tr('deleteTrack'));
      del.disabled = data.tracks.length <= 1;
      del.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';
      del.addEventListener('click', () => {
        if (data.tracks.length <= 1) {
          showToast(tr('cannotDeleteLast'));
          return;
        }
        const backup = cloneData(data);
        data.tracks = data.tracks.filter(t => t.id !== track.id);
        delete data.entries[track.id];
        if (data.activeTrackId === track.id) data.activeTrackId = data.tracks[0].id;
        saveData();
        renderTracksDialog();
        renderAll();
        showToast(tr('trackDeleted'), () => {
          data = backup;
          saveData();
          if (el('tracksDialog').open) renderTracksDialog();
          renderAll();
        });
      });
      row.append(input, del);
      list.append(row);
    });
    el('addTrack').disabled = data.tracks.length >= MAX_TRACKS;
  }

  el('manageTracks').addEventListener('click', () => {
    renderTracksDialog();
    el('tracksDialog').showModal();
  });
  el('addTrack').addEventListener('click', () => {
    if (data.tracks.length >= MAX_TRACKS) {
      showToast(tr('maxTracks'));
      return;
    }
    const id = 't' + Date.now().toString(36).slice(-5) + Math.floor(Math.random() * 36).toString(36);
    data.tracks.push({ id, name: '', isDefault: false });
    data.entries[id] = {};
    data.activeTrackId = id;
    saveData();
    renderTracksDialog();
    renderAll();
  });

  // Annual Poster PNG Renderer (100% local Canvas 2D — zero private notes ever printed)
  function renderPoster() {
    const canvas = el('posterCanvas');
    const layout = el('posterLayout').value === 'landscape' ? 'landscape' : 'portrait';
    const palKey = VALID_PALETTES.has(el('posterPalette').value) ? el('posterPalette').value : prefs.palette;
    const showStats = el('posterShowStats').checked;
    prefs.posterLayout = layout;
    prefs.posterShowStats = showStats;
    savePrefs();

    const pal = PALETTES[palKey] || PALETTES.sumi;
    const W = layout === 'landscape' ? 1600 : 1200;
    const H = layout === 'landscape' ? 1000 : 1500;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Paper backdrop & inner card
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    const pad = layout === 'landscape' ? 56 : 64;
    ctx.fillStyle = pal.card;
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24);
    ctx.fill();
    ctx.stroke();

    const track = activeTrack();
    const trackIdx = data.tracks.indexOf(track);
    const trackName = trackDisplayName(track, trackIdx);
    const stats = computeYearStats(track.id, viewYear);
    const map = data.entries[track.id] || {};
    const innerX = pad + (layout === 'landscape' ? 68 : 66);
    const innerW = W - innerX * 2;

    // Title header
    ctx.fillStyle = pal.ink;
    ctx.textBaseline = 'top';
    ctx.font = layout === 'landscape' ? '600 72px system-ui, -apple-system, sans-serif' : '600 84px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(viewYear), innerX, pad + 54);

    ctx.fillStyle = pal.muted;
    ctx.font = '500 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${tr('appName')} · ${trackName}`, innerX, pad + (layout === 'landscape' ? 138 : 152));

    if (showStats) {
      const todayYear = Number(today.slice(0, 4));
      const subStat = viewYear === todayYear
        ? `${fmt(tr('streakFmt'), { n: stats.streak })} · ${fmt(tr('longestFmt'), { n: stats.longest })}`
        : fmt(tr('longestFmt'), { n: stats.longest });
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.ink;
      ctx.font = '600 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${stats.logged} / ${stats.total}`, W - innerX, pad + 72);
      ctx.fillStyle = pal.muted;
      ctx.font = '400 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(subStat, W - innerX, pad + 114);
      ctx.textAlign = 'left';
    }

    // Hairline rule
    const ruleY = pad + (layout === 'landscape' ? 196 : 218);
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(innerX, ruleY);
    ctx.lineTo(W - innerX, ruleY);
    ctx.stroke();

    // Dot grid geometry
    const gridTop = ruleY + (layout === 'landscape' ? 42 : 52);
    const gridBottom = H - pad - 110;
    const gridH = gridBottom - gridTop;

    if (layout === 'landscape') {
      // 12 rows x 31 columns
      const labelW = 118;
      const availW = innerW - labelW;
      const stepX = availW / 31;
      const stepY = gridH / 12;
      const r = Math.min(stepX, stepY) * 0.36;

      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      for (let m = 1; m <= 12; m++) {
        const cy = gridTop + stepY * (m - 0.5);
        ctx.fillStyle = pal.muted;
        let mLabel = pad2(m);
        try {
          mLabel = `${pad2(m)}  ${new Intl.DateTimeFormat(currentLang(), { month: 'short' }).format(new Date(viewYear, m - 1, 1))}`;
        } catch {}
        ctx.fillText(mLabel, innerX, cy);
        const dim = daysInMonth(viewYear, m);
        for (let d = 1; d <= dim; d++) {
          const cx = innerX + labelW + stepX * (d - 0.5);
          const lv = map[formatDate(viewYear, m, d)]?.level || 0;
          ctx.fillStyle = pal.dots[lv] || pal.dots[0];
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Portrait: 3 cols x 4 rows of crisp mini-month dot blocks (7x5)
      const cols = 3;
      const rows = 4;
      const gapX = 48;
      const gapY = 44;
      const cellW = (innerW - gapX * (cols - 1)) / cols;
      const cellH = (gridH - gapY * (rows - 1)) / rows;
      const headH = 38;
      const stepX = cellW / 7;
      const stepY = (cellH - headH) / 5;
      const r = Math.min(stepX, stepY) * 0.35;

      ctx.textBaseline = 'top';
      for (let m = 1; m <= 12; m++) {
        const col = (m - 1) % cols;
        const row = Math.floor((m - 1) / cols);
        const mx = innerX + col * (cellW + gapX);
        const my = gridTop + row * (cellH + gapY);

        ctx.fillStyle = pal.muted;
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        let mLabel = pad2(m);
        try {
          mLabel = `${pad2(m)}  ${new Intl.DateTimeFormat(currentLang(), { month: 'short' }).format(new Date(viewYear, m - 1, 1))}`;
        } catch {}
        ctx.fillText(mLabel, mx, my);

        const dim = daysInMonth(viewYear, m);
        for (let d = 1; d <= dim; d++) {
          const dc = (d - 1) % 7;
          const dr = Math.floor((d - 1) / 7);
          const cx = mx + stepX * (dc + 0.5);
          const cy = my + headH + stepY * (dr + 0.5);
          const lv = map[formatDate(viewYear, m, d)]?.level || 0;
          ctx.fillStyle = pal.dots[lv] || pal.dots[0];
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Footer legend + colophon
    const footY = H - pad - 60;
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, footY - 18);
    ctx.lineTo(W - innerX, footY - 18);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.muted;
    ctx.font = '400 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(tr('posterColophon'), innerX, footY + 12);

    for (let i = 0; i <= 5; i++) {
      ctx.fillStyle = pal.dots[i];
      ctx.beginPath();
      ctx.arc(W - innerX - (5 - i) * 26, footY + 12, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', filename);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  el('openPoster').addEventListener('click', () => {
    el('posterPalette').value = prefs.palette;
    el('posterLayout').value = prefs.posterLayout;
    el('posterShowStats').checked = prefs.posterShowStats;
    renderPoster();
    el('posterDialog').showModal();
  });
  el('posterPalette').addEventListener('change', renderPoster);
  el('posterLayout').addEventListener('change', renderPoster);
  el('posterShowStats').addEventListener('change', renderPoster);

  el('downloadPoster').addEventListener('click', () => {
    renderPoster();
    el('posterCanvas').toBlob(blob => {
      if (!blob) return;
      downloadBlob(blob, `dot-year-${viewYear}.png`);
      showToast(tr('exportedPng'));
    }, 'image/png');
  });

  async function sharePosterImage() {
    renderPoster();
    const blob = await new Promise(resolve => el('posterCanvas').toBlob(resolve, 'image/png'));
    if (!blob) return;
    const filename = `dot-year-${viewYear}.png`;
    if (typeof File === 'function' && navigator.share && navigator.canShare) {
      const file = new File([blob], filename, { type: 'image/png' });
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `${tr('shareTitle')} ${viewYear}` });
          showToast(tr('sharedToast'));
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    downloadBlob(blob, filename);
    showToast(tr('exportedPng'));
  }
  el('sharePoster').addEventListener('click', () => { sharePosterImage().catch(() => {}); });

  // Clean URL share (R053 high-motivation action — NEVER includes user notes or entries)
  async function shareAppLink() {
    const shareUrl = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/dot-year/'
      : `https://peterkuo.github.io/dot-year/?lang=${encodeURIComponent(currentLang())}`;
    const shareData = { title: tr('shareTitle'), text: tr('shareText'), url: shareUrl };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        showToast(tr('sharedToast'));
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(tr('copiedToast'));
    } catch {
      showToast(tr('copyFailed'));
    }
  }
  el('shareLink').addEventListener('click', () => { shareAppLink().catch(() => {}); });

  // Backup & Restore JSON
  function updateBackupSummary() {
    const s = countStatsForData(data);
    el('backupSummary').textContent = fmt(tr('backupSummaryFmt'), s);
  }

  function resetImportUI() {
    pendingImport = null;
    el('importPreview').hidden = true;
    el('importJsonFile').value = '';
  }

  el('openBackup').addEventListener('click', () => {
    if (el('helpDialog').open) el('helpDialog').close();
    resetImportUI();
    clearAllArmed = false;
    clearTimeout(clearAllTimer);
    el('clearAllData').textContent = tr('clearAll');
    updateBackupSummary();
    el('backupDialog').showModal();
  });

  el('exportJson').addEventListener('click', () => {
    const payload = {
      app: 'dot-year',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      prefs,
      data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    downloadBlob(blob, `dot-year-backup-${today}.json`);
    showToast(tr('exportedJson'));
  });

  el('importJsonBtn').addEventListener('click', () => el('importJsonFile').click());
  el('importJsonFile').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawData = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
      const clean = sanitizeData(rawData);
      if (!clean) throw Error('Invalid schema');
      pendingImport = {
        data: clean,
        palette: VALID_PALETTES.has(parsed?.prefs?.palette) ? parsed.prefs.palette : null
      };
      const s = countStatsForData(clean);
      el('importPreviewText').textContent = fmt(tr('importPreviewFmt'), s);
      el('importPreview').hidden = false;
    } catch {
      resetImportUI();
      showToast(tr('importInvalid'));
    }
  });

  el('confirmImportReplace').addEventListener('click', () => {
    if (!pendingImport) return;
    const backup = cloneData(data);
    data = cloneData(pendingImport.data);
    if (pendingImport.palette) applyPalette(pendingImport.palette);
    saveData();
    resetImportUI();
    updateBackupSummary();
    renderAll();
    el('backupDialog').close();
    showToast(tr('importDone'), () => {
      data = backup;
      saveData();
      renderAll();
    });
  });

  el('confirmImportMerge').addEventListener('click', () => {
    if (!pendingImport) return;
    const backup = cloneData(data);
    let skippedTracks = 0;
    for (const incomingTrack of pendingImport.data.tracks) {
      let existing = data.tracks.find(t => t.id === incomingTrack.id);
      if (!existing && data.tracks.length < MAX_TRACKS) {
        existing = { ...incomingTrack };
        data.tracks.push(existing);
        data.entries[existing.id] = {};
      }
      if (!existing) {
        skippedTracks++;
        continue;
      }
      if (!data.entries[existing.id]) data.entries[existing.id] = {};
      const srcMap = pendingImport.data.entries[incomingTrack.id] || {};
      for (const [dateKey, entry] of Object.entries(srcMap)) {
        const cur = data.entries[existing.id][dateKey];
        if (!cur) {
          data.entries[existing.id][dateKey] = { ...entry };
        } else {
          data.entries[existing.id][dateKey] = {
            level: Math.max(cur.level, entry.level),
            note: cur.note && cur.note.trim() ? cur.note : entry.note
          };
        }
      }
    }
    saveData();
    resetImportUI();
    updateBackupSummary();
    renderAll();
    el('backupDialog').close();
    const toastMsg = skippedTracks > 0
      ? fmt(tr('importSkippedToast'), { n: skippedTracks })
      : tr('importDone');
    showToast(toastMsg, () => {
      data = backup;
      saveData();
      renderAll();
    });
  });

  el('cancelImport').addEventListener('click', resetImportUI);

  el('clearAllData').addEventListener('click', () => {
    if (!clearAllArmed) {
      clearAllArmed = true;
      el('clearAllData').textContent = tr('clearAllConfirm');
      clearTimeout(clearAllTimer);
      clearAllTimer = setTimeout(() => {
        clearAllArmed = false;
        el('clearAllData').textContent = tr('clearAll');
      }, 4000);
      return;
    }
    clearAllArmed = false;
    clearTimeout(clearAllTimer);
    el('clearAllData').textContent = tr('clearAll');
    const backup = cloneData(data);
    data = defaultData();
    saveData();
    updateBackupSummary();
    renderAll();
    el('backupDialog').close();
    showToast(tr('erasedToast'), () => {
      data = backup;
      saveData();
      renderAll();
    });
  });

  // Help & Preferences
  el('help').addEventListener('click', () => el('helpDialog').showModal());
  el('paletteSelect').addEventListener('change', () => applyPalette(el('paletteSelect').value));

  // Keyboard shortcuts (when not typing in input and no modal open)
  document.addEventListener('keydown', event => {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '?') {
      if (!document.querySelector('dialog[open]')) el('helpDialog').showModal();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (/^[1-5]$/.test(event.key)) {
      event.preventDefault();
      toggleLevel(Number(event.key));
    } else if (event.key === '0' || event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      clearSelectedDay();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const rtl = document.documentElement.dir === 'rtl';
      const delta = event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : (rtl ? -1 : 1);
      stepSelectedDay(delta);
    }
  });

  // Language switching
  function translate() {
    const code = currentLang();
    const t = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appName;
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
    for (const id of ['closeTracks', 'closePoster', 'closeBackup', 'closeNotes']) el(id).setAttribute('aria-label', t.close);
    el('prevYear').setAttribute('aria-label', t.prevYear);
    el('nextYear').setAttribute('aria-label', t.nextYear);
    el('prevDay').setAttribute('aria-label', t.prevDay);
    el('nextDay').setAttribute('aria-label', t.nextDay);
    el('clearDay').setAttribute('aria-label', t.clearDay);
    el('manageTracks').setAttribute('aria-label', t.tracksBtn);
    noteInput.placeholder = t.notePlaceholder;
    noteInput.setAttribute('aria-label', t.noteLabel);
    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.dataset.text;
      if (t[k] !== undefined) node.textContent = t[k];
    }
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'dot-year', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    if (clearAllArmed) el('clearAllData').textContent = t.clearAllConfirm;
    renderAll();
    if (el('posterDialog').open) renderPoster();
    if (el('notesDialog').open) renderNotesDialog();
  }

  language.addEventListener('change', () => {
    choice = matchLanguage(language.value);
    if (choice) writeStorage(STORAGE_LANG, choice);
    else removeStorage(STORAGE_LANG);
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  });

  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  // Boot
  applyPalette(prefs.palette);
  translate();
})();
