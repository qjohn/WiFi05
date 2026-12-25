(function () {
  const sidebar = document.getElementById('appSidebar');
  const toggleBtn = document.getElementById('sidebarToggleBtn');
  if (!sidebar || !toggleBtn) return;

  const sidebarInner = sidebar.querySelector(':scope > div') || sidebar;
  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  // === INJEKSI CSS ANIMASI (Mandiri, tidak tergantung cache style.css) ===
  const styleEl = document.createElement('style');
  styleEl.id = 'motion-styles';
  styleEl.textContent = `
    /* Tombol Menu & Efek Ripple */
    #sidebarToggleBtn {
      position: relative;
      overflow: hidden;
      transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.14s ease, box-shadow 0.18s ease;
    }
    #sidebarToggleBtn:active {
      transform: scale(0.92);
    }
    .mt-ripple {
      position: absolute;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      background-color: currentColor;
      opacity: 0.22;
      pointer-events: none;
      transform: translate(-50%, -50%) scale(0);
      animation: mtRipple 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    @keyframes mtRipple {
      to {
        transform: translate(-50%, -50%) scale(2.8);
        opacity: 0;
      }
    }

    /* Ikon 3 Garis Morphing */
    .mt-burger {
      position: relative;
      display: block;
      width: 20px;
      height: 14px;
      pointer-events: none;
      transition: transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .mt-bar {
      position: absolute;
      left: 0;
      height: 2px;
      width: 20px;
      border-radius: 999px;
      background-color: currentColor;
      transition:
        transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
        top 0.26s ease,
        left 0.26s ease,
        width 0.26s ease,
        opacity 0.2s ease;
    }
    .mt-bar-top {
      top: 0;
      transform-origin: left center;
    }
    .mt-bar-mid {
      top: 6px;
      transform-origin: center center;
    }
    .mt-bar-bot {
      top: 12px;
      transform-origin: left center;
    }

    /* Status Terbuka: Berubah menjadi panah penutup */
    #sidebarToggleBtn.mt-is-open .mt-bar-top {
      top: 6px;
      left: 1px;
      width: 10px;
      transform: rotate(-42deg);
    }
    #sidebarToggleBtn.mt-is-open .mt-bar-mid {
      top: 6px;
      left: 2px;
      width: 17px;
    }
    #sidebarToggleBtn.mt-is-open .mt-bar-bot {
      top: 6px;
      left: 1px;
      width: 10px;
      transform: rotate(42deg);
    }

    #sidebarToggleBtn:not(.mt-is-open):hover .mt-burger {
      transform: scale(1.08);
    }

    @media (min-width: 1024px) {
      #sidebarToggleBtn.mt-is-open:hover .mt-burger {
        transform: translateX(-2px);
      }
      #appShell.le-sidebar-right #sidebarToggleBtn.mt-is-open .mt-burger {
        transform: rotate(180deg);
      }
      #appShell.le-sidebar-right #sidebarToggleBtn.mt-is-open:hover .mt-burger {
        transform: rotate(180deg) translateX(-2px);
      }

      /* Animasi Panel Samping Desktop */
      #appSidebar {
        width: 16rem;
        min-width: 0;
        overflow: hidden;
        transition:
          width 0.34s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.24s ease,
          visibility 0s linear 0s;
      }
      #appSidebar > div {
        width: 16rem;
        transition:
          transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.22s ease;
      }
      #appSidebar.mt-sidebar-collapsed {
        width: 0 !important;
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transition:
          width 0.34s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.22s ease,
          visibility 0s linear 0.34s;
      }
      #appSidebar.mt-sidebar-collapsed > div {
        transform: translateX(-28px);
        opacity: 0;
      }
      #appShell.le-sidebar-right #appSidebar.mt-sidebar-collapsed > div {
        transform: translateX(28px);
      }
    }

    @media (max-width: 1023px) {
      #sidebarToggleBtn.mt-is-open .mt-burger {
        transform: rotate(90deg);
      }
      #sidebarToggleBtn.mt-is-open:hover .mt-burger {
        transform: rotate(90deg) translateX(-2px);
      }

      /* Animasi Menu Atas Mobile */
      #appSidebar {
        max-height: var(--mt-mobile-h, 520px);
        overflow: hidden;
        transition:
          max-height 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.22s ease,
          visibility 0s linear 0s;
      }
      #appSidebar > div {
        transition:
          transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.2s ease;
      }
      #appSidebar.mt-sidebar-collapsed {
        max-height: 0 !important;
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transition:
          max-height 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.2s ease,
          visibility 0s linear 0.32s;
      }
      #appSidebar.mt-sidebar-collapsed > div {
        transform: translateY(-12px);
        opacity: 0;
      }
    }

    /* Angka Stabil Saat Berhitung (Count-Up) */
    #statCollected,
    #statUnpaid,
    #statExpense,
    #statBalance,
    #expenseMonthTotal {
      font-variant-numeric: tabular-nums;
    }

    /* Efek Hover Terangkat pada Kartu Ringkasan, Panel & Blok Kustom */
    .mt-stat-card,
    .mt-panel-lift,
    .le-custom-block {
      transition:
        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        border-color 0.22s ease;
    }
    body:not(.le-editing) .mt-stat-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 14px 26px -10px rgba(15, 23, 42, 0.16), 0 4px 10px -4px rgba(15, 23, 42, 0.08);
    }
    body:not(.le-editing) .mt-panel-lift:hover,
    body:not(.le-editing) .le-custom-block:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 24px -12px rgba(15, 23, 42, 0.14), 0 3px 8px -4px rgba(15, 23, 42, 0.06);
    }
    body.theme-dark:not(.le-editing) .mt-stat-card:hover {
      box-shadow: 0 16px 30px -10px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(148, 163, 184, 0.22);
    }
    body.theme-dark:not(.le-editing) .mt-panel-lift:hover,
    body.theme-dark:not(.le-editing) .le-custom-block:hover {
      box-shadow: 0 12px 24px -10px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(148, 163, 184, 0.16);
    }

    /* Animasi Masuk Berurutan Kartu Statistik */
    @keyframes mtCardIn {
      from {
        opacity: 0;
        transform: translateY(14px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card {
      animation: mtCardIn 0.36s cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card:nth-child(2) {
      animation-delay: 0.05s;
    }
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card:nth-child(3) {
      animation-delay: 0.1s;
    }
    body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card:nth-child(4) {
      animation-delay: 0.15s;
    }

    /* Animasi Perpindahan Tab */
    @keyframes mtTabIn {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    body:not(.le-editing) .tab-panel:not(.hidden) {
      animation: mtTabIn 0.26s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Animasi Modal */
    @keyframes mtFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes mtModalPop {
      from {
        opacity: 0;
        transform: scale(0.95) translateY(8px);
      }
      to {
        opacity: 1;
        transform: scale(1) translateY(0);
      }
    }
    #loginModal:not(.hidden),
    #memberModal:not(.hidden),
    #payModal:not(.hidden),
    #expenseModal:not(.hidden),
    #proofModal:not(.hidden) {
      animation: mtFadeIn 0.18s ease;
    }
    #loginModal:not(.hidden) > *,
    #memberModal:not(.hidden) > *,
    #payModal:not(.hidden) > *,
    #expenseModal:not(.hidden) > *,
    #proofModal:not(.hidden) > * {
      animation: mtModalPop 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Efek Tekan Halus pada Tombol */
    body:not(.le-editing) button:not(:disabled) {
      transition: transform 0.12s ease, background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    }
    body:not(.le-editing) button:not(:disabled):active {
      transform: scale(0.96);
    }

    /* Bersihkan Hover Saat Mencetak PDF */
    @media print {
      .mt-stat-card,
      .mt-panel-lift,
      .le-custom-block {
        transform: none !important;
        box-shadow: none !important;
        animation: none !important;
      }
    }

    /* Hormati Preferensi Kurangi Gerakan Perangkat */
    @media (prefers-reduced-motion: reduce) {
      #appSidebar,
      #appSidebar > div,
      .mt-burger,
      .mt-bar,
      #sidebarToggleBtn,
      .mt-stat-card,
      .mt-panel-lift,
      .le-custom-block,
      body:not(.le-editing) button:not(:disabled) {
        transition-duration: 0.01ms !important;
      }
      .mt-ripple,
      body:not(.le-editing) #tab-dashboard:not(.hidden) .mt-stat-card,
      body:not(.le-editing) .tab-panel:not(.hidden),
      #loginModal:not(.hidden),
      #memberModal:not(.hidden),
      #payModal:not(.hidden),
      #expenseModal:not(.hidden),
      #proofModal:not(.hidden),
      #loginModal:not(.hidden) > *,
      #memberModal:not(.hidden) > *,
      #payModal:not(.hidden) > *,
      #expenseModal:not(.hidden) > *,
      #proofModal:not(.hidden) > * {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(styleEl);

  // === 1. TOGGLE MENU & IKON MORPHING ===
  toggleBtn.innerHTML = `
    <span class="mt-burger" aria-hidden="true">
      <span class="mt-bar mt-bar-top"></span>
      <span class="mt-bar mt-bar-mid"></span>
      <span class="mt-bar mt-bar-bot"></span>
    </span>
  `;

  sidebar.classList.remove('hidden');
  sidebar.style.display = '';

  let sidebarHidden = false;
  let resizeTimer = null;

  function syncButtonState() {
    const isOpen = !sidebarHidden;
    toggleBtn.classList.toggle('mt-is-open', isOpen);
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.title = isOpen ? 'Sembunyikan menu' : 'Tampilkan menu';
    sidebar.setAttribute('aria-hidden', String(sidebarHidden));
  }

  function spawnRipple(e) {
    const rect = toggleBtn.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;

    const ripple = document.createElement('span');
    ripple.className = 'mt-ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    toggleBtn.appendChild(ripple);

    ripple.addEventListener('animationend', () => ripple.remove());
    setTimeout(() => ripple.remove(), 550);
  }

  function notifyResize() {
    window.dispatchEvent(new Event('resize'));
  }

  syncButtonState();

  toggleBtn.addEventListener('click', (e) => {
    spawnRipple(e);
    sidebarHidden = !sidebarHidden;

    if (window.innerWidth < 1024) {
      const targetHeight = sidebarInner.scrollHeight || 320;
      sidebar.style.setProperty('--mt-mobile-h', `${targetHeight}px`);
      void sidebar.offsetHeight;
    }

    sidebar.classList.toggle('mt-sidebar-collapsed', sidebarHidden);
    syncButtonState();

    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(notifyResize, 380);
  });

  sidebar.addEventListener('transitionend', (e) => {
    if (e.target !== sidebar) return;
    if (e.propertyName === 'width' || e.propertyName === 'max-height') {
      if (!sidebarHidden && window.innerWidth < 1024) {
        sidebar.style.removeProperty('--mt-mobile-h');
      }
      clearTimeout(resizeTimer);
      notifyResize();
    }
  });

  // === 2. TANDAI KARTU UNTUK EFEK HOVER TERANGKAT ===
  const counterIds = [
    'statCollected',
    'statUnpaid',
    'statExpense',
    'statBalance',
    'expenseMonthTotal'
  ];

  ['statCollected', 'statUnpaid', 'statExpense', 'statBalance'].forEach(id => {
    const card = document.getElementById(id)?.parentElement;
    if (card) card.classList.add('mt-stat-card');
  });

  [
    document.getElementById('copyWaBtn')?.closest('section'),
    document.getElementById('cashflowChart')?.closest('section')
  ].forEach(sec => {
    if (sec) sec.classList.add('mt-panel-lift');
  });

  document.querySelectorAll('#tab-info section').forEach(sec => {
    sec.classList.add('mt-panel-lift');
  });

  // === 3. ANIMASI ANGKA COUNT-UP OTOMATIS ===
  const rpFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  });
  const formatRpLocal = (num) => rpFormatter.format(num === 0 ? 0 : num);

  function parseCurrency(text) {
    const str = String(text || '');
    const isNegative = /[-\u2212]/.test(str);
    const digits = str.replace(/[^\d]/g, '');
    if (!digits) return null;
    const num = Number(digits);
    if (!Number.isFinite(num)) return null;
    if (num === 0) return 0;
    return isNegative ? -num : num;
  }

  const counterState = new WeakMap();

  function writeText(el, st, text) {
    st.lastWritten = text;
    el.textContent = text;
  }

  function startCountUp(el, st, targetText, targetVal) {
    if (st.rafId) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
    }

    const from = st.currentVal;
    st.targetText = targetText;

    if (
      reducedMotionQuery.matches ||
      el.offsetParent === null ||
      from === targetVal
    ) {
      st.currentVal = targetVal;
      st.lastWritten = targetText;
      return;
    }

    const duration = 680;
    const start = performance.now();

    // Tampilkan nilai awal langsung agar tidak sempat berkedip ke angka akhir
    writeText(el, st, formatRpLocal(from));

    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      if (progress >= 1) {
        st.currentVal = targetVal;
        st.rafId = null;
        writeText(el, st, targetText);
        return;
      }
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = Math.round(from + (targetVal - from) * eased);
      st.currentVal = val;
      writeText(el, st, formatRpLocal(val));
      st.rafId = requestAnimationFrame(step);
    }

    st.rafId = requestAnimationFrame(step);
  }

  counterIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;

    const initialText = el.textContent;
    const initialVal = parseCurrency(initialText);
    const st = {
      currentVal: 0,
      targetText: 'Rp 0',
      lastWritten: initialText,
      rafId: null
    };
    counterState.set(el, st);

    if (initialVal !== null && initialVal !== 0) {
      startCountUp(el, st, initialText, initialVal);
    } else {
      st.currentVal = initialVal ?? 0;
      st.targetText = initialText;
    }

    const observer = new MutationObserver(() => {
      const raw = el.textContent;
      if (raw === st.lastWritten || raw === st.targetText) return;
      const parsed = parseCurrency(raw);
      if (parsed === null) {
        st.targetText = raw;
        st.lastWritten = raw;
        return;
      }
      startCountUp(el, st, raw, parsed);
    });

    observer.observe(el, {
      childList: true,
      characterData: true,
      subtree: true
    });
  });
})();