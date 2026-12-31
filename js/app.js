const sb = window.supabase.createClient(
  window.APP_CONFIG.supabaseUrl,
  window.APP_CONFIG.supabaseAnonKey
);

function getLocalMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const toNum = (v) => Number(v) || 0;
const isIspExp = (e) => String(e?.category || '').trim().toLowerCase() === 'tagihan isp';
const isAdminExp = (e) => String(e?.category || '').trim().toLowerCase() === 'biaya admin';
const PROOF_BUCKET = 'bukti-bayar';
const STORAGE_REMOVE_CHUNK_SIZE = 100;

function notifyUser(message, isError = false) {
  if (isError) {
    console.error('[Keuangan WiFi-05]', message);
  }
  if (typeof showToast === 'function') {
    showToast(message);
  }
}

function askConfirm(message, options = {}) {
  const {
    title = 'Konfirmasi Tindakan',
    confirmText = 'Ya, Hapus',
    cancelText = 'Batal'
  } = options;

  return new Promise((resolve) => {
    const isDark = document.body.classList.contains('theme-dark');
    let settled = false;

    // Lapisan overlay penuh layar
    const overlay = document.createElement('div');
    overlay.className = 'no-print fixed inset-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1px]';
    overlay.style.zIndex = '100';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', title);

    // Kotak kartu dialog
    const card = document.createElement('div');
    card.className = [
      'w-full max-w-sm rounded-xl border shadow-xl p-5 space-y-4',
      isDark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
    ].join(' ');

    const heading = document.createElement('h3');
    heading.className = 'text-base font-bold';
    heading.textContent = title;

    const body = document.createElement('p');
    body.className = isDark ? 'text-sm text-slate-300 leading-relaxed' : 'text-sm text-slate-600 leading-relaxed';
    body.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-end gap-2 pt-1';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = [
      'px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
      isDark ? 'bg-slate-700 text-slate-100 hover:bg-slate-600' : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
    ].join(' ');
    cancelBtn.textContent = cancelText;

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'px-3.5 py-2 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-700 cursor-pointer transition-colors';
    confirmBtn.textContent = confirmText;

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    card.appendChild(heading);
    card.appendChild(body);
    card.appendChild(actions);
    overlay.appendChild(card);

    function finish(result) {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve(result);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        finish(false);
      }
    }

    cancelBtn.addEventListener('click', () => finish(false));
    confirmBtn.addEventListener('click', () => finish(true));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(false);
    });

    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);

    // Fokuskan tombol Batal secara bawaan agar tidak terhapus akibat tekan Enter tak sengaja
    cancelBtn.focus();
  });
}

function extractProofPath(proofUrl) {
  if (!proofUrl || typeof proofUrl !== 'string') return null;

  const trimmed = proofUrl.trim();
  if (!trimmed) return null;

  const escapedBucket = PROOF_BUCKET.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const storageRegex = new RegExp(
    `\\/storage\\/v1\\/object\\/(?:public|sign|authenticated)\\/${escapedBucket}\\/([^?#]+)`
  );
  const match = trimmed.match(storageRegex);

  let rawPath = '';
  if (match && match[1]) {
    rawPath = match[1];
  } else if (!trimmed.includes('://')) {
    // Mendukung format path relatif apabila sewaktu-waktu tidak disimpan sebagai URL penuh
    rawPath = trimmed.split(/[?#]/)[0].replace(/^\/+/, '');
    if (rawPath.startsWith(`${PROOF_BUCKET}/`)) {
      rawPath = rawPath.slice(PROOF_BUCKET.length + 1);
    }
  } else {
    return null;
  }

  const cleanPath = rawPath.replace(/^\/+/, '');
  if (!cleanPath) return null;

  try {
    return decodeURIComponent(cleanPath);
  } catch {
    return cleanPath;
  }
}

async function removeProofFiles(proofUrls) {
  const uniquePaths = [...new Set((proofUrls || []).map(extractProofPath).filter(Boolean))];
  if (!uniquePaths.length) {
    return { removed: 0, failed: 0 };
  }

  if (typeof sb === 'undefined' || !sb?.storage) {
    return {
      removed: 0,
      failed: uniquePaths.length,
      error: new Error('Klien Supabase (sb) belum tersedia.')
    };
  }

  let removed = 0;
  let failed = 0;
  let lastError = null;

  for (let i = 0; i < uniquePaths.length; i += STORAGE_REMOVE_CHUNK_SIZE) {
    const chunk = uniquePaths.slice(i, i + STORAGE_REMOVE_CHUNK_SIZE);
    try {
      const { error } = await sb.storage.from(PROOF_BUCKET).remove(chunk);
      if (error) {
        failed += chunk.length;
        lastError = error;
        console.warn('Gagal menghapus file bukti di Storage:', error);
      } else {
        removed += chunk.length;
      }
    } catch (err) {
      failed += chunk.length;
      lastError = err;
      console.warn('Terjadi kendala saat menghubungi Storage:', err);
    }
  }

  return lastError ? { removed, failed, error: lastError } : { removed, failed };
}

const state = {
  isAdmin: false,
  selectedMonth: getLocalMonth(),
  members: [],
  allPayments: [],
  allExpenses: [],
  settings: {
    group_name: 'Kas WiFi Kelompok',
    isp_name: 'ISP Kelompok',
    due_day: 10,
    payment_info: 'Belum diatur.'
  },
  searchQuery: '',
  filterStatus: 'all',
  showInactive: false
};

let cashflowChart = null;
let lastChartDark = null;
let toastTimer = null;
let hasLoadedOnce = false;

// === UTILITAS ===
const formatRp = (num) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0
}).format(num || 0);

const escapeHtml = (str = '') => String(str).replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('toast-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast-show'), 2800);
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function updateAdminUI() {
  document.getElementById('authBtn').textContent = state.isAdmin ? 'Logout Admin' : 'Login Admin';
  document.querySelectorAll('.admin-only').forEach(el => {
    if (el.tagName === 'LABEL') {
      el.classList.toggle('hidden', !state.isAdmin);
      el.classList.toggle('flex', state.isAdmin);
    } else {
      el.classList.toggle('hidden', !state.isAdmin);
    }
  });
}

// === AMBIL & RENDER DATA ===
async function loadData() {
  const [mRes, pRes, eRes, sRes] = await Promise.all([
    sb.from('members').select('*').order('name'),
    sb.from('payments').select('*'),
    sb.from('expenses').select('*').order('created_at', { ascending: false }),
    sb.from('app_settings').select('*').eq('id', 1).maybeSingle()
  ]);

  const firstErr = mRes.error || pRes.error || eRes.error || sRes.error;
  if (firstErr) {
    console.error('Gagal memuat data:', firstErr);
    if (hasLoadedOnce) showToast('Gagal memuat data terbaru. Periksa koneksi.');
    throw firstErr;
  }

  state.members = mRes.data || [];
  state.allPayments = pRes.data || [];
  state.allExpenses = eRes.data || [];
  if (sRes.data) {
    state.settings = sRes.data;
    window.dispatchEvent(new CustomEvent('kas:settings-loaded', { detail: sRes.data }));
  }

  hasLoadedOnce = true;
  renderAll();
}

function renderAll() {
  renderHeaderAndSettings();
  renderStatsAndChart();
  renderMembersTable();
  renderExpensesList();
  updateAdminUI();
}

function renderHeaderAndSettings() {
  const s = state.settings;
  document.title = s.group_name;
  document.getElementById('appTitle').textContent = s.group_name;
  const topBarTitle = document.getElementById('topBarTitle');
  if (topBarTitle) topBarTitle.textContent = s.group_name;
  document.getElementById('appSubtitle').textContent = `${s.isp_name} • Jatuh tempo tiap tanggal ${s.due_day}`;

  document.getElementById('infoGroupName').textContent = s.group_name;
  document.getElementById('infoIspName').textContent = s.isp_name;
  document.getElementById('infoDueDay').textContent = `Tanggal ${s.due_day} setiap bulan`;
  document.getElementById('infoPaymentText').textContent = s.payment_info;

  document.getElementById('setGroupName').value = s.group_name;
  document.getElementById('setIspName').value = s.isp_name;
  document.getElementById('setDueDay').value = s.due_day;
  document.getElementById('setPaymentInfo').value = s.payment_info;
}

function renderStatsAndChart() {
  const activeMembers = state.members.filter(m => m.is_active);
  const monthPayments = state.allPayments.filter(p => p.billing_month === state.selectedMonth);
  const monthExpenses = state.allExpenses.filter(e => e.billing_month === state.selectedMonth);

  const totalTarget = activeMembers.reduce((sum, m) => sum + toNum(m.monthly_fee), 0);
  const totalCollected = monthPayments.reduce((sum, p) => sum + toNum(p.amount), 0);
  const otherMonthExp = monthExpenses
    .filter(e => !isIspExp(e) && !isAdminExp(e))
    .reduce((sum, e) => sum + toNum(e.amount), 0);
  const totalAllIn = state.allPayments.reduce((sum, p) => sum + toNum(p.amount), 0);
  const totalAllOut = state.allExpenses.reduce((sum, e) => sum + toNum(e.amount), 0);

  const activePaidCount = activeMembers.filter(m =>
    monthPayments.some(p => p.member_id === m.id)
  ).length;

  document.getElementById('statCollected').textContent = formatRp(totalCollected);
  document.getElementById('statTarget').textContent = `Target: ${formatRp(totalTarget)}`;
  document.getElementById('statUnpaid').textContent = formatRp(Math.max(0, totalTarget - totalCollected));
  document.getElementById('statCount').textContent = `${activePaidCount} dari ${activeMembers.length} anggota aktif lunas`;
  document.getElementById('statExpense').textContent = formatRp(otherMonthExp);
  document.getElementById('statBalance').textContent = formatRp(totalAllIn - totalAllOut);

  // Hitung 6 bulan terakhir dalam satu lintasan
  const [yr, mo] = state.selectedMonth.split('-').map(Number);
  const months = [];
  const bucket = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date(yr, (mo - 1) - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    months.push({ key, label });
    bucket[key] = { income: 0, isp: 0, admin: 0, other: 0 };
  }

  state.allPayments.forEach(p => {
    if (bucket[p.billing_month]) bucket[p.billing_month].income += toNum(p.amount);
  });
  state.allExpenses.forEach(e => {
    const b = bucket[e.billing_month];
    if (!b) return;
    if (isIspExp(e)) b.isp += toNum(e.amount);
    else if (isAdminExp(e)) b.admin += toNum(e.amount);
    else b.other += toNum(e.amount);
  });

  const canvas = document.getElementById('cashflowChart');
  if (!canvas) return;

  const isDark = document.body.classList.contains('theme-dark');
  const chartText = isDark ? '#cbd5e1' : '#64748b';
  const chartGrid = isDark ? 'rgba(148, 163, 184, 0.15)' : 'rgba(15, 23, 42, 0.08)';
  const labels = months.map(m => m.label);
  const datasets = [
    { label: 'Pemasukan', data: months.map(m => bucket[m.key].income), backgroundColor: '#10b981', borderRadius: 5 },
    { label: 'Tagihan ISP', data: months.map(m => bucket[m.key].isp), backgroundColor: '#6366f1', borderRadius: 5 },
    { label: 'Biaya Admin', data: months.map(m => bucket[m.key].admin), backgroundColor: '#14b8a6', borderRadius: 5 },
    { label: 'Pengeluaran', data: months.map(m => bucket[m.key].other), backgroundColor: '#f43f5e', borderRadius: 5 }
  ];

  let isRebuild = false;
  if (cashflowChart) {
    if (cashflowChart.canvas === canvas && lastChartDark === isDark) {
      try {
        cashflowChart.data.labels = labels;
        cashflowChart.data.datasets = datasets;
        cashflowChart.update();
        return;
      } catch (err) {
        console.warn('Update grafik gagal, membangun ulang:', err);
      }
    }
    isRebuild = true;
    try { cashflowChart.destroy(); } catch {}
    cashflowChart = null;
  }

  try {
    cashflowChart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...(isRebuild ? { animation: false } : {}),
        plugins: {
          legend: { position: 'bottom', labels: { color: chartText } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatRp(ctx.parsed.y || 0)}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: chartText },
            grid: { color: chartGrid }
          },
          y: {
            beginAtZero: true,
            ticks: { color: chartText, callback: (val) => 'Rp ' + (val / 1000) + 'rb' },
            grid: { color: chartGrid }
          }
        }
      }
    });
    lastChartDark = isDark;
  } catch (err) {
    console.error('Gagal membuat grafik:', err);
  }
}

function renderMembersTable() {
  const monthPayments = state.allPayments.filter(p => p.billing_month === state.selectedMonth);
  const query = state.searchQuery.toLowerCase();

  const filtered = state.members.filter(m => {
    if (!state.showInactive && !m.is_active) return false;
    if (query && !m.name.toLowerCase().includes(query)) return false;
    const isPaid = monthPayments.some(p => p.member_id === m.id);
    if (state.filterStatus === 'paid' && !isPaid) return false;
    if (state.filterStatus === 'unpaid' && isPaid) return false;
    return true;
  });

  const tbody = document.getElementById('memberTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400">Tidak ada data anggota yang sesuai.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(m => {
    const payment = monthPayments.find(p => p.member_id === m.id);
    const isPaid = Boolean(payment);
    const cleanPhone = (m.phone || '').replace(/\D/g, '').replace(/^0/, '62');
    const qrisLine = /^https?:\/\//i.test(state.settings.qris_url || '')
      ? `\n\nScan/Unduh QRIS: ${state.settings.qris_url}`
      : '';
    const waMsg = encodeURIComponent(
      `Halo ${m.name}, pengingat iuran ${state.settings.group_name} periode ${state.selectedMonth} sebesar ${formatRp(m.monthly_fee)} (jatuh tempo tgl ${state.settings.due_day}).\n\nInfo bayar:\n${state.settings.payment_info}${qrisLine}`
    );

    const statusBadge = isPaid
      ? '<span class="bg-emerald-100 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-full">Lunas</span>'
      : '<span class="bg-amber-100 text-amber-700 text-xs font-semibold px-2.5 py-1 rounded-full">Belum Bayar</span>';

    const inactiveTag = !m.is_active
      ? '<span class="ml-1.5 text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">Nonaktif</span>'
      : '';

    const proofBtn = payment?.proof_url
      ? `<button onclick="openProofModal('${payment.id}')" class="text-xs text-blue-600 hover:underline ml-2">Lihat Bukti</button>`
      : '';

    const methodInfo = isPaid
      ? `<div class="text-xs text-slate-700">${escapeHtml(payment.payment_method || 'Tunai')}${proofBtn}</div>
         ${payment.notes ? `<div class="text-[11px] text-slate-400">${escapeHtml(payment.notes)}</div>` : ''}`
      : '<span class="text-xs text-slate-400">-</span>';

    return `
      <tr class="hover:bg-slate-50 ${m.is_active ? '' : 'opacity-60'}">
        <td class="px-4 py-3 font-medium">${escapeHtml(m.name)}${inactiveTag}</td>
        <td class="px-4 py-3">${formatRp(m.monthly_fee)}</td>
        <td class="px-4 py-3">${statusBadge}</td>
        <td class="px-4 py-3">${methodInfo}</td>
        <td class="px-4 py-3 text-right admin-only ${state.isAdmin ? '' : 'hidden'} no-print whitespace-nowrap space-x-1.5">
          ${(!isPaid && cleanPhone) ? `<a href="https://wa.me/${cleanPhone}?text=${waMsg}" target="_blank" rel="noopener noreferrer" class="text-xs text-emerald-600 font-medium hover:underline">WA</a>` : ''}
          ${isPaid
            ? `<button onclick="cancelPayment('${payment.id}')" class="text-xs bg-slate-200 px-2.5 py-1 rounded hover:bg-slate-300">Batal</button>`
            : `<button onclick="openPayModal('${m.id}')" class="text-xs bg-emerald-600 text-white px-2.5 py-1 rounded hover:bg-emerald-700">Bayar</button>`}
          <button onclick="openEditMemberModal('${m.id}')" class="text-xs text-blue-600 hover:underline">Edit</button>
          <button onclick="deleteMember('${m.id}')" class="text-xs text-rose-600 hover:underline">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderExpensesList() {
  const monthExpenses = state.allExpenses.filter(e => e.billing_month === state.selectedMonth);
  const total = monthExpenses.reduce((s, e) => s + toNum(e.amount), 0);
  document.getElementById('expenseMonthTotal').textContent = formatRp(total);

  const list = document.getElementById('expenseList');
  if (monthExpenses.length === 0) {
    list.innerHTML = '<li class="px-4 py-8 text-center text-slate-400">Belum ada pengeluaran di bulan ini.</li>';
    return;
  }

  list.innerHTML = monthExpenses.map(e => `
    <li class="px-4 py-3.5 flex items-center justify-between gap-4">
      <div>
        <span class="text-[11px] uppercase font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded mr-2">
          ${escapeHtml(e.category || 'Lainnya')}
        </span>
        <span class="font-medium text-slate-800">${escapeHtml(e.title)}</span>
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="font-semibold text-rose-600">- ${formatRp(e.amount)}</span>
        <button onclick="deleteExpense('${e.id}')" class="admin-only ${state.isAdmin ? '' : 'hidden'} no-print text-xs text-slate-400 hover:text-rose-600">
          Hapus
        </button>
      </div>
    </li>
  `).join('');
}

// === AKSI MODAL & DATABASE ===
function openAddMemberModal() {
  document.getElementById('memberModalTitle').textContent = 'Tambah Anggota';
  document.getElementById('memberForm').reset();
  document.getElementById('memberId').value = '';
  document.getElementById('memberFee').value = 50000;
  document.getElementById('memberActiveWrap').classList.add('hidden');
  document.getElementById('memberActiveWrap').classList.remove('flex');
  openModal('memberModal');
}

function openEditMemberModal(memberId) {
  const m = state.members.find(x => x.id === memberId);
  if (!m) return;
  document.getElementById('memberModalTitle').textContent = 'Edit Anggota';
  document.getElementById('memberId').value = m.id;
  document.getElementById('memberName').value = m.name;
  document.getElementById('memberPhone').value = m.phone || '';
  document.getElementById('memberFee').value = m.monthly_fee;
  document.getElementById('memberActive').checked = m.is_active;
  document.getElementById('memberActiveWrap').classList.remove('hidden');
  document.getElementById('memberActiveWrap').classList.add('flex');
  openModal('memberModal');
}

function openPayModal(memberId) {
  const m = state.members.find(x => x.id === memberId);
  if (!m) return;
  document.getElementById('payForm').reset();
  document.getElementById('payMemberId').value = m.id;
  document.getElementById('payMemberName').textContent = `${m.name} • Periode ${state.selectedMonth}`;
  document.getElementById('payAmount').value = m.monthly_fee;
  openModal('payModal');
}

function openProofModal(paymentId) {
  const p = state.allPayments.find(x => x.id === paymentId);
  if (!p || !p.proof_url) return;
  const m = state.members.find(x => x.id === p.member_id);
  document.getElementById('proofCaption').textContent = `Bukti Bayar • ${m ? m.name : ''} (${p.billing_month})`;
  document.getElementById('proofImage').src = p.proof_url;
  openModal('proofModal');
}

async function cancelPayment(paymentId) {
  if (!paymentId) return;

  const confirmed = await askConfirm(
    'Batalkan status lunas pembayaran ini?',
    { title: 'Batalkan Pembayaran', confirmText: 'Ya, Batalkan', cancelText: 'Kembali' }
  );
  if (!confirmed) return;

  try {
    // 1. Cari URL bukti dari state lokal; bila tidak ada di state, ambil cadangan dari DB
    const cachedPayment = (typeof state !== 'undefined' && Array.isArray(state.allPayments))
      ? state.allPayments.find((x) => x.id === paymentId)
      : undefined;

    let proofUrl = cachedPayment ? (cachedPayment.proof_url || null) : null;
    if (!cachedPayment) {
      const { data: existingPayment, error: fetchErr } = await sb
        .from('payments')
        .select('proof_url')
        .eq('id', paymentId)
        .maybeSingle();

      if (fetchErr) {
        console.warn('Gagal mengambil data bukti sebelum pembatalan:', fetchErr);
      } else {
        proofUrl = existingPayment?.proof_url || null;
      }
    }

    // 2. Hapus catatan pembayaran di database terlebih dahulu
    const { error: deleteErr } = await sb.from('payments').delete().eq('id', paymentId);
    if (deleteErr) {
      notifyUser('Gagal membatalkan: ' + deleteErr.message, true);
      return;
    }

    // 3. Bersihkan file bukti di Storage setelah catatan DB dipastikan terhapus
    const { failed } = await removeProofFiles([proofUrl]);
    if (failed > 0) {
      notifyUser(
        'Pembayaran dibatalkan, namun file bukti gagal dihapus dari Storage.',
        true
      );
    } else {
      notifyUser('Pembayaran dibatalkan');
    }

    if (typeof loadData === 'function') {
      await loadData();
    }
  } catch (err) {
    notifyUser('Gagal membatalkan pembayaran: ' + (err?.message || 'Terjadi kesalahan.'), true);
  }
}

async function deleteMember(memberId) {
  if (!memberId) return;

  const confirmed = await askConfirm(
    'Hapus permanen anggota beserta riwayat pembayarannya? Jika hanya berhenti sementara, pilih Edit lalu nonaktifkan.',
    { title: 'Hapus Permanen Anggota', confirmText: 'Hapus Anggota', cancelText: 'Batal' }
  );
  if (!confirmed) return;

  try {
    // 1. Ambil seluruh URL bukti milik anggota langsung dari database sebelum data dihapus
    const { data: memberPayments, error: fetchPayErr } = await sb
      .from('payments')
      .select('proof_url')
      .eq('member_id', memberId);

    if (fetchPayErr) {
      notifyUser('Gagal memeriksa bukti bayar anggota: ' + fetchPayErr.message, true);
      return;
    }

    const proofUrls = (memberPayments || []).map((p) => p.proof_url).filter(Boolean);

    // 2. Hapus data anggota di database terlebih dahulu
    const { error: deleteErr } = await sb.from('members').delete().eq('id', memberId);
    if (deleteErr) {
      notifyUser('Gagal menghapus: ' + deleteErr.message, true);
      return;
    }

    // 3. Baru hapus seluruh file bukti terkait di Storage dalam satu proses batch
    const { failed } = await removeProofFiles(proofUrls);
    if (failed > 0) {
      notifyUser(
        `Anggota dihapus, namun ${failed} file bukti gagal dibersihkan dari Storage.`,
        true
      );
    } else {
      notifyUser('Anggota dihapus');
    }

    if (typeof loadData === 'function') {
      await loadData();
    }
  } catch (err) {
    notifyUser('Gagal menghapus anggota: ' + (err?.message || 'Terjadi kesalahan.'), true);
  }
}

async function deleteExpense(expenseId) {
  if (!confirm('Hapus catatan pengeluaran ini?')) return;
  const { error } = await sb.from('expenses').delete().eq('id', expenseId);
  if (error) return alert('Gagal menghapus: ' + error.message);
  showToast('Pengeluaran dihapus');
  loadData();
}

// === REKAP WA & EKSPOR CSV ===
function copyWhatsAppRecap() {
  const activeMembers = state.members.filter(m => m.is_active);
  const monthPayments = state.allPayments.filter(p => p.billing_month === state.selectedMonth);
  const monthExpenses = state.allExpenses.filter(e => e.billing_month === state.selectedMonth);

  const paidList = [];
  const unpaidList = [];

  activeMembers.forEach(m => {
    const p = monthPayments.find(x => x.member_id === m.id);
    if (p) paidList.push(`- ${m.name} (${formatRp(p.amount)})`);
    else unpaidList.push(`- ${m.name} (${formatRp(m.monthly_fee)})`);
  });

  const collected = monthPayments.reduce((s, p) => s + toNum(p.amount), 0);
  const ispMonth = monthExpenses.filter(isIspExp).reduce((s, e) => s + toNum(e.amount), 0);
  const adminMonth = monthExpenses.filter(isAdminExp).reduce((s, e) => s + toNum(e.amount), 0);
  const otherExpMonth = monthExpenses
    .filter(e => !isIspExp(e) && !isAdminExp(e))
    .reduce((s, e) => s + toNum(e.amount), 0);
  const balance = state.allPayments.reduce((s, p) => s + toNum(p.amount), 0)
    - state.allExpenses.reduce((s, e) => s + toNum(e.amount), 0);

  const text = [
    `*REKAP ${state.settings.group_name.toUpperCase()}*`,
    `Periode: ${state.selectedMonth} | Jatuh Tempo: Tgl ${state.settings.due_day}`,
    ``,
    `✅ *Sudah Lunas (${paidList.length}):*`,
    paidList.length ? paidList.join('\n') : '- Belum ada',
    ``,
    `⏳ *Belum Bayar (${unpaidList.length}):*`,
    unpaidList.length ? unpaidList.join('\n') : '- Semua lunas!',
    ``,
    `💰 *Ringkasan Kas:*`,
    `- Terkumpul Bulan Ini: ${formatRp(collected)}`,
    `- Tagihan ISP: ${formatRp(ispMonth)}`,
    `- Biaya Admin: ${formatRp(adminMonth)}`,
    `- Pengeluaran Lainnya: ${formatRp(otherExpMonth)}`,
    `- Total Saldo Kas: ${formatRp(balance)}`,
    ``,
    ...(() => {
      const lines = [];
      const payInfo = String(state.settings.payment_info || '').trim();
      if (payInfo && payInfo !== 'Belum diatur.') {
        lines.push(`💳 *Info Pembayaran:*\n${payInfo}`);
      }
      if (/^https?:\/\//i.test(state.settings.qris_url || '')) {
        lines.push(`QRIS: ${state.settings.qris_url}`);
      }
      return lines.length ? [...lines, ``] : [];
    })(),
    `Cek detail lengkap: ${window.location.href}`
  ].join('\n');

  navigator.clipboard.writeText(text)
    .then(() => showToast('Rekap WA berhasil disalin!'))
    .catch(() => alert('Gagal menyalin otomatis. Pastikan halaman dibuka lewat HTTPS.'));
}

function exportCsv() {
  const activeMembers = state.members.filter(m => m.is_active);
  const monthPayments = state.allPayments.filter(p => p.billing_month === state.selectedMonth);

  const rows = [['Nama', 'Iuran Bulanan', 'Status', 'Nominal Dibayar', 'Metode', 'Tanggal Bayar', 'Catatan']];
  activeMembers.forEach(m => {
    const p = monthPayments.find(x => x.member_id === m.id);
    rows.push([
      m.name,
      m.monthly_fee,
      p ? 'Lunas' : 'Belum Bayar',
      p ? p.amount : 0,
      p ? (p.payment_method || '') : '',
      p ? new Date(p.paid_at).toLocaleDateString('id-ID') : '',
      p ? (p.notes || '') : ''
    ]);
  });

  const csvCell = (val) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };

  const csvContent = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-wifi-${state.selectedMonth}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('File CSV berhasil diunduh');
}

// === EVENT LISTENERS ===
document.getElementById('monthPicker').value = state.selectedMonth;
document.getElementById('monthPicker').addEventListener('change', (e) => {
  if (!/^\d{4}-\d{2}$/.test(e.target.value || '')) {
    e.target.value = state.selectedMonth;
    return;
  }
  state.selectedMonth = e.target.value;
  renderAll();
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.remove('hidden');
  });
});

document.getElementById('searchMember').addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderMembersTable();
});

document.getElementById('filterStatus').addEventListener('change', (e) => {
  state.filterStatus = e.target.value;
  renderMembersTable();
});

document.getElementById('showInactiveToggle').addEventListener('change', (e) => {
  state.showInactive = e.target.checked;
  renderMembersTable();
});

document.getElementById('authBtn').addEventListener('click', async () => {
  if (state.isAdmin) {
    await sb.auth.signOut();
    showToast('Berhasil logout');
  } else {
    openModal('loginModal');
  }
});

document.getElementById('openAddMemberBtn').addEventListener('click', openAddMemberModal);
document.getElementById('openAddExpenseBtn').addEventListener('click', () => openModal('expenseModal'));
document.getElementById('copyWaBtn').addEventListener('click', copyWhatsAppRecap);
document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
document.getElementById('printBtn').addEventListener('click', () => window.print());

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({
    email: document.getElementById('loginEmail').value,
    password: document.getElementById('loginPassword').value
  });
  if (error) return alert('Login gagal: ' + error.message);
  closeModal('loginModal');
  e.target.reset();
  showToast('Login admin berhasil');
});

document.getElementById('memberForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('memberId').value;
  const name = document.getElementById('memberName').value.trim();
  const monthlyFee = Math.round(Number(document.getElementById('memberFee').value));
  if (!name) return alert('Nama anggota wajib diisi.');
  if (!Number.isFinite(monthlyFee) || monthlyFee < 0) {
    return alert('Iuran bulanan harus berupa angka 0 atau lebih.');
  }

  const payload = {
    name,
    phone: document.getElementById('memberPhone').value.trim(),
    monthly_fee: monthlyFee,
    is_active: id ? document.getElementById('memberActive').checked : true
  };

  const { error } = id
    ? await sb.from('members').update(payload).eq('id', id)
    : await sb.from('members').insert([payload]);

  if (error) return alert('Gagal menyimpan anggota: ' + error.message);
  closeModal('memberModal');
  showToast(id ? 'Data anggota diperbarui' : 'Anggota ditambahkan');
  loadData();
});

document.getElementById('payForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('paySubmitBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Menyimpan...';

  try {
    const memberId = document.getElementById('payMemberId').value;
    const file = document.getElementById('payProofFile').files[0];
    let proofUrl = null;

    if (file) {
      if (!file.type.startsWith('image/')) {
        throw new Error('File bukti harus berupa gambar.');
      }
      if (file.size > 3 * 1024 * 1024) {
        throw new Error('Ukuran gambar melebihi batas 3 MB.');
      }
      const rawExt = (file.name.split('.').pop() || '').toLowerCase();
      const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'jpg';
      const filePath = `${state.selectedMonth}/${memberId}_${Date.now()}.${ext}`;
      const { error: upErr } = await sb.storage.from('bukti-bayar').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: pub } = sb.storage.from('bukti-bayar').getPublicUrl(filePath);
      proofUrl = pub.publicUrl;
    }

    const amount = Math.round(Number(document.getElementById('payAmount').value));
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('Nominal bayar harus berupa angka 0 atau lebih.');
    }

    const { error } = await sb.from('payments').insert([{
      member_id: memberId,
      billing_month: state.selectedMonth,
      amount,
      payment_method: document.getElementById('payMethod').value,
      notes: document.getElementById('payNotes').value.trim() || null,
      proof_url: proofUrl
    }]);
    if (error) throw error;

    closeModal('payModal');
    showToast('Pembayaran berhasil dicatat');
    loadData();
  } catch (err) {
    alert('Gagal menyimpan: ' + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan Lunas';
  }
});

document.getElementById('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('expenseTitle').value.trim();
  const amount = Math.round(Number(document.getElementById('expenseAmount').value));
  if (!title) return alert('Keterangan wajib diisi.');
  if (!Number.isFinite(amount) || amount < 0) {
    return alert('Nominal pengeluaran harus berupa angka 0 atau lebih.');
  }

  const { error } = await sb.from('expenses').insert([{
    category: document.getElementById('expenseCategory').value,
    title,
    amount,
    billing_month: state.selectedMonth
  }]);
  if (error) return alert('Gagal mencatat pengeluaran: ' + error.message);
  closeModal('expenseModal');
  e.target.reset();
  showToast('Pengeluaran dicatat');
  loadData();
});

document.getElementById('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await sb.from('app_settings').upsert({
    id: 1,
    group_name: document.getElementById('setGroupName').value.trim(),
    isp_name: document.getElementById('setIspName').value.trim(),
    due_day: Number(document.getElementById('setDueDay').value),
    payment_info: document.getElementById('setPaymentInfo').value.trim()
  });
  if (error) return alert('Gagal menyimpan pengaturan: ' + error.message);
  showToast('Pengaturan berhasil disimpan');
  loadData();
});

// === TUTUP MODAL DENGAN ESC & KLIK AREA LUAR ===
['loginModal', 'memberModal', 'payModal', 'expenseModal'].forEach(id => {
  const modal = document.getElementById(id);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(id);
    });
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  ['proofModal', 'loginModal', 'memberModal', 'payModal', 'expenseModal'].forEach(id => {
    const modal = document.getElementById(id);
    if (modal && !modal.classList.contains('hidden')) closeModal(id);
  });
});

// === INISIALISASI ===
sb.auth.onAuthStateChange((event, session) => {
  const prevIsAdmin = state.isAdmin;
  state.isAdmin = Boolean(session);
  if (event === 'INITIAL_SESSION' || !hasLoadedOnce) {
    updateAdminUI();
    return;
  }
  if (event === 'TOKEN_REFRESHED' || prevIsAdmin === state.isAdmin) {
    return;
  }
  renderAll();
});

sb.auth.getSession().then(({ data }) => {
  state.isAdmin = Boolean(data?.session);
  updateAdminUI();
  loadData().catch(() => {});
});
