(function () {
  const CACHE_KEY = 'kas_wifi_layout_v1';

  const SECTION_KEYS = ['stats', 'chart', 'actions'];
  const CARD_KEYS = ['collected', 'unpaid', 'expense', 'balance'];
  const NAV_KEYS = ['dashboard', 'members', 'expenses', 'info'];
  const BLOCK_TYPES = ['note', 'callout', 'list', 'contact'];
  const ACCENTS = ['blue', 'emerald', 'amber', 'rose', 'slate'];
  const MAX_CUSTOM_BLOCKS = 20;
  const CUSTOM_ID_RE = /^custom_[a-zA-Z0-9_-]{3,40}$/;

  const SECTION_LABELS = {
    stats: 'Kartu Ringkasan',
    actions: 'Bar Ekspor & WA',
    chart: 'Grafik Arus Kas'
  };

  const CARD_LABELS = {
    collected: 'Terkumpul',
    unpaid: 'Belum Bayar',
    expense: 'Pengeluaran',
    balance: 'Saldo Kas'
  };

  const TYPE_LABELS = {
    note: 'Catatan',
    callout: 'Info',
    list: 'Daftar',
    contact: 'Kontak / Tautan'
  };

  const DEFAULT_LAYOUT = {
    sections: [...SECTION_KEYS],
    hiddenSections: [],
    statCards: [...CARD_KEYS],
    navOrder: [...NAV_KEYS],
    customBlocks: [],
    statCols: 4,
    chartHeight: 420,
    sidebarPos: 'left',
    pageWidth: 'full',
    actionsMovedToBottom: true
  };

  let savedLayout = cloneLayout(DEFAULT_LAYOUT);
  let draftLayout = cloneLayout(DEFAULT_LAYOUT);
  let editMode = false;
  let dragGroup = null;
  let draggedKey = null;
  let editingBlockId = null;

  // === REFERENSI ELEMEN UTAMA ===
  const appShell = document.getElementById('appShell');
  const dashboardTab = document.getElementById('tab-dashboard');
  const navEl = document.querySelector('#appSidebar nav');
  const authBtn = document.getElementById('authBtn');

  const collectedEl = document.getElementById('statCollected');
  const unpaidEl = document.getElementById('statUnpaid');
  const expenseEl = document.getElementById('statExpense');
  const balanceEl = document.getElementById('statBalance');
  const statsSection = collectedEl ? collectedEl.closest('section') : null;
  const actionsSection = document.getElementById('copyWaBtn')?.closest('section') || null;
  const chartCanvas = document.getElementById('cashflowChart');
  const chartSection = chartCanvas ? chartCanvas.closest('section') : null;
  const chartWrapper = chartCanvas ? chartCanvas.parentElement : null;

  if (!appShell || !dashboardTab || !statsSection || !chartSection) return;

  const sectionEls = {
    stats: statsSection,
    actions: actionsSection,
    chart: chartSection
  };

  const cardEls = {
    collected: collectedEl?.parentElement || null,
    unpaid: unpaidEl?.parentElement || null,
    expense: expenseEl?.parentElement || null,
    balance: balanceEl?.parentElement || null
  };

  const navEls = {};
  if (navEl) {
    NAV_KEYS.forEach(k => {
      const btn = navEl.querySelector(`button[data-tab="${k}"]`);
      if (btn) navEls[k] = btn;
    });
  }

  // === STYLE KHUSUS EDITOR & BLOK KUSTOM ===
  const styleEl = document.createElement('style');
  styleEl.id = 'layout-editor-styles';
  styleEl.textContent = `
    @media (min-width: 1024px) {
      #appShell.le-sidebar-right {
        flex-direction: row-reverse !important;
      }
    }
    #appShell.le-page-boxed main {
      max-width: 1200px;
      margin-left: auto;
      margin-right: auto;
    }
    .le-cols-1 {
      grid-template-columns: repeat(1, minmax(0, 1fr)) !important;
    }
    @media (min-width: 640px) {
      .le-cols-2,
      .le-cols-4 {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
    }
    @media (min-width: 1280px) {
      .le-cols-4 {
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
      }
    }
    .le-hidden-block {
      display: none !important;
    }
    body.le-editing .le-hidden-block {
      display: block !important;
      opacity: 0.42;
      filter: grayscale(0.4);
    }
    body.le-editing #tab-dashboard {
      padding-top: 12px;
      padding-bottom: 120px;
    }
    body.le-editing .le-draggable-section {
      position: relative;
      outline: 2px dashed #3b82f6;
      outline-offset: 4px;
      cursor: grab;
      margin-top: 1.9rem !important;
    }
    body.le-editing .le-draggable-card {
      position: relative;
      outline: 2px dashed #10b981;
      outline-offset: 2px;
      cursor: grab;
    }
    body.le-editing .le-draggable-nav {
      outline: 1.5px dashed rgba(96, 165, 250, 0.8);
      cursor: grab;
    }
    body.le-editing .le-drop-target {
      outline: 3px solid #2563eb !important;
      background-color: rgba(59, 130, 246, 0.08) !important;
    }
    body.le-editing .le-is-dragging {
      opacity: 0.45 !important;
      cursor: grabbing !important;
    }

    /* Pill Kontrol di Atas Blok */
    .le-ctrl-pill {
      position: absolute;
      top: -15px;
      right: 10px;
      z-index: 35;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 999px;
      background: #1e293b;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 600;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
      white-space: nowrap;
      max-width: calc(100% - 16px);
      overflow-x: auto;
    }
    .le-ctrl-pill.le-pill-card {
      top: -13px;
      right: 6px;
      background: #047857;
      font-size: 10px;
      padding: 1px 5px;
    }
    .le-pill-btn {
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      border: none;
      border-radius: 6px;
      padding: 1px 6px;
      font-size: 11px;
      line-height: 1.4;
      cursor: pointer;
    }
    .le-pill-btn:hover {
      background: rgba(255, 255, 255, 0.28);
    }
    .le-pill-danger {
      background: rgba(244, 63, 94, 0.72);
    }
    .le-pill-danger:hover {
      background: rgba(225, 29, 72, 0.92);
    }

    /* Kartu Blok Kustom */
    .le-custom-block {
      background-color: var(--theme-card, #ffffff);
      color: var(--theme-text, #1e293b);
      border: 1px solid var(--theme-border, #e2e8f0);
      border-radius: var(--theme-radius, 12px);
      padding: 1.25rem 1.5rem;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    }
    .le-custom-block.le-accent-blue { --le-accent: #2563eb; --le-accent-soft: rgba(37, 99, 235, 0.10); }
    .le-custom-block.le-accent-emerald { --le-accent: #059669; --le-accent-soft: rgba(5, 150, 105, 0.10); }
    .le-custom-block.le-accent-amber { --le-accent: #d97706; --le-accent-soft: rgba(217, 119, 6, 0.12); }
    .le-custom-block.le-accent-rose { --le-accent: #e11d48; --le-accent-soft: rgba(225, 29, 72, 0.10); }
    .le-custom-block.le-accent-slate { --le-accent: #475569; --le-accent-soft: rgba(100, 116, 139, 0.12); }

    .le-custom-block.le-type-note,
    .le-custom-block.le-type-list,
    .le-custom-block.le-type-contact {
      border-left: 4px solid var(--le-accent, #2563eb);
    }
    .le-custom-block.le-type-callout {
      border-left: 4px solid var(--le-accent, #2563eb);
      background-color: var(--le-accent-soft, rgba(37, 99, 235, 0.10));
    }
    .le-cb-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 0.5rem;
    }
    .le-cb-title-wrap {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
    }
    .le-cb-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: var(--le-accent, #2563eb);
      flex-shrink: 0;
    }
    .le-cb-title {
      font-size: 1rem;
      font-weight: 700;
      color: var(--theme-text, #0f172a);
      margin: 0;
      word-break: break-word;
    }
    .le-cb-badge {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--le-accent-soft, rgba(37, 99, 235, 0.12));
      color: var(--le-accent, #2563eb);
    }
    .le-cb-body {
      font-size: 0.875rem;
      line-height: 1.55;
      color: var(--theme-text-muted, #475569);
      white-space: pre-line;
      word-break: break-word;
    }
    .le-cb-list {
      margin: 0.25rem 0 0;
      padding-left: 1.25rem;
      list-style: disc;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      font-size: 0.875rem;
      color: var(--theme-text-muted, #475569);
    }
    .le-cb-action-wrap {
      margin-top: 0.85rem;
    }
    .le-cb-link {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      background: var(--le-accent, #2563eb);
      color: #ffffff !important;
      text-decoration: none;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0.45rem 0.9rem;
      border-radius: calc(var(--theme-radius, 12px) * 0.65);
    }
    .le-cb-link:hover {
      filter: brightness(0.92);
    }

    /* Toolbar Bawah */
    #layoutEditorToolbar {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 60;
      background: #0f172a;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 14px;
      padding: 10px 14px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 10px;
      max-width: calc(100vw - 24px);
      font-size: 12px;
    }
    .le-bar-hidden {
      display: none !important;
    }
    #layoutEditorToolbar label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #cbd5e1;
      font-size: 11px;
      font-weight: 500;
    }
    #layoutEditorToolbar select {
      background: #1e293b !important;
      color: #f8fafc !important;
      border: 1px solid #475569 !important;
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 12px;
    }
    .le-tb-btn {
      border: 1px solid #475569;
      background: #1e293b;
      color: #f8fafc;
      border-radius: 8px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .le-tb-btn:hover {
      background: #334155;
    }
    .le-tb-add {
      background: #059669;
      border-color: #059669;
      color: #ffffff;
    }
    .le-tb-add:hover {
      background: #047857;
    }
    .le-tb-save {
      background: #2563eb;
      border-color: #2563eb;
      color: #ffffff;
    }
    .le-tb-save:hover {
      background: #1d4ed8;
    }
    .le-tb-badge {
      background: #1d4ed8;
      color: #ffffff;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }

    /* Modal Tambah / Edit Blok Kustom */
    #leBlockModal {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.55);
      z-index: 80;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .le-modal-card {
      background-color: var(--theme-card, #ffffff);
      color: var(--theme-text, #1e293b);
      border: 1px solid var(--theme-border, #e2e8f0);
      border-radius: var(--theme-radius, 12px);
      width: 100%;
      max-width: 480px;
      max-height: 90vh;
      overflow-y: auto;
      padding: 22px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    }
    .le-modal-card h3 {
      margin: 0 0 14px;
      font-size: 1.1rem;
      font-weight: 700;
    }
    .le-field {
      margin-bottom: 12px;
    }
    .le-field label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: var(--theme-text-muted, #64748b);
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .le-field input,
    .le-field select,
    .le-field textarea {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid var(--theme-border, #cbd5e1);
      background-color: var(--theme-input-bg, #ffffff);
      color: var(--theme-text, #1e293b);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
    }
    .le-field-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .le-modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .le-modal-btn-cancel {
      background: transparent;
      color: var(--theme-text-muted, #64748b);
      border: 1px solid var(--theme-border, #cbd5e1);
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .le-modal-btn-submit {
      background: var(--theme-primary, #2563eb);
      color: var(--theme-primary-text, #ffffff);
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    @media print {
      #layoutEditorToolbar,
      #leBlockModal,
      .le-ctrl-pill,
      #editLayoutBtn {
        display: none !important;
      }
      .le-custom-block {
        background: #ffffff !important;
        color: #0f172a !important;
        box-shadow: none !important;
        break-inside: avoid;
      }
      .le-cb-title,
      .le-cb-body,
      .le-cb-list {
        color: #0f172a !important;
      }
    }
  `;
  document.head.appendChild(styleEl);

  // === UTILITAS & SANITASI ===
  function sanitizeUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    let candidate = val;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
      candidate = 'https://' + candidate;
    }
    try {
      const parsed = new URL(candidate);
      if (['http:', 'https:', 'tel:', 'mailto:'].includes(parsed.protocol)) {
        return parsed.href;
      }
      return '';
    } catch (_e) {
      return '';
    }
  }

  function sanitizeBlock(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || !CUSTOM_ID_RE.test(raw.id)) return null;
    return {
      id: raw.id,
      type: BLOCK_TYPES.includes(raw.type) ? raw.type : 'note',
      title: String(raw.title || 'Blok Kustom').trim().slice(0, 80) || 'Blok Kustom',
      content: String(raw.content || '').slice(0, 2000),
      accent: ACCENTS.includes(raw.accent) ? raw.accent : 'blue',
      linkLabel: String(raw.linkLabel || '').trim().slice(0, 50),
      linkUrl: sanitizeUrl(raw.linkUrl)
    };
  }

  function sanitizeOrder(arr, allowed) {
    const out = [];
    if (Array.isArray(arr)) {
      arr.forEach(item => {
        if (allowed.includes(item) && !out.includes(item)) out.push(item);
      });
    }
    allowed.forEach(item => {
      if (!out.includes(item)) out.push(item);
    });
    return out;
  }

  function sanitizeLayout(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const customBlocks = [];
    const seenIds = new Set();
    if (Array.isArray(r.customBlocks)) {
      r.customBlocks.forEach(b => {
        if (customBlocks.length >= MAX_CUSTOM_BLOCKS) return;
        const clean = sanitizeBlock(b);
        if (clean && !seenIds.has(clean.id)) {
          seenIds.add(clean.id);
          customBlocks.push(clean);
        }
      });
    }
    const allowedSections = [...SECTION_KEYS, ...customBlocks.map(b => b.id)];
    let sections = sanitizeOrder(r.sections, allowedSections);

    // Migrasi sekali: pindahkan Bagikan & Ekspor ke paling bawah untuk layout lama
    if (!r.actionsMovedToBottom) {
      sections = sections.filter(k => k !== 'actions');
      sections.push('actions');
    }

    return {
      sections,
      hiddenSections: Array.isArray(r.hiddenSections)
        ? r.hiddenSections.filter(k => allowedSections.includes(k))
        : [],
      statCards: sanitizeOrder(r.statCards, CARD_KEYS),
      navOrder: sanitizeOrder(r.navOrder, NAV_KEYS),
      customBlocks,
      statCols: [1, 2, 4].includes(Number(r.statCols)) ? Number(r.statCols) : 4,
      chartHeight: [260, 420, 560].includes(Number(r.chartHeight)) ? Number(r.chartHeight) : 420,
      sidebarPos: r.sidebarPos === 'right' ? 'right' : 'left',
      pageWidth: r.pageWidth === 'boxed' ? 'boxed' : 'full',
      actionsMovedToBottom: true
    };
  }

  function cloneLayout(layout) {
    return {
      ...layout,
      sections: [...layout.sections],
      hiddenSections: [...layout.hiddenSections],
      statCards: [...layout.statCards],
      navOrder: [...layout.navOrder],
      customBlocks: (layout.customBlocks || []).map(b => ({ ...b }))
    };
  }

  function moveKey(list, key, dir) {
    const arr = [...list];
    const idx = arr.indexOf(key);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= arr.length) return arr;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    return arr;
  }

  function reorderDOM(container, map, order) {
    if (!container) return;
    order.forEach(key => {
      if (map[key]) container.appendChild(map[key]);
    });
  }

  function getSectionLabel(key, layout) {
    if (SECTION_LABELS[key]) return SECTION_LABELS[key];
    const block = layout.customBlocks.find(b => b.id === key);
    if (!block) return 'Blok';
    const short = block.title.length > 22 ? block.title.slice(0, 22) + '…' : block.title;
    return short;
  }

  // === RENDER BLOK KUSTOM AMAN (TANPA RAW HTML) ===
  function populateCustomBlockInner(el, block) {
    el.className = `le-custom-block le-type-${block.type} le-accent-${block.accent}`;
    if (editMode) el.classList.add('le-draggable-section');

    let inner = el.querySelector('.le-custom-inner');
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'le-custom-inner';
      el.appendChild(inner);
    }
    inner.textContent = '';

    // Header blok
    const header = document.createElement('div');
    header.className = 'le-cb-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'le-cb-title-wrap';

    const dot = document.createElement('span');
    dot.className = 'le-cb-dot';
    titleWrap.appendChild(dot);

    const h = document.createElement('h3');
    h.className = 'le-cb-title';
    h.textContent = block.title;
    titleWrap.appendChild(h);

    header.appendChild(titleWrap);

    if (block.type === 'callout' || block.type === 'contact') {
      const badge = document.createElement('span');
      badge.className = 'le-cb-badge';
      badge.textContent = TYPE_LABELS[block.type] || 'Info';
      header.appendChild(badge);
    }
    inner.appendChild(header);

    // Isi blok
    if (block.content.trim()) {
      if (block.type === 'list') {
        const ul = document.createElement('ul');
        ul.className = 'le-cb-list';
        block.content
          .split(/\r?\n/)
          .map(line => line.replace(/^[-*•]\s*/, '').trim())
          .filter(Boolean)
          .forEach(line => {
            const li = document.createElement('li');
            li.textContent = line;
            ul.appendChild(li);
          });
        inner.appendChild(ul);
      } else {
        const body = document.createElement('p');
        body.className = 'le-cb-body';
        body.textContent = block.content;
        inner.appendChild(body);
      }
    }

    // Tombol tautan opsional
    if (block.linkUrl) {
      const wrap = document.createElement('div');
      wrap.className = 'le-cb-action-wrap';

      const a = document.createElement('a');
      a.className = 'le-cb-link';
      a.href = block.linkUrl;
      if (block.linkUrl.startsWith('http://') || block.linkUrl.startsWith('https://')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      a.textContent = block.linkLabel || 'Buka Tautan';
      wrap.appendChild(a);
      inner.appendChild(wrap);
    }
  }

  function syncCustomBlocksDOM(layout) {
    const activeIds = new Set(layout.customBlocks.map(b => b.id));

    // Hapus elemen blok kustom yang sudah dihapus dari konfigurasi
    Object.keys(sectionEls).forEach(key => {
      if (key.startsWith('custom_') && !activeIds.has(key)) {
        sectionEls[key]?.remove();
        delete sectionEls[key];
      }
    });

    // Buat atau perbarui setiap blok kustom
    layout.customBlocks.forEach(block => {
      let el = sectionEls[block.id];
      if (!el) {
        el = document.createElement('section');
        el.dataset.customId = block.id;
        sectionEls[block.id] = el;
      }
      populateCustomBlockInner(el, block);
    });
  }

  // === TERAPKAN LAYOUT ===
  function applyLayout(raw) {
    const l = sanitizeLayout(raw);

    syncCustomBlocksDOM(l);

    appShell.classList.toggle('le-sidebar-right', l.sidebarPos === 'right');
    appShell.classList.toggle('le-page-boxed', l.pageWidth === 'boxed');

    statsSection.classList.remove('le-cols-1', 'le-cols-2', 'le-cols-4');
    statsSection.classList.add(`le-cols-${l.statCols}`);

    if (chartWrapper) {
      chartWrapper.style.height = `${l.chartHeight}px`;
    }

    reorderDOM(dashboardTab, sectionEls, l.sections);
    reorderDOM(statsSection, cardEls, l.statCards);
    if (navEl) reorderDOM(navEl, navEls, l.navOrder);

    l.sections.forEach(key => {
      const el = sectionEls[key];
      if (!el) return;
      el.classList.toggle('le-hidden-block', l.hiddenSections.includes(key));
    });

    if (editMode) renderEditOverlays();
    setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
  }

  // === DRAG & DROP + PILL KONTROL ===
  function clearEditOverlays() {
    document.querySelectorAll('.le-ctrl-pill').forEach(el => el.remove());
    document.querySelectorAll('.le-draggable-section, .le-draggable-card, .le-draggable-nav').forEach(el => {
      el.classList.remove('le-draggable-section', 'le-draggable-card', 'le-draggable-nav', 'le-drop-target', 'le-is-dragging');
      el.draggable = false;
    });
  }

  function bindDragHandlers(el, group, key) {
    if (el.dataset.leBound) return;
    el.dataset.leBound = '1';

    el.addEventListener('dragstart', (e) => {
      if (!editMode || e.target.closest?.('.le-ctrl-pill')) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      dragGroup = group;
      draggedKey = key;
      el.classList.add('le-is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', key);
      }
    });

    el.addEventListener('dragover', (e) => {
      if (!editMode || dragGroup !== group || draggedKey === key) return;
      e.preventDefault();
      e.stopPropagation();
      document.querySelectorAll('.le-drop-target').forEach(x => x.classList.remove('le-drop-target'));
      el.classList.add('le-drop-target');
    });

    el.addEventListener('dragleave', () => {
      el.classList.remove('le-drop-target');
    });

    el.addEventListener('drop', (e) => {
      if (!editMode || dragGroup !== group || !draggedKey || draggedKey === key) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('le-drop-target');

      const arr = [...draftLayout[group]];
      const from = arr.indexOf(draggedKey);
      const to = arr.indexOf(key);
      if (from !== -1 && to !== -1) {
        arr.splice(from, 1);
        arr.splice(to, 0, draggedKey);
        draftLayout[group] = arr;
        applyLayout(draftLayout);
      }
    });

    el.addEventListener('dragend', () => {
      dragGroup = null;
      draggedKey = null;
      document.querySelectorAll('.le-is-dragging, .le-drop-target').forEach(x => {
        x.classList.remove('le-is-dragging', 'le-drop-target');
      });
    });
  }

  function makePillBtn(label, title, onClick, extraClass) {
    const b = document.createElement('button');
    b.type = 'button';
    b.draggable = false;
    b.className = 'le-pill-btn' + (extraClass ? ' ' + extraClass : '');
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      onClick();
    });
    return b;
  }

  function renderEditOverlays() {
    clearEditOverlays();

    // Kontrol Blok Utama + Blok Kustom
    draftLayout.sections.forEach((key, idx) => {
      const el = sectionEls[key];
      if (!el) return;
      const isCustom = key.startsWith('custom_');

      el.classList.add('le-draggable-section');
      el.draggable = true;
      bindDragHandlers(el, 'sections', key);

      const pill = document.createElement('div');
      pill.className = 'le-ctrl-pill';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `⠿ ${getSectionLabel(key, draftLayout)}`;
      pill.appendChild(titleSpan);

      if (idx > 0) {
        pill.appendChild(makePillBtn('↑', 'Geser ke atas', () => {
          draftLayout.sections = moveKey(draftLayout.sections, key, -1);
          applyLayout(draftLayout);
        }));
      }
      if (idx < draftLayout.sections.length - 1) {
        pill.appendChild(makePillBtn('↓', 'Geser ke bawah', () => {
          draftLayout.sections = moveKey(draftLayout.sections, key, 1);
          applyLayout(draftLayout);
        }));
      }

      if (isCustom) {
        pill.appendChild(makePillBtn('Edit', 'Edit isi blok ini', () => {
          openBlockModal(key);
        }));
      }

      const isHidden = draftLayout.hiddenSections.includes(key);
      pill.appendChild(makePillBtn(
        isHidden ? 'Tampilkan' : 'Sembunyikan',
        isHidden ? 'Tampilkan kembali blok ini' : 'Sembunyikan blok ini',
        () => {
          if (isHidden) {
            draftLayout.hiddenSections = draftLayout.hiddenSections.filter(k => k !== key);
          } else {
            draftLayout.hiddenSections.push(key);
          }
          applyLayout(draftLayout);
        }
      ));

      if (isCustom) {
        pill.appendChild(makePillBtn('Hapus', 'Hapus blok kustom ini', () => {
          if (!confirm(`Hapus blok "${getSectionLabel(key, draftLayout)}"?`)) return;
          draftLayout.customBlocks = draftLayout.customBlocks.filter(b => b.id !== key);
          draftLayout.sections = draftLayout.sections.filter(k => k !== key);
          draftLayout.hiddenSections = draftLayout.hiddenSections.filter(k => k !== key);
          applyLayout(draftLayout);
        }, 'le-pill-danger'));
      }

      el.appendChild(pill);
    });

    // Kontrol 4 Kartu Statistik
    draftLayout.statCards.forEach((key, idx) => {
      const el = cardEls[key];
      if (!el) return;
      el.classList.add('le-draggable-card');
      el.draggable = true;
      bindDragHandlers(el, 'statCards', key);

      const pill = document.createElement('div');
      pill.className = 'le-ctrl-pill le-pill-card';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = `⠿ ${CARD_LABELS[key]}`;
      pill.appendChild(labelSpan);

      if (idx > 0) {
        pill.appendChild(makePillBtn('←', 'Geser kiri', () => {
          draftLayout.statCards = moveKey(draftLayout.statCards, key, -1);
          applyLayout(draftLayout);
        }));
      }
      if (idx < draftLayout.statCards.length - 1) {
        pill.appendChild(makePillBtn('→', 'Geser kanan', () => {
          draftLayout.statCards = moveKey(draftLayout.statCards, key, 1);
          applyLayout(draftLayout);
        }));
      }

      el.appendChild(pill);
    });

    // Drag & Drop Menu Sidebar
    NAV_KEYS.forEach(key => {
      const btn = navEls[key];
      if (!btn) return;
      btn.classList.add('le-draggable-nav');
      btn.draggable = true;
      bindDragHandlers(btn, 'navOrder', key);
    });
  }

  // === BUAT TOMBOL, TOOLBAR, DAN MODAL BLOK KUSTOM ===
  const editLayoutBtn = document.createElement('button');
  editLayoutBtn.id = 'editLayoutBtn';
  editLayoutBtn.type = 'button';
  editLayoutBtn.className = 'admin-only hidden border border-slate-300 bg-white text-slate-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 cursor-pointer';
  editLayoutBtn.textContent = 'Atur Layout';
  if (authBtn && authBtn.parentElement) {
    authBtn.parentElement.insertBefore(editLayoutBtn, authBtn);
  }

  const toolbar = document.createElement('div');
  toolbar.id = 'layoutEditorToolbar';
  toolbar.className = 'le-bar-hidden no-print';
  toolbar.innerHTML = `
    <span class="le-tb-badge">Mode Edit Layout</span>
    <button type="button" id="leAddBlockBtn" class="le-tb-btn le-tb-add">+ Tambah Blok</button>
    <label>Menu:
      <select id="leSidebarPos">
        <option value="left">Kiri</option>
        <option value="right">Kanan</option>
      </select>
    </label>
    <label>Lebar:
      <select id="lePageWidth">
        <option value="full">Penuh</option>
        <option value="boxed">Fokus Tengah</option>
      </select>
    </label>
    <label>Kolom Kartu:
      <select id="leStatCols">
        <option value="4">4 Sejajar</option>
        <option value="2">2 × 2</option>
        <option value="1">1 Kolom</option>
      </select>
    </label>
    <label>Grafik:
      <select id="leChartHeight">
        <option value="260">Ringkas</option>
        <option value="420">Sedang</option>
        <option value="560">Tinggi</option>
      </select>
    </label>
    <button type="button" id="leResetBtn" class="le-tb-btn">Reset</button>
    <button type="button" id="leCancelBtn" class="le-tb-btn">Batal</button>
    <button type="button" id="leSaveBtn" class="le-tb-btn le-tb-save">Simpan Tata Letak</button>
  `;
  document.body.appendChild(toolbar);

  const blockModal = document.createElement('div');
  blockModal.id = 'leBlockModal';
  blockModal.className = 'le-bar-hidden no-print';
  blockModal.innerHTML = `
    <form id="leBlockForm" class="le-modal-card">
      <h3 id="leBlockModalTitle">Tambah Blok Kustom</h3>
      <div class="le-field-row">
        <div class="le-field">
          <label for="leBlockType">Jenis Blok</label>
          <select id="leBlockType">
            <option value="note">Catatan / Pengumuman</option>
            <option value="callout">Kotak Info / Peringatan</option>
            <option value="list">Daftar Poin</option>
            <option value="contact">Kontak / Tombol Tautan</option>
          </select>
        </div>
        <div class="le-field">
          <label for="leBlockAccent">Warna Aksen</label>
          <select id="leBlockAccent">
            <option value="blue">Biru</option>
            <option value="emerald">Hijau</option>
            <option value="amber">Kuning / Oranye</option>
            <option value="rose">Merah</option>
            <option value="slate">Abu-abu</option>
          </select>
        </div>
      </div>
      <div class="le-field">
        <label for="leBlockTitle">Judul Blok</label>
        <input type="text" id="leBlockTitle" maxlength="80" required placeholder="Misal: Pengumuman Maintenance WiFi" />
      </div>
      <div class="le-field">
        <label for="leBlockContent">Isi Konten</label>
        <textarea id="leBlockContent" rows="4" maxlength="2000" placeholder="Tulis pesan atau catatan di sini..."></textarea>
      </div>
      <div class="le-field-row">
        <div class="le-field">
          <label for="leBlockLinkLabel">Teks Tombol (Opsional)</label>
          <input type="text" id="leBlockLinkLabel" maxlength="50" placeholder="Misal: Chat Teknisi" />
        </div>
        <div class="le-field">
          <label for="leBlockLinkUrl">Link / URL (Opsional)</label>
          <input type="text" id="leBlockLinkUrl" placeholder="https://wa.me/628..." />
        </div>
      </div>
      <div class="le-field" id="leBlockPosWrap">
        <label for="leBlockPos">Posisi Awal</label>
        <select id="leBlockPos">
          <option value="top">Paling Atas</option>
          <option value="bottom">Paling Bawah</option>
        </select>
      </div>
      <div class="le-modal-actions">
        <button type="button" id="leBlockCancelBtn" class="le-modal-btn-cancel">Batal</button>
        <button type="submit" class="le-modal-btn-submit">Terapkan Blok</button>
      </div>
    </form>
  `;
  document.body.appendChild(blockModal);

  function updateContentPlaceholder() {
    const t = document.getElementById('leBlockType').value;
    const area = document.getElementById('leBlockContent');
    if (t === 'list') {
      area.placeholder = 'Tulis satu poin per baris, contoh:\nJatuh tempo setiap tanggal 10\nRestart router hari Minggu pagi\nHubungi admin jika koneksi putus';
    } else if (t === 'contact') {
      area.placeholder = 'Contoh: Teknisi ISP: 0812-3456-7890 (ID Pelanggan: 12345678)';
    } else {
      area.placeholder = 'Tulis pengumuman, jadwal, atau catatan untuk semua anggota...';
    }
  }

  function openBlockModal(blockId) {
    editingBlockId = blockId || null;
    const titleEl = document.getElementById('leBlockModalTitle');
    const posWrap = document.getElementById('leBlockPosWrap');

    if (editingBlockId) {
      const b = draftLayout.customBlocks.find(x => x.id === editingBlockId);
      if (!b) return;
      titleEl.textContent = 'Edit Blok Kustom';
      document.getElementById('leBlockType').value = b.type;
      document.getElementById('leBlockAccent').value = b.accent;
      document.getElementById('leBlockTitle').value = b.title;
      document.getElementById('leBlockContent').value = b.content;
      document.getElementById('leBlockLinkLabel').value = b.linkLabel;
      document.getElementById('leBlockLinkUrl').value = b.linkUrl;
      posWrap.classList.add('le-bar-hidden');
    } else {
      if (draftLayout.customBlocks.length >= MAX_CUSTOM_BLOCKS) {
        alert(`Maksimal ${MAX_CUSTOM_BLOCKS} blok kustom.`);
        return;
      }
      titleEl.textContent = 'Tambah Blok Kustom';
      document.getElementById('leBlockForm').reset();
      document.getElementById('leBlockType').value = 'note';
      document.getElementById('leBlockAccent').value = 'blue';
      document.getElementById('leBlockPos').value = 'top';
      posWrap.classList.remove('le-bar-hidden');
    }

    updateContentPlaceholder();
    blockModal.classList.remove('le-bar-hidden');
    document.getElementById('leBlockTitle').focus();
  }

  function closeBlockModal() {
    editingBlockId = null;
    blockModal.classList.add('le-bar-hidden');
  }

  function syncToolbarControls() {
    document.getElementById('leSidebarPos').value = draftLayout.sidebarPos;
    document.getElementById('lePageWidth').value = draftLayout.pageWidth;
    document.getElementById('leStatCols').value = String(draftLayout.statCols);
    document.getElementById('leChartHeight').value = String(draftLayout.chartHeight);
  }

  function enterEditMode() {
    const dashNav = navEls.dashboard;
    if (dashNav) dashNav.click();
    draftLayout = cloneLayout(savedLayout);
    editMode = true;
    document.body.classList.add('le-editing');
    toolbar.classList.remove('le-bar-hidden');
    syncToolbarControls();
    applyLayout(draftLayout);
    if (typeof showToast === 'function') {
      showToast('Seret blok untuk menggeser, atau klik + Tambah Blok');
    }
  }

  function exitEditMode(restoreSaved) {
    editMode = false;
    closeBlockModal();
    document.body.classList.remove('le-editing');
    toolbar.classList.add('le-bar-hidden');
    clearEditOverlays();
    if (restoreSaved) {
      draftLayout = cloneLayout(savedLayout);
      applyLayout(savedLayout);
    }
  }

  // === EVENT LISTENER ===
  editLayoutBtn.addEventListener('click', () => {
    if (editMode) exitEditMode(true);
    else enterEditMode();
  });

  document.getElementById('leAddBlockBtn').addEventListener('click', () => openBlockModal(null));
  document.getElementById('leBlockType').addEventListener('change', updateContentPlaceholder);
  document.getElementById('leBlockCancelBtn').addEventListener('click', closeBlockModal);
  blockModal.addEventListener('click', (e) => {
    if (e.target === blockModal) closeBlockModal();
  });

  document.getElementById('leBlockForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const rawUrl = document.getElementById('leBlockLinkUrl').value.trim();
    const cleanUrl = sanitizeUrl(rawUrl);
    if (rawUrl && !cleanUrl) {
      alert('Format URL tidak valid. Gunakan https://..., http://..., tel:..., atau mailto:...');
      return;
    }

    const blockData = {
      id: editingBlockId || `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type: document.getElementById('leBlockType').value,
      accent: document.getElementById('leBlockAccent').value,
      title: document.getElementById('leBlockTitle').value.trim(),
      content: document.getElementById('leBlockContent').value,
      linkLabel: document.getElementById('leBlockLinkLabel').value.trim(),
      linkUrl: cleanUrl
    };

    if (editingBlockId) {
      const idx = draftLayout.customBlocks.findIndex(b => b.id === editingBlockId);
      if (idx !== -1) draftLayout.customBlocks[idx] = blockData;
    } else {
      draftLayout.customBlocks.push(blockData);
      const pos = document.getElementById('leBlockPos').value;
      if (pos === 'top') draftLayout.sections.unshift(blockData.id);
      else draftLayout.sections.push(blockData.id);
    }

    closeBlockModal();
    applyLayout(draftLayout);
    if (typeof showToast === 'function') {
      showToast('Blok ditambahkan. Klik Simpan Tata Letak untuk menerapkan permanen.');
    }
  });

  document.getElementById('leSidebarPos').addEventListener('change', (e) => {
    draftLayout.sidebarPos = e.target.value;
    applyLayout(draftLayout);
  });

  document.getElementById('lePageWidth').addEventListener('change', (e) => {
    draftLayout.pageWidth = e.target.value;
    applyLayout(draftLayout);
  });

  document.getElementById('leStatCols').addEventListener('change', (e) => {
    draftLayout.statCols = Number(e.target.value);
    applyLayout(draftLayout);
  });

  document.getElementById('leChartHeight').addEventListener('change', (e) => {
    draftLayout.chartHeight = Number(e.target.value);
    applyLayout(draftLayout);
  });

  document.getElementById('leResetBtn').addEventListener('click', () => {
    const keepBlocks = draftLayout.customBlocks.map(b => ({ ...b }));
    draftLayout = cloneLayout(DEFAULT_LAYOUT);
    draftLayout.customBlocks = keepBlocks;
    draftLayout.sections = ['stats', 'chart', ...keepBlocks.map(b => b.id), 'actions'];
    syncToolbarControls();
    applyLayout(draftLayout);
    if (typeof showToast === 'function') {
      showToast('Posisi blok bawaan direset. Blok kustom tetap dipertahankan.');
    }
  });

  document.getElementById('leCancelBtn').addEventListener('click', () => {
    exitEditMode(true);
  });

  document.getElementById('leSaveBtn').addEventListener('click', async () => {
    const saveBtn = document.getElementById('leSaveBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan...';

    const { data: updated, error } = await sb
      .from('app_settings')
      .update({ layout_config: draftLayout })
      .eq('id', 1)
      .select('id')
      .maybeSingle();

    saveBtn.disabled = false;
    saveBtn.textContent = 'Simpan Tata Letak';

    if (error) {
      alert('Gagal menyimpan tata letak: ' + error.message);
      return;
    }
    if (!updated) {
      alert('Baris pengaturan (id = 1) belum tersedia atau akses ditolak. Simpan Pengaturan Aplikasi terlebih dahulu di tab Info Bayar & Pengaturan.');
      return;
    }

    savedLayout = cloneLayout(draftLayout);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(savedLayout));
    } catch (_e) {}

    exitEditMode(false);
    applyLayout(savedLayout);
    if (typeof showToast === 'function') {
      showToast('Tata letak & blok kustom berhasil disimpan!');
    }
  });

  // === INISIALISASI DARI CACHE & SUPABASE ===
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) savedLayout = sanitizeLayout(JSON.parse(cached));
  } catch (_e) {}
  draftLayout = cloneLayout(savedLayout);
  applyLayout(savedLayout);

  if (typeof sb !== 'undefined') {
    sb.auth.getSession().then(({ data }) => {
      editLayoutBtn.classList.toggle('hidden', !data.session);
    });

    sb.auth.onAuthStateChange((_event, session) => {
      editLayoutBtn.classList.toggle('hidden', !session);
      if (!session && editMode) exitEditMode(true);
    });

    sb.from('app_settings')
      .select('layout_config')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.layout_config && Object.keys(data.layout_config).length > 0) {
          savedLayout = sanitizeLayout(data.layout_config);
          draftLayout = cloneLayout(savedLayout);
          applyLayout(savedLayout);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(savedLayout));
          } catch (_e) {}
        }
      });
  }
})();