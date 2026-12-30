(function () {
  const CACHE_KEY = 'kas_wifi_stats_cache_v1';
  const MAX_MONTHS = 12;
  const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
  const OFFLINE_HINT_MS = 7000;

  const rpFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  });
  const formatRpLocal = (num) => rpFormatter.format(num === 0 ? 0 : (num || 0));

  function isIspExpense(e) {
    return String(e?.category || '').trim().toLowerCase() === 'tagihan isp';
  }

  function isAdminFeeExpense(e) {
    return String(e?.category || '').trim().toLowerCase() === 'biaya admin';
  }

  function getSelectedMonth() {
    if (typeof state !== 'undefined' && state && /^\d{4}-\d{2}$/.test(state.selectedMonth || '')) {
      return state.selectedMonth;
    }
    const picker = document.getElementById('monthPicker');
    if (picker && /^\d{4}-\d{2}$/.test(picker.value || '')) {
      return picker.value;
    }
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function hasStateData() {
    if (typeof state === 'undefined' || !state) return false;
    return (
      (Array.isArray(state.members) && state.members.length > 0) ||
      (Array.isArray(state.allPayments) && state.allPayments.length > 0) ||
      (Array.isArray(state.allExpenses) && state.allExpenses.length > 0)
    );
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return { months: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.months && typeof parsed.months === 'object') {
        return parsed;
      }
    } catch (_e) {}
    return { months: {} };
  }

  function pruneStore(store) {
    const now = Date.now();
    const validKeys = Object.keys(store.months)
      .filter(k => {
        const entry = store.months[k];
        return (
          /^\d{4}-\d{2}$/.test(k) &&
          entry &&
          typeof entry === 'object' &&
          Number.isFinite(entry.updatedAt) &&
          now - entry.updatedAt <= MAX_AGE_MS
        );
      })
      .sort((a, b) => (store.months[b].updatedAt || 0) - (store.months[a].updatedAt || 0));

    const kept = {};
    validKeys.slice(0, MAX_MONTHS).forEach(k => {
      kept[k] = store.months[k];
    });
    store.months = kept;
  }

  function writeStore(store) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(store));
    } catch (_e) {}
  }

  function readText(id) {
    const el = document.getElementById(id);
    return el ? String(el.textContent || '').trim() : '';
  }

  function formatSyncTime(ts) {
    if (!Number.isFinite(ts)) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return timeStr;
    const dateStr = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    return `${dateStr} ${timeStr}`;
  }

  // === STYLE INDIKATOR SINKRONISASI RINGAN ===
  const styleEl = document.createElement('style');
  styleEl.id = 'cache-sync-styles';
  styleEl.textContent = `
    #kcSyncBadge {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 40;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.94);
      color: #334155;
      border: 1px solid rgba(148, 163, 184, 0.35);
      box-shadow: 0 8px 20px -6px rgba(15, 23, 42, 0.16);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    body.theme-dark #kcSyncBadge {
      background: rgba(15, 23, 42, 0.92);
      color: #e2e8f0;
      border-color: rgba(148, 163, 184, 0.24);
      box-shadow: 0 10px 24px -6px rgba(0, 0, 0, 0.55);
    }
    #kcSyncBadge.kc-hidden {
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
    }
    #kcSyncBadge.kc-clickable {
      cursor: pointer;
    }
    .kc-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .kc-dot-sync {
      background: #3b82f6;
      animation: kcPulse 1.1s ease-in-out infinite;
    }
    .kc-dot-ok {
      background: #10b981;
    }
    .kc-dot-offline {
      background: #f59e0b;
    }
    @keyframes kcPulse {
      0%, 100% { opacity: 0.35; transform: scale(0.85); }
      50% { opacity: 1; transform: scale(1.1); }
    }
    body.le-editing #kcSyncBadge {
      display: none !important;
    }
    @media print {
      #kcSyncBadge {
        display: none !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .kc-dot-sync {
        animation: none !important;
      }
      #kcSyncBadge {
        transition-duration: 0.01ms !important;
      }
    }
  `;
  document.head.appendChild(styleEl);

  let badgeEl = null;
  let badgeDot = null;
  let badgeText = null;
  let hideTimer = null;
  let offlineTimer = null;
  let onlineDebounceTimer = null;

  let restoredEntry = null;
  let lastSyncedAt = null;
  let hasEverSynced = false;
  let lastLoadFailed = false;
  let isSyncing = false;

  function ensureBadge() {
    if (badgeEl) return;
    badgeEl = document.createElement('div');
    badgeEl.id = 'kcSyncBadge';
    badgeEl.className = 'kc-hidden no-print';
    badgeEl.setAttribute('role', 'status');
    badgeEl.setAttribute('aria-live', 'polite');

    badgeDot = document.createElement('span');
    badgeDot.className = 'kc-dot kc-dot-sync';

    badgeText = document.createElement('span');
    badgeEl.appendChild(badgeDot);
    badgeEl.appendChild(badgeText);

    badgeEl.addEventListener('click', () => {
      if (badgeEl.classList.contains('kc-clickable')) {
        badgeEl.classList.add('kc-hidden');
      }
    });

    document.body.appendChild(badgeEl);
  }

  function showBadge(mode, text) {
    ensureBadge();
    clearTimeout(hideTimer);
    badgeDot.className = `kc-dot kc-dot-${mode}`;
    badgeText.textContent = text;
    badgeEl.classList.toggle('kc-clickable', mode === 'offline');
    badgeEl.title = mode === 'offline' ? 'Klik untuk menutup' : '';
    badgeEl.classList.remove('kc-hidden');
  }

  function showOfflineHint(customPrefix) {
    clearTimeout(offlineTimer);
    const ts = lastSyncedAt || (restoredEntry && restoredEntry.updatedAt);
    const stamp = formatSyncTime(ts);
    const prefix = customPrefix || (navigator.onLine === false ? 'Offline' : 'Gagal memperbarui');
    if (stamp) {
      showBadge('offline', `${prefix} • Data tersimpan (${stamp})`);
    } else if (hasEverSynced || navigator.onLine === false) {
      showBadge('offline', `${prefix} • Koneksi terputus`);
    }
  }

  function markSynced(forceShow) {
    clearTimeout(offlineTimer);
    hasEverSynced = true;
    lastLoadFailed = false;
    lastSyncedAt = Date.now();

    const wasVisible = badgeEl && !badgeEl.classList.contains('kc-hidden');
    if (forceShow || wasVisible) {
      showBadge('ok', 'Data terbaru tersinkron');
      hideTimer = setTimeout(() => {
        badgeEl?.classList.add('kc-hidden');
      }, 1200);
    }
  }

  // === SIMPAN & PULIHKAN CACHE RINGKASAN ===
  function saveSnapshot(month) {
    if (!month || !/^\d{4}-\d{2}$/.test(month)) return;
    if (!hasStateData()) return;

    const allExpenses = (typeof state !== 'undefined' && Array.isArray(state.allExpenses))
      ? state.allExpenses
      : [];
    const monthExpenses = allExpenses.filter(e => e.billing_month === month);
    const ispExpenses = monthExpenses.filter(isIspExpense);
    const adminExpenses = monthExpenses.filter(isAdminFeeExpense);
    const otherExpenses = monthExpenses.filter(e => !isIspExpense(e) && !isAdminFeeExpense(e));

    const ispTotal = ispExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const adminTotal = adminExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const otherTotal = otherExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const entry = {
      updatedAt: Date.now(),
      isp: formatRpLocal(ispTotal),
      ispNote: ispExpenses.length > 0
        ? (ispExpenses.length === 1 ? (ispExpenses[0].title || '1 transaksi tercatat') : `${ispExpenses.length} transaksi tercatat`)
        : 'Belum dicatat bulan ini',
      adminFee: formatRpLocal(adminTotal),
      adminFeeNote: adminExpenses.length > 0
        ? (adminExpenses.length === 1 ? (adminExpenses[0].title || '1 transaksi tercatat') : `${adminExpenses.length} transaksi tercatat`)
        : 'Belum dicatat bulan ini',
      expense: formatRpLocal(otherTotal),
      expenseNote: otherExpenses.length > 0
        ? `${otherExpenses.length} item (alat, perawatan, dll.)`
        : 'Perawatan, alat & lainnya',
      expenseMonthTotal: formatRpLocal(ispTotal + adminTotal + otherTotal),
      collected: readText('statCollected'),
      target: readText('statTarget'),
      unpaid: readText('statUnpaid'),
      count: readText('statCount'),
      balance: readText('statBalance')
    };

    if (!entry.collected && !entry.unpaid && !entry.balance) return;

    const store = readStore();
    store.months[month] = entry;
    pruneStore(store);
    writeStore(store);
  }

  function restoreSnapshot(month) {
    const store = readStore();
    const entry = store.months[month];
    if (!entry || !Number.isFinite(entry.updatedAt)) return false;
    if (Date.now() - entry.updatedAt > MAX_AGE_MS) return false;

    const mapping = [
      ['statIsp', entry.isp],
      ['statIspNote', entry.ispNote],
      ['statAdminFee', entry.adminFee],
      ['statAdminFeeNote', entry.adminFeeNote],
      ['statCollected', entry.collected],
      ['statTarget', entry.target],
      ['statUnpaid', entry.unpaid],
      ['statCount', entry.count],
      ['statExpense', entry.expense],
      ['statExpenseNote', entry.expenseNote],
      ['statBalance', entry.balance],
      ['expenseMonthTotal', entry.expenseMonthTotal]
    ];

    let applied = false;
    mapping.forEach(([id, value]) => {
      if (typeof value !== 'string' || !value) return;
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = value;
      applied = true;
    });

    if (applied) {
      window.__kasCacheRestored = true;
      restoredEntry = entry;
    }
    return applied;
  }

  // === INISIALISASI SAAT HALAMAN DIBUKA ===
  const currentMonth = getSelectedMonth();
  if (hasStateData()) {
    hasEverSynced = true;
    lastSyncedAt = Date.now();
    saveSnapshot(currentMonth);
  } else if (restoreSnapshot(currentMonth)) {
    if (navigator.onLine === false) {
      lastLoadFailed = true;
      showOfflineHint('Offline');
    } else {
      showBadge('sync', 'Menyinkronkan data terbaru...');
      offlineTimer = setTimeout(() => {
        if (!hasEverSynced) showOfflineHint('Koneksi lambat');
      }, OFFLINE_HINT_MS);
    }
  }

  // Tampilkan cache saat ganti bulan bila data live belum sempat dimuat
  const monthPicker = document.getElementById('monthPicker');
  if (monthPicker) {
    monthPicker.addEventListener('change', () => {
      if (!hasStateData()) {
        const month = monthPicker.value;
        if (/^\d{4}-\d{2}$/.test(month || '') && restoreSnapshot(month)) {
          if (navigator.onLine === false || lastLoadFailed) {
            showOfflineHint();
          }
        }
      }
    });
  }

  // Pantau status koneksi browser secara terus-menerus
  window.addEventListener('offline', () => {
    lastLoadFailed = true;
    clearTimeout(onlineDebounceTimer);
    showOfflineHint('Offline');
  });

  window.addEventListener('online', () => {
    clearTimeout(onlineDebounceTimer);
    onlineDebounceTimer = setTimeout(() => {
      if (navigator.onLine === false) return;
      if (typeof window.loadData === 'function' && !isSyncing) {
        showBadge('sync', 'Kembali online • Menyinkronkan...');
        Promise.resolve(window.loadData()).catch(() => {
          showOfflineHint('Gagal memperbarui');
        });
      }
    }, 400);
  });

  // === BUNGKUS renderStatsAndChart SECARA SINKRON (SEBELUM COUNT-UP) ===
  if (typeof window.renderStatsAndChart === 'function') {
    const origRenderStats = window.renderStatsAndChart;
    window.renderStatsAndChart = function (...args) {
      const result = origRenderStats.apply(this, args);
      if (hasStateData()) {
        saveSnapshot(getSelectedMonth());
      }
      return result;
    };
  }

  // === BUNGKUS loadData UNTUK TRACKING SINKRON & OFFLINE BERKELANJUTAN ===
  if (typeof window.loadData === 'function') {
    const origLoadData = window.loadData;
    window.loadData = async function (...args) {
      isSyncing = true;
      try {
        const res = await origLoadData.apply(this, args);
        if (navigator.onLine === false) {
          lastLoadFailed = true;
          showOfflineHint('Offline');
        } else if (hasStateData()) {
          saveSnapshot(getSelectedMonth());
          markSynced(false);
        } else if (restoredEntry) {
          // Kemungkinan error fetch tertangkap diam-diam di app.js
          lastLoadFailed = true;
          showOfflineHint('Gagal memperbarui');
        } else {
          clearTimeout(offlineTimer);
        }
        return res;
      } catch (err) {
        lastLoadFailed = true;
        showOfflineHint();
        throw err;
      } finally {
        isSyncing = false;
      }
    };
  }
})();