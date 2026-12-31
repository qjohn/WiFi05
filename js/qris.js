(function () {
  const BUCKET = 'app-assets';
  const CACHE_KEY = 'kas_wifi_qris_v1';
  const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
  const ALLOWED_TYPES = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp'
  };

  // Kunci latar putih murni agar QRIS selalu terbaca di Mode Gelap
  const styleEl = document.createElement('style');
  styleEl.id = 'qris-styles';
  styleEl.textContent = `
    .qris-white-box,
    body.theme-dark .qris-white-box,
    body.theme-active .qris-white-box {
      background-color: #ffffff !important;
      border: 1px solid #cbd5e1 !important;
      border-radius: 12px;
      padding: 10px;
      display: inline-block;
    }
    #qrisZoomModal {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.78);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 90;
    }
    #qrisZoomModal.hidden {
      display: none !important;
    }
    .qris-modal-panel,
    body.theme-dark .qris-modal-panel {
      background-color: #ffffff !important;
      color: #0f172a !important;
      border-radius: 16px;
      padding: 16px;
      width: 100%;
      max-width: 420px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4);
    }
    .qris-modal-title,
    body.theme-dark .qris-modal-title {
      color: #0f172a !important;
    }
    @media print {
      #qrisZoomModal,
      #copyPaymentInfoBtn,
      #zoomQrisBtn,
      #downloadQrisBtn {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(styleEl);

  const infoNavBtn = document.querySelector('#appSidebar nav button[data-tab="info"]');
  const copyPaymentBtn = document.getElementById('copyPaymentInfoBtn');
  const infoPaymentText = document.getElementById('infoPaymentText');

  const infoQrisCard = document.getElementById('infoQrisCard');
  const infoQrisImage = document.getElementById('infoQrisImage');
  const zoomQrisBtn = document.getElementById('zoomQrisBtn');
  const downloadQrisBtn = document.getElementById('downloadQrisBtn');

  const setQrisFile = document.getElementById('setQrisFile');
  const previewWrap = document.getElementById('adminQrisPreviewWrap');
  const previewImg = document.getElementById('adminQrisPreview');
  const statusText = document.getElementById('adminQrisStatus');
  const uploadQrisBtn = document.getElementById('uploadQrisBtn');
  const removeQrisBtn = document.getElementById('removeQrisBtn');

  // Modal perbesar khusus QRIS (tetap putih bersih di semua tema)
  const zoomModal = document.createElement('div');
  zoomModal.id = 'qrisZoomModal';
  zoomModal.className = 'hidden no-print';
  zoomModal.innerHTML = `
    <div class="qris-modal-panel space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="qris-modal-title text-sm font-bold">QRIS Pembayaran</h3>
        <button type="button" id="closeQrisZoomBtn" class="text-slate-500 hover:text-slate-900 text-xl leading-none px-1 cursor-pointer">&times;</button>
      </div>
      <div class="qris-white-box w-full flex justify-center">
        <img id="qrisZoomImg" src="" alt="QRIS Pembayaran diperbesar" class="w-full max-h-[68vh] object-contain" />
      </div>
      <p class="text-[11px] text-slate-600 text-center">Pastikan nama penerima sesuai sebelum konfirmasi transfer.</p>
    </div>
  `;
  document.body.appendChild(zoomModal);

  const qrisZoomImg = document.getElementById('qrisZoomImg');
  const closeQrisZoomBtn = document.getElementById('closeQrisZoomBtn');

  let currentQris = { qris_url: '', qris_path: '' };
  let localPreviewUrl = null;

  function notify(msg) {
    if (typeof showToast === 'function') showToast(msg);
    else alert(msg);
  }

  function sanitizeImgUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    try {
      const u = new URL(val);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
    } catch (_e) {
      return '';
    }
  }

  function revokeLocalPreview() {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      localPreviewUrl = null;
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(currentQris));
    } catch (_e) {}
  }

  function renderQris() {
    const url = sanitizeImgUrl(currentQris.qris_url);

    // Tampilan publik untuk anggota
    if (infoQrisCard && infoQrisImage) {
      if (url) {
        infoQrisImage.src = url;
        infoQrisCard.classList.remove('hidden');
      } else {
        infoQrisImage.src = '';
        infoQrisCard.classList.add('hidden');
      }
    }

    // Pratinjau di panel admin (tidak menimpa jika admin sedang memilih file baru)
    if (previewWrap && previewImg && statusText && !localPreviewUrl) {
      if (url) {
        previewImg.src = url;
        statusText.textContent = 'QRIS aktif saat ini dan dapat dilihat oleh semua anggota.';
        previewWrap.classList.remove('hidden');
      } else {
        previewImg.src = '';
        statusText.textContent = '';
        previewWrap.classList.add('hidden');
      }
    }

    if (removeQrisBtn) {
      removeQrisBtn.classList.toggle('hidden', !url);
    }
  }

  function openZoom() {
    const url = sanitizeImgUrl(currentQris.qris_url);
    if (!url) return;
    qrisZoomImg.src = url;
    zoomModal.classList.remove('hidden');
  }

  function closeZoom() {
    zoomModal.classList.add('hidden');
    qrisZoomImg.src = '';
  }

  async function downloadQris() {
    const url = sanitizeImgUrl(currentQris.qris_url);
    if (!url) return;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Gagal mengunduh');
      const blob = await res.blob();
      const ext = ALLOWED_TYPES[blob.type] || 'png';
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `QRIS-Pembayaran-WiFi.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    } catch (_e) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  function copyPaymentInfo() {
    const text = String(infoPaymentText?.textContent || '').trim();
    if (!text || text === '-') {
      notify('Belum ada informasi rekening.');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => notify('Info rekening disalin!'))
        .catch(() => notify('Gagal menyalin otomatis. Silakan salin manual.'));
    } else {
      notify('Browser tidak mendukung salin otomatis.');
    }
  }

  async function fetchQrisFromDb() {
    if (typeof sb === 'undefined') return;
    const { data, error } = await sb
      .from('app_settings')
      .select('qris_url, qris_path')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return;
    currentQris = {
      qris_url: sanitizeImgUrl(data.qris_url),
      qris_path: data.qris_path || ''
    };
    saveCache();
    renderQris();
  }

  function syncNavLabel(isAdmin) {
    if (infoNavBtn) {
      infoNavBtn.textContent = isAdmin ? 'Info Bayar & Pengaturan' : 'Info Bayar';
    }
    if (!isAdmin && localPreviewUrl) {
      revokeLocalPreview();
      if (setQrisFile) setQrisFile.value = '';
      renderQris();
    }
  }

  // Event publik
  copyPaymentBtn?.addEventListener('click', copyPaymentInfo);
  infoQrisImage?.addEventListener('click', openZoom);
  zoomQrisBtn?.addEventListener('click', openZoom);
  downloadQrisBtn?.addEventListener('click', downloadQris);
  closeQrisZoomBtn?.addEventListener('click', closeZoom);
  zoomModal.addEventListener('click', (e) => {
    if (e.target === zoomModal) closeZoom();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !zoomModal.classList.contains('hidden')) closeZoom();
  });

  // Pratinjau lokal saat admin memilih file baru
  setQrisFile?.addEventListener('change', () => {
    revokeLocalPreview();
    const file = setQrisFile.files?.[0];
    if (!file) {
      renderQris();
      return;
    }
    if (!ALLOWED_TYPES[file.type]) {
      setQrisFile.value = '';
      alert('Format gambar harus PNG, JPG, atau WebP.');
      renderQris();
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setQrisFile.value = '';
      alert('Ukuran gambar QRIS maksimal 2 MB.');
      renderQris();
      return;
    }
    localPreviewUrl = URL.createObjectURL(file);
    if (previewImg && previewWrap && statusText) {
      previewImg.src = localPreviewUrl;
      statusText.textContent = 'Pratinjau belum disimpan — klik "Upload & Simpan QRIS".';
      previewWrap.classList.remove('hidden');
    }
  });

  // Upload & Simpan QRIS ke Storage + Database
  uploadQrisBtn?.addEventListener('click', async () => {
    if (typeof sb === 'undefined') return;
    const file = setQrisFile?.files?.[0];
    if (!file) {
      alert('Pilih file gambar QRIS terlebih dahulu.');
      return;
    }
    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      alert('Format gambar harus PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      alert('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }

    uploadQrisBtn.disabled = true;
    if (removeQrisBtn) removeQrisBtn.disabled = true;
    uploadQrisBtn.textContent = 'Mengunggah...';

    const oldPath = currentQris.qris_path;
    const newPath = `qris/qris-${Date.now()}.${ext}`;

    try {
      const { error: uploadErr } = await sb.storage
        .from(BUCKET)
        .upload(newPath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type
        });
      if (uploadErr) throw uploadErr;

      const { data: pubData } = sb.storage.from(BUCKET).getPublicUrl(newPath);
      const publicUrl = pubData?.publicUrl || '';
      if (!publicUrl) throw new Error('Gagal mendapatkan URL publik gambar.');

      const { data: updated, error: dbErr } = await sb
        .from('app_settings')
        .update({ qris_url: publicUrl, qris_path: newPath })
        .eq('id', 1)
        .select('id')
        .maybeSingle();

      if (dbErr || !updated) {
        // Batalkan file baru agar tidak menumpuk di Storage
        await sb.storage.from(BUCKET).remove([newPath]);
        throw dbErr || new Error('Baris app_settings (id = 1) belum ada atau akses ditolak.');
      }

      if (oldPath && oldPath !== newPath) {
        await sb.storage.from(BUCKET).remove([oldPath]);
      }

      revokeLocalPreview();
      if (setQrisFile) setQrisFile.value = '';
      currentQris = { qris_url: publicUrl, qris_path: newPath };
      if (typeof state !== 'undefined' && state.settings) {
        state.settings.qris_url = publicUrl;
        state.settings.qris_path = newPath;
      }
      saveCache();
      renderQris();
      notify('Gambar QRIS berhasil disimpan!');
    } catch (err) {
      alert('Gagal menyimpan QRIS: ' + (err?.message || err));
    } finally {
      uploadQrisBtn.disabled = false;
      if (removeQrisBtn) removeQrisBtn.disabled = false;
      uploadQrisBtn.textContent = 'Upload & Simpan QRIS';
    }
  });

  // Hapus QRIS dari Database + Storage
  removeQrisBtn?.addEventListener('click', async () => {
    if (typeof sb === 'undefined') return;
    if (!confirm('Hapus gambar QRIS pembayaran dari halaman anggota?')) return;

    const oldPath = currentQris.qris_path;
    removeQrisBtn.disabled = true;
    if (uploadQrisBtn) uploadQrisBtn.disabled = true;

    try {
      const { data: updated, error: dbErr } = await sb
        .from('app_settings')
        .update({ qris_url: null, qris_path: null })
        .eq('id', 1)
        .select('id')
        .maybeSingle();

      if (dbErr || !updated) {
        throw dbErr || new Error('Gagal memperbarui app_settings (id = 1).');
      }

      if (oldPath) {
        await sb.storage.from(BUCKET).remove([oldPath]);
      }

      revokeLocalPreview();
      if (setQrisFile) setQrisFile.value = '';
      currentQris = { qris_url: '', qris_path: '' };
      if (typeof state !== 'undefined' && state.settings) {
        state.settings.qris_url = null;
        state.settings.qris_path = null;
      }
      saveCache();
      renderQris();
      notify('Gambar QRIS dihapus.');
    } catch (err) {
      alert('Gagal menghapus QRIS: ' + (err?.message || err));
    } finally {
      removeQrisBtn.disabled = false;
      if (uploadQrisBtn) uploadQrisBtn.disabled = false;
    }
  });

  // Inisialisasi awal dari cache lokal agar cepat tampil
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      currentQris = {
        qris_url: sanitizeImgUrl(parsed?.qris_url),
        qris_path: parsed?.qris_path || ''
      };
    }
  } catch (_e) {}
  renderQris();

  // Sinkron dari event app.js (hemat request jika qris_url ikut di-select)
  window.addEventListener('kas:settings-loaded', (e) => {
    const data = e.detail;
    if (data && Object.prototype.hasOwnProperty.call(data, 'qris_url')) {
      currentQris = {
        qris_url: sanitizeImgUrl(data.qris_url),
        qris_path: data.qris_path || ''
      };
      saveCache();
      renderQris();
    } else {
      fetchQrisFromDb();
    }
  });

  // Sinkron label menu & akses admin
  if (typeof sb !== 'undefined' && sb.auth) {
    sb.auth.getSession().then(({ data }) => {
      syncNavLabel(Boolean(data?.session));
    });
    sb.auth.onAuthStateChange((_event, session) => {
      syncNavLabel(Boolean(session));
    });
  }
})();
