(function () {
  const collectedEl = document.getElementById('statCollected');
  const unpaidEl = document.getElementById('statUnpaid');
  const expenseEl = document.getElementById('statExpense');
  const balanceEl = document.getElementById('statBalance');

  const statsSection = collectedEl ? collectedEl.closest('section') : null;
  const collectedCard = collectedEl ? collectedEl.parentElement : null;
  const unpaidCard = unpaidEl ? unpaidEl.parentElement : null;
  const expenseCard = expenseEl ? expenseEl.parentElement : null;
  const balanceCard = balanceEl ? balanceEl.parentElement : null;

  if (!statsSection || !collectedCard || !unpaidCard || !expenseCard || !balanceCard) return;

  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const rpFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  });
  const formatRpLocal = (num) => rpFormatter.format(num === 0 ? 0 : (num || 0));

  const CATEGORY_ISP = 'Tagihan ISP';
  const CATEGORY_ADMIN = 'Biaya Admin';

  function isIspExpense(e) {
    return String(e?.category || '').trim().toLowerCase() === 'tagihan isp';
  }

  function isAdminFeeExpense(e) {
    return String(e?.category || '').trim().toLowerCase() === 'biaya admin';
  }

  // === 1. TAMBAHKAN OPSI "Biaya Admin" DI DROPDOWN MODAL PENGELUARAN ===
  const expenseCategorySelect = document.getElementById('expenseCategory');
  if (expenseCategorySelect) {
    const hasAdminOpt = Array.from(expenseCategorySelect.options).some(
      opt => opt.value.trim().toLowerCase() === 'biaya admin'
    );
    if (!hasAdminOpt) {
      const opt = document.createElement('option');
      opt.value = CATEGORY_ADMIN;
      opt.textContent = CATEGORY_ADMIN;
      if (expenseCategorySelect.options.length > 0) {
        expenseCategorySelect.options[0].after(opt);
      } else {
        expenseCategorySelect.appendChild(opt);
      }
    }
  }

  // === 2. INJEKSI STYLE KARTU, GRID 6 KARTU & TOMBOL UBAH ===
  const styleEl = document.createElement('style');
  styleEl.id = 'isp-split-styles';
  styleEl.textContent = `
    .isp-text-accent {
      color: #4f46e5;
    }
    .admin-fee-accent {
      color: #0f766e;
    }
    .isp-edit-btn {
      background-color: #eef2ff;
      color: #4338ca;
      border: 1px solid #c7d2fe;
      transition: background-color 0.15s ease, opacity 0.15s ease;
    }
    .isp-edit-btn:hover {
      background-color: #e0e7ff;
    }
    .admin-fee-edit-btn {
      background-color: #f0fdfa;
      color: #0f766e;
      border: 1px solid #99f6e4;
      transition: background-color 0.15s ease, opacity 0.15s ease;
    }
    .admin-fee-edit-btn:hover {
      background-color: #ccfbf1;
    }

    body.theme-dark .isp-text-accent {
      color: #a5b4fc !important;
    }
    body.theme-dark .admin-fee-accent {
      color: #5eead4 !important;
    }
    body.theme-dark .isp-edit-btn {
      background-color: rgba(99, 102, 241, 0.2) !important;
      color: #c7d2fe !important;
      border-color: rgba(129, 140, 248, 0.35) !important;
    }
    body.theme-dark .isp-edit-btn:hover {
      background-color: rgba(99, 102, 241, 0.32) !important;
    }
    body.theme-dark .admin-fee-edit-btn {
      background-color: rgba(20, 184, 166, 0.2) !important;
      color: #99f6e4 !important;
      border-color: rgba(45, 212, 191, 0.35) !important;
    }
    body.theme-dark .admin-fee-edit-btn:hover {
      background-color: rgba(20, 184, 166, 0.32) !important;
    }

    /* Angka Stabil Saat Berhitung */
    #statIsp,
    #statAdminFee {
      font-variant-numeric: tabular-nums;
    }

    /* Grid 6 Kartu: 1 kolom HP, 2 kolom Tablet, 3x2 Desktop */
    @media (min-width: 640px) {
      #tab-dashboard > section.isp-has-6:not(.le-cols-1) {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
    }
    @media (min-width: 1024px) {
      #tab-dashboard > section.isp-has-6:not(.le-cols-1):not(.le-cols-2),
      #tab-dashboard > section.isp-has-6.le-cols-4 {
        grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
      }
    }

    /* Urutan Delay Masuk Kartu ke-5 & ke-6 */
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card:nth-child(5) {
      animation-delay: 0.2s;
    }
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card:nth-child(6) {
      animation-delay: 0.25s;
    }

    /* Integrasi Skeleton Shimmer */
    body.sk-loading .isp-sk-text,
    body.theme-active.sk-loading .isp-sk-text {
      position: relative;
      color: transparent !important;
      user-select: none;
      pointer-events: none;
    }
    body.sk-loading .isp-sk-text::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: var(--isp-sk-w, 66%);
      height: var(--isp-sk-h, 0.85em);
      border-radius: 6px;
      background: linear-gradient(
        90deg,
        var(--sk-base, rgba(148, 163, 184, 0.22)) 25%,
        var(--sk-shine, rgba(241, 245, 249, 0.78)) 50%,
        var(--sk-base, rgba(148, 163, 184, 0.22)) 75%
      );
      background-size: 200% 100%;
      animation: skShimmer 1.35s ease-in-out infinite;
    }
    body.sk-loading .isp-edit-btn,
    body.sk-loading .admin-fee-edit-btn {
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Modal Ubah Nominal Cepat */
    #quickFeeModal {
      animation: mtFadeIn 0.18s ease;
    }
    #quickFeeModal > form {
      animation: mtModalPop 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media print {
      .isp-edit-btn,
      .admin-fee-edit-btn,
      #quickFeeModal,
      body.sk-loading .isp-sk-text::before {
        display: none !important;
      }
      .isp-text-accent {
        color: #3730a3 !important;
      }
      .admin-fee-accent {
        color: #115e59 !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      body.sk-loading .isp-sk-text::before {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(styleEl);

  // === 3. SESUAIKAN LABEL KARTU PENGELUARAN & BUAT 2 KARTU BARU ===
  const expenseLabelEl = expenseCard.querySelector('p:first-of-type');
  const expenseNoteEl = expenseCard.querySelector('p:last-of-type');
  if (expenseLabelEl) expenseLabelEl.textContent = 'Pengeluaran';
  if (expenseNoteEl) {
    expenseNoteEl.id = 'statExpenseNote';
    expenseNoteEl.textContent = 'Perawatan, alat & lainnya';
  }

  const isAdminNow = typeof state !== 'undefined' && Boolean(state.isAdmin);

  // Kartu 1: Tagihan ISP
  const ispCard = document.createElement('div');
  ispCard.id = 'statIspCard';
  ispCard.className = 'bg-white p-5 rounded-xl shadow-sm border border-slate-200 mt-stat-card';
  ispCard.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <p class="text-xs text-slate-500 uppercase font-semibold">Tagihan ISP</p>
      <button type="button" id="editIspBtn" class="admin-only ${isAdminNow ? '' : 'hidden'} no-print text-[11px] font-semibold px-2.5 py-0.5 rounded-md isp-edit-btn cursor-pointer" title="Ubah nominal tagihan ISP bulan ini">
        Ubah
      </button>
    </div>
    <p id="statIsp" class="text-2xl lg:text-3xl font-bold isp-text-accent mt-1 isp-sk-text" style="--isp-sk-w:66%;--isp-sk-h:28px">Rp 0</p>
    <p id="statIspNote" class="text-xs text-slate-400 mt-1 isp-sk-text" style="--isp-sk-w:58%;--isp-sk-h:12px">Belum dicatat bulan ini</p>
  `;

  // Kartu 2: Biaya Admin
  const adminFeeCard = document.createElement('div');
  adminFeeCard.id = 'statAdminFeeCard';
  adminFeeCard.className = 'bg-white p-5 rounded-xl shadow-sm border border-slate-200 mt-stat-card';
  adminFeeCard.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <p class="text-xs text-slate-500 uppercase font-semibold">Biaya Admin</p>
      <button type="button" id="editAdminFeeBtn" class="admin-only ${isAdminNow ? '' : 'hidden'} no-print text-[11px] font-semibold px-2.5 py-0.5 rounded-md admin-fee-edit-btn cursor-pointer" title="Ubah nominal biaya admin bulan ini">
        Ubah
      </button>
    </div>
    <p id="statAdminFee" class="text-2xl lg:text-3xl font-bold admin-fee-accent mt-1 isp-sk-text" style="--isp-sk-w:62%;--isp-sk-h:28px">Rp 0</p>
    <p id="statAdminFeeNote" class="text-xs text-slate-400 mt-1 isp-sk-text" style="--isp-sk-w:56%;--isp-sk-h:12px">Belum dicatat bulan ini</p>
  `;

  const statIspEl = ispCard.querySelector('#statIsp');
  const statIspNoteEl = ispCard.querySelector('#statIspNote');
  const statAdminFeeEl = adminFeeCard.querySelector('#statAdminFee');
  const statAdminFeeNoteEl = adminFeeCard.querySelector('#statAdminFeeNote');

  statsSection.classList.add('isp-has-6');

  // === 4. SUSUN ULANG URUTAN KARTU (1 s/d 6) ===
  let isReordering = false;
  function enforceCardOrder() {
    if (isReordering || document.body.classList.contains('le-editing')) return;
    const desiredOrder = [
      ispCard,        // 1. Tagihan ISP
      adminFeeCard,   // 2. Biaya Admin
      unpaidCard,     // 3. Belum Terbayar
      collectedCard,  // 4. Terkumpul Bulan Ini
      expenseCard,    // 5. Pengeluaran
      balanceCard     // 6. Total Saldo Kas
    ];
    const current = Array.from(statsSection.children);
    let alreadyOrdered = desiredOrder.length <= current.length;
    if (alreadyOrdered) {
      for (let i = 0; i < desiredOrder.length; i++) {
        if (current[i] !== desiredOrder[i]) {
          alreadyOrdered = false;
          break;
        }
      }
    }
    if (alreadyOrdered) return;
    isReordering = true;
    desiredOrder.forEach(card => statsSection.appendChild(card));
    isReordering = false;
  }

  enforceCardOrder();
  const statsObserver = new MutationObserver(enforceCardOrder);
  statsObserver.observe(statsSection, { childList: true });

  // === 5. MODAL UBAH NOMINAL TAGIHAN ISP / BIAYA ADMIN ===
  const quickFeeModal = document.createElement('div');
  quickFeeModal.id = 'quickFeeModal';
  quickFeeModal.className = 'hidden fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 no-print';
  quickFeeModal.innerHTML = `
    <form id="quickFeeForm" class="bg-white rounded-xl p-6 w-full max-w-sm space-y-4 shadow-xl border border-slate-200">
      <div>
        <h3 id="quickFeeTitle" class="text-lg font-bold text-slate-900">Ubah Nominal</h3>
        <p id="quickFeeSubtitle" class="text-xs text-slate-500 mt-0.5">-</p>
      </div>
      <div id="quickFeeSelectWrap" class="hidden">
        <label for="quickFeeRecordSelect" class="block text-xs font-semibold text-slate-600 mb-1">Pilih Catatan Bulan Ini</label>
        <select id="quickFeeRecordSelect" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"></select>
      </div>
      <div>
        <label for="quickFeeLabelInput" class="block text-xs font-semibold text-slate-600 mb-1">Keterangan</label>
        <input type="text" id="quickFeeLabelInput" required maxlength="100" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      </div>
      <div>
        <label for="quickFeeAmountInput" class="block text-xs font-semibold text-slate-600 mb-1">Nominal (Rp)</label>
        <input type="number" id="quickFeeAmountInput" min="0" step="1" required placeholder="Misal: 350000" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      </div>
      <div class="flex items-center justify-between gap-2 pt-1">
        <button type="button" id="quickFeeDeleteBtn" class="hidden text-xs font-semibold text-rose-600 hover:underline cursor-pointer">
          Hapus Catatan
        </button>
        <div class="flex items-center gap-2 ml-auto">
          <button type="button" id="quickFeeCancelBtn" class="px-3 py-2 text-sm text-slate-600 cursor-pointer">Batal</button>
          <button type="submit" id="quickFeeSaveBtn" class="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium cursor-pointer">Simpan</button>
        </div>
      </div>
    </form>
  `;
  document.body.appendChild(quickFeeModal);

  let activeCategory = CATEGORY_ISP;
  let activeRecords = [];
  let activeRecordId = '__new__';

  const quickFeeForm = document.getElementById('quickFeeForm');
  const quickFeeTitle = document.getElementById('quickFeeTitle');
  const quickFeeSubtitle = document.getElementById('quickFeeSubtitle');
  const quickFeeSelectWrap = document.getElementById('quickFeeSelectWrap');
  const quickFeeRecordSelect = document.getElementById('quickFeeRecordSelect');
  const quickFeeLabelInput = document.getElementById('quickFeeLabelInput');
  const quickFeeAmountInput = document.getElementById('quickFeeAmountInput');
  const quickFeeDeleteBtn = document.getElementById('quickFeeDeleteBtn');
  const quickFeeSaveBtn = document.getElementById('quickFeeSaveBtn');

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

  function applySelectedRecordToForm(recordId) {
    activeRecordId = recordId;
    const month = getSelectedMonth();
    if (recordId === '__new__') {
      quickFeeLabelInput.value = `${activeCategory} ${month}`;
      quickFeeAmountInput.value = '';
      quickFeeDeleteBtn.classList.add('hidden');
      return;
    }
    const found = activeRecords.find(r => r.id === recordId);
    if (!found) return;
    quickFeeLabelInput.value = found.title || `${activeCategory} ${month}`;
    quickFeeAmountInput.value = found.amount ?? 0;
    quickFeeDeleteBtn.classList.remove('hidden');
  }

  function openQuickFeeModal(category) {
    if (typeof state === 'undefined' || !state.isAdmin) return;
    activeCategory = category;
    const month = getSelectedMonth();
    const allExpenses = Array.isArray(state.allExpenses) ? state.allExpenses : [];
    const matcher = category === CATEGORY_ISP ? isIspExpense : isAdminFeeExpense;
    activeRecords = allExpenses.filter(e => e.billing_month === month && matcher(e));

    quickFeeTitle.textContent = `Ubah ${category}`;
    quickFeeSubtitle.textContent = `Periode ${month} • Perubahan langsung tersimpan ke kas`;

    quickFeeRecordSelect.textContent = '';
    if (activeRecords.length > 1) {
      activeRecords.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `${r.title} (${formatRpLocal(r.amount)})`;
        quickFeeRecordSelect.appendChild(opt);
      });
      const newOpt = document.createElement('option');
      newOpt.value = '__new__';
      newOpt.textContent = `+ Tambah ${category} baru`;
      quickFeeRecordSelect.appendChild(newOpt);
      quickFeeSelectWrap.classList.remove('hidden');
      applySelectedRecordToForm(activeRecords[0].id);
    } else if (activeRecords.length === 1) {
      quickFeeSelectWrap.classList.add('hidden');
      applySelectedRecordToForm(activeRecords[0].id);
    } else {
      quickFeeSelectWrap.classList.add('hidden');
      applySelectedRecordToForm('__new__');
    }

    quickFeeModal.classList.remove('hidden');
    setTimeout(() => {
      quickFeeAmountInput.focus();
      quickFeeAmountInput.select();
    }, 60);
  }

  function closeQuickFeeModal() {
    if (quickFeeModal.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    quickFeeModal.classList.add('hidden');
    activeRecords = [];
    activeRecordId = '__new__';
  }

  function syncQuickFeeAuth(isAdmin) {
    ispCard.querySelector('#editIspBtn')?.classList.toggle('hidden', !isAdmin);
    adminFeeCard.querySelector('#editAdminFeeBtn')?.classList.toggle('hidden', !isAdmin);
    if (!isAdmin) {
      closeQuickFeeModal();
    }
  }

  if (typeof sb !== 'undefined' && sb.auth) {
    sb.auth.getSession().then(({ data }) => {
      syncQuickFeeAuth(Boolean(data && data.session));
    });
    sb.auth.onAuthStateChange((_event, session) => {
      syncQuickFeeAuth(Boolean(session));
    });
  }

  ispCard.querySelector('#editIspBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openQuickFeeModal(CATEGORY_ISP);
  });
  adminFeeCard.querySelector('#editAdminFeeBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openQuickFeeModal(CATEGORY_ADMIN);
  });

  quickFeeRecordSelect.addEventListener('change', (e) => {
    applySelectedRecordToForm(e.target.value);
  });
  document.getElementById('quickFeeCancelBtn').addEventListener('click', closeQuickFeeModal);
  quickFeeModal.addEventListener('click', (e) => {
    if (e.target === quickFeeModal) closeQuickFeeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !quickFeeModal.classList.contains('hidden')) {
      closeQuickFeeModal();
    }
  });

  quickFeeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = quickFeeLabelInput.value.trim();
    const amount = Math.round(Number(quickFeeAmountInput.value));
    if (!title) return alert('Keterangan wajib diisi.');
    if (!Number.isFinite(amount) || amount < 0) return alert('Nominal harus berupa angka 0 atau lebih.');

    quickFeeSaveBtn.disabled = true;
    quickFeeSaveBtn.textContent = 'Menyimpan...';
    try {
      const month = getSelectedMonth();
      const { error } = activeRecordId === '__new__'
        ? await sb.from('expenses').insert([{
            category: activeCategory,
            title,
            amount,
            billing_month: month
          }])
        : await sb.from('expenses')
            .update({ title, amount })
            .eq('id', activeRecordId);

      if (error) throw error;
      closeQuickFeeModal();
      if (typeof showToast === 'function') {
        showToast(`${activeCategory} berhasil diperbarui!`);
      }
      if (typeof loadData === 'function') await loadData();
    } catch (err) {
      alert('Gagal menyimpan: ' + err.message);
    } finally {
      quickFeeSaveBtn.disabled = false;
      quickFeeSaveBtn.textContent = 'Simpan';
    }
  });

  quickFeeDeleteBtn.addEventListener('click', async () => {
    if (activeRecordId === '__new__') return;
    if (!confirm(`Hapus catatan ${activeCategory} ini dari bulan ${getSelectedMonth()}?`)) return;

    quickFeeDeleteBtn.disabled = true;
    try {
      const { error } = await sb.from('expenses').delete().eq('id', activeRecordId);
      if (error) throw error;
      closeQuickFeeModal();
      if (typeof showToast === 'function') {
        showToast(`Catatan ${activeCategory} dihapus`);
      }
      if (typeof loadData === 'function') await loadData();
    } catch (err) {
      alert('Gagal menghapus: ' + err.message);
    } finally {
      quickFeeDeleteBtn.disabled = false;
    }
  });

  // === 6. ANIMASI ANGKA COUNT-UP RINGAN ===
  const counterState = new WeakMap();

  function setMoneyAnimated(el, value) {
    if (!el) return;
    const target = Number(value) || 0;
    const targetText = formatRpLocal(target);
    let st = counterState.get(el);
    if (!st) {
      st = { current: 0, target: 0, rafId: null };
      counterState.set(el, st);
    }
    if (st.rafId) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
    }

    if (st.current === 0 && !st.rafId && el.textContent) {
      const digits = String(el.textContent).replace(/[^\d]/g, '');
      const parsed = digits ? Number(digits) : 0;
      if (parsed > 0) {
        st.current = /[-\u2212]/.test(el.textContent) ? -parsed : parsed;
      }
    }

    const from = st.current;
    st.target = target;

    if (
      reducedMotionQuery.matches ||
      document.body.classList.contains('sk-loading') ||
      el.offsetParent === null ||
      from === target
    ) {
      st.current = target;
      el.textContent = targetText;
      return;
    }

    const duration = 680;
    const start = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      if (progress >= 1) {
        st.current = target;
        st.rafId = null;
        el.textContent = targetText;
        return;
      }
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = Math.round(from + (target - from) * eased);
      st.current = val;
      el.textContent = formatRpLocal(val);
      st.rafId = requestAnimationFrame(step);
    }

    st.rafId = requestAnimationFrame(step);
  }

  // === 7. HITUNG & RENDER KARTU + GRAFIK 4 BATANG ===
  function applyIspSplit() {
    const selectedMonth = getSelectedMonth();
    const allPayments = (typeof state !== 'undefined' && Array.isArray(state.allPayments)) ? state.allPayments : [];
    const allExpenses = (typeof state !== 'undefined' && Array.isArray(state.allExpenses)) ? state.allExpenses : [];

    const monthExpenses = allExpenses.filter(e => e.billing_month === selectedMonth);
    const ispExpenses = monthExpenses.filter(isIspExpense);
    const adminExpenses = monthExpenses.filter(isAdminFeeExpense);
    const otherExpenses = monthExpenses.filter(e => !isIspExpense(e) && !isAdminFeeExpense(e));

    const ispTotal = ispExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const adminTotal = adminExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const otherTotal = otherExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    // 1. Tagihan ISP
    setMoneyAnimated(statIspEl, ispTotal);
    statIspNoteEl.textContent = ispExpenses.length > 0
      ? (ispExpenses.length === 1 ? (ispExpenses[0].title || '1 transaksi tercatat') : `${ispExpenses.length} transaksi tercatat`)
      : 'Belum dicatat bulan ini';

    // 2. Biaya Admin
    setMoneyAnimated(statAdminFeeEl, adminTotal);
    statAdminFeeNoteEl.textContent = adminExpenses.length > 0
      ? (adminExpenses.length === 1 ? (adminExpenses[0].title || '1 transaksi tercatat') : `${adminExpenses.length} transaksi tercatat`)
      : 'Belum dicatat bulan ini';

    // 5. Pengeluaran (selain Tagihan ISP & Biaya Admin)
    expenseEl.textContent = formatRpLocal(otherTotal);
    if (expenseNoteEl) {
      expenseNoteEl.textContent = otherExpenses.length > 0
        ? `${otherExpenses.length} item (alat, perawatan, dll.)`
        : 'Perawatan, alat & lainnya';
    }

    // Perbarui grafik arus kas 6 bulan menjadi 4 batang
    try {
      if (typeof cashflowChart !== 'undefined' && cashflowChart) {
        const [yr, mo] = selectedMonth.split('-').map(Number);
        const months = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(yr, (mo - 1) - i, 1);
          months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        }

        const incomeSeries = months.map(key =>
          allPayments.filter(p => p.billing_month === key).reduce((s, p) => s + (Number(p.amount) || 0), 0)
        );
        const ispSeries = months.map(key =>
          allExpenses
            .filter(e => e.billing_month === key && isIspExpense(e))
            .reduce((s, e) => s + (Number(e.amount) || 0), 0)
        );
        const adminSeries = months.map(key =>
          allExpenses
            .filter(e => e.billing_month === key && isAdminFeeExpense(e))
            .reduce((s, e) => s + (Number(e.amount) || 0), 0)
        );
        const otherSeries = months.map(key =>
          allExpenses
            .filter(e => e.billing_month === key && !isIspExpense(e) && !isAdminFeeExpense(e))
            .reduce((s, e) => s + (Number(e.amount) || 0), 0)
        );

        const isDark = document.body.classList.contains('theme-dark');
        const chartText = isDark ? '#cbd5e1' : '#64748b';
        const chartGrid = isDark ? 'rgba(148, 163, 184, 0.15)' : 'rgba(15, 23, 42, 0.08)';

        cashflowChart.data.datasets = [
          { label: 'Pemasukan', data: incomeSeries, backgroundColor: '#10b981', borderRadius: 5 },
          { label: 'Tagihan ISP', data: ispSeries, backgroundColor: '#6366f1', borderRadius: 5 },
          { label: 'Biaya Admin', data: adminSeries, backgroundColor: '#14b8a6', borderRadius: 5 },
          { label: 'Pengeluaran', data: otherSeries, backgroundColor: '#f43f5e', borderRadius: 5 }
        ];

        cashflowChart.options.scales = cashflowChart.options.scales || {};
        cashflowChart.options.scales.x = cashflowChart.options.scales.x || {};
        cashflowChart.options.scales.y = cashflowChart.options.scales.y || {};
        cashflowChart.options.scales.x.ticks = { ...(cashflowChart.options.scales.x.ticks || {}), color: chartText };
        cashflowChart.options.scales.y.ticks = {
          ...(cashflowChart.options.scales.y.ticks || {}),
          color: chartText,
          callback: (val) => 'Rp ' + (val / 1000) + 'rb'
        };
        cashflowChart.options.scales.x.grid = { ...(cashflowChart.options.scales.x.grid || {}), color: chartGrid };
        cashflowChart.options.scales.y.grid = { ...(cashflowChart.options.scales.y.grid || {}), color: chartGrid };
        cashflowChart.options.plugins = cashflowChart.options.plugins || {};
        cashflowChart.options.plugins.legend = {
          position: 'bottom',
          labels: { color: chartText }
        };
        cashflowChart.options.plugins.tooltip = {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatRpLocal(ctx.parsed.y || 0)}`
          }
        };

        cashflowChart.update('none');
      }
    } catch (_e) {}

    enforceCardOrder();
  }

  // Bungkus renderStatsAndChart tanpa mengubah app.js
  if (typeof window.renderStatsAndChart === 'function') {
    const origRenderStats = window.renderStatsAndChart;
    window.renderStatsAndChart = function (...args) {
      const result = origRenderStats.apply(this, args);
      applyIspSplit();
      return result;
    };
  }

  // === 8. SINKRONKAN SELESAINYA SKELETON LOADING ===
  let wasLoading = document.body.classList.contains('sk-loading');
  const bodyObserver = new MutationObserver(() => {
    const isLoading = document.body.classList.contains('sk-loading');
    if (isLoading) {
      wasLoading = true;
      return;
    }
    if (wasLoading && !isLoading) {
      wasLoading = false;
      [statIspEl, statIspNoteEl, statAdminFeeEl, statAdminFeeNoteEl].forEach(el => {
        el?.classList.remove('isp-sk-text');
      });
      [statIspEl, statAdminFeeEl].forEach(el => {
        const st = counterState.get(el);
        if (st && st.target > 0) {
          st.current = 0;
          setMoneyAnimated(el, st.target);
        }
      });
    }
  });
  bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  applyIspSplit();
})();
