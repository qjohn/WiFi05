(function () {
  const CACHE_KEY = 'kas_wifi_theme_v1';

  const DEFAULT_THEME = {
    preset: 'blue',
    mode: 'light',
    primary: '#2563eb',
    sidebar: '#0f172a',
    bg: '#f1f5f9',
    card: '#ffffff',
    text: '#1e293b',
    radius: '12px',
    font: 'system',
    fontSize: '16px'
  };

  const THEME_PRESETS = {
    blue: {
      preset: 'blue',
      mode: 'light',
      primary: '#2563eb',
      sidebar: '#0f172a',
      bg: '#f1f5f9',
      card: '#ffffff',
      text: '#1e293b',
      radius: '12px',
      font: 'system',
      fontSize: '16px'
    },
    emerald: {
      preset: 'emerald',
      mode: 'light',
      primary: '#059669',
      sidebar: '#064e3b',
      bg: '#ecfdf5',
      card: '#ffffff',
      text: '#0f172a',
      radius: '12px',
      font: 'jakarta',
      fontSize: '16px'
    },
    purple: {
      preset: 'purple',
      mode: 'light',
      primary: '#7c3aed',
      sidebar: '#2e1065',
      bg: '#f5f3ff',
      card: '#ffffff',
      text: '#1e1b4b',
      radius: '20px',
      font: 'poppins',
      fontSize: '16px'
    },
    dark: {
      preset: 'dark',
      mode: 'dark',
      primary: '#3b82f6',
      sidebar: '#020617',
      bg: '#0f172a',
      card: '#1e293b',
      text: '#f1f5f9',
      radius: '12px',
      font: 'inter',
      fontSize: '16px'
    },
    warm: {
      preset: 'warm',
      mode: 'light',
      primary: '#d97706',
      sidebar: '#451a03',
      bg: '#fffbeb',
      card: '#ffffff',
      text: '#292524',
      radius: '12px',
      font: 'jakarta',
      fontSize: '16px'
    }
  };

  const FONT_MAP = {
    system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    inter: '"Inter", system-ui, sans-serif',
    jakarta: '"Plus Jakarta Sans", system-ui, sans-serif',
    poppins: '"Poppins", system-ui, sans-serif'
  };

  const FONT_URLS = {
    inter: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
    jakarta: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    poppins: 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap'
  };

  function ensureFontLoaded(fontKey) {
    const url = FONT_URLS[fontKey];
    if (!url) return;
    const id = `gf-${fontKey}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = url;
    document.head.appendChild(link);
  }

  const ALLOWED_RADIUS = ['4px', '12px', '20px'];
  const ALLOWED_SIZES = ['14px', '16px', '17px'];
  const HEX_RE = /^#[0-9a-fA-F]{6}$/;

  let currentTheme = { ...DEFAULT_THEME };

  function isLightColor(hex) {
    if (!HEX_RE.test(hex)) return true;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 155;
  }

  function sanitizeTheme(raw) {
    const t = raw && typeof raw === 'object' ? raw : {};
    return {
      preset: typeof t.preset === 'string' ? t.preset : 'custom',
      mode: t.mode === 'dark' ? 'dark' : 'light',
      primary: HEX_RE.test(t.primary) ? t.primary : DEFAULT_THEME.primary,
      sidebar: HEX_RE.test(t.sidebar) ? t.sidebar : DEFAULT_THEME.sidebar,
      bg: HEX_RE.test(t.bg) ? t.bg : DEFAULT_THEME.bg,
      card: HEX_RE.test(t.card) ? t.card : DEFAULT_THEME.card,
      text: HEX_RE.test(t.text) ? t.text : DEFAULT_THEME.text,
      radius: ALLOWED_RADIUS.includes(t.radius) ? t.radius : DEFAULT_THEME.radius,
      font: FONT_MAP[t.font] ? t.font : DEFAULT_THEME.font,
      fontSize: ALLOWED_SIZES.includes(t.fontSize) ? t.fontSize : DEFAULT_THEME.fontSize
    };
  }

  function applyTheme(raw) {
    const t = sanitizeTheme(raw);
    currentTheme = t;
    const root = document.documentElement;
    const isDark = t.mode === 'dark';
    const sidebarLight = isLightColor(t.sidebar);
    const primaryLight = isLightColor(t.primary);

    root.style.setProperty('--theme-primary', t.primary);
    root.style.setProperty('--theme-primary-text', primaryLight ? '#0f172a' : '#ffffff');
    root.style.setProperty('--theme-sidebar', t.sidebar);
    root.style.setProperty('--theme-sidebar-text', sidebarLight ? '#0f172a' : '#f8fafc');
    root.style.setProperty('--theme-sidebar-muted', sidebarLight ? '#475569' : '#94a3b8');
    root.style.setProperty('--theme-sidebar-hover', sidebarLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)');
    root.style.setProperty('--theme-sidebar-border', sidebarLight ? '#e2e8f0' : 'rgba(255, 255, 255, 0.12)');
    root.style.setProperty('--theme-bg', t.bg);
    root.style.setProperty('--theme-card', t.card);
    root.style.setProperty('--theme-text', t.text);
    root.style.setProperty('--theme-text-muted', isDark ? '#94a3b8' : '#64748b');
    root.style.setProperty('--theme-border', isDark ? '#334155' : '#e2e8f0');
    root.style.setProperty('--theme-surface-muted', isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc');
    root.style.setProperty('--theme-input-bg', isDark ? '#0f172a' : '#ffffff');
    root.style.setProperty('--theme-radius', t.radius);
    root.style.setProperty('--theme-font', FONT_MAP[t.font]);
    ensureFontLoaded(t.font);
    root.style.setProperty('--theme-font-size', t.fontSize);

    document.body.classList.add('theme-active');
    document.body.classList.toggle('theme-dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t.sidebar);

    // Sinkronkan warna teks & garis grafik Chart.js
    const chartText = isDark ? '#cbd5e1' : '#64748b';
    const chartGrid = isDark ? 'rgba(148, 163, 184, 0.15)' : 'rgba(15, 23, 42, 0.08)';
    if (window.Chart) {
      window.Chart.defaults.color = chartText;
      if (window.Chart.defaults.scale?.grid) {
        window.Chart.defaults.scale.grid.color = chartGrid;
      }
    }
    try {
      if (typeof cashflowChart !== 'undefined' && cashflowChart) {
        const opts = cashflowChart.options = cashflowChart.options || {};
        opts.scales = opts.scales || {};
        opts.scales.x = opts.scales.x || {};
        opts.scales.y = opts.scales.y || {};
        opts.scales.x.ticks = { ...(opts.scales.x.ticks || {}), color: chartText };
        opts.scales.y.ticks = { ...(opts.scales.y.ticks || {}), color: chartText };
        opts.scales.x.grid = { ...(opts.scales.x.grid || {}), color: chartGrid };
        opts.scales.y.grid = { ...(opts.scales.y.grid || {}), color: chartGrid };
        opts.plugins = opts.plugins || {};
        opts.plugins.legend = opts.plugins.legend || {};
        opts.plugins.legend.labels = { ...(opts.plugins.legend.labels || {}), color: chartText };
        cashflowChart.update('none');
      }
    } catch (_e) {}
  }

  function syncThemeForm(t) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setVal('themeMode', t.mode);
    setVal('themeFont', t.font);
    setVal('themeRadius', t.radius);
    setVal('themeFontSize', t.fontSize);

    ['primary', 'sidebar', 'bg', 'card', 'text'].forEach(key => {
      const cap = key.charAt(0).toUpperCase() + key.slice(1);
      setVal(`theme${cap}`, t[key]);
      setText(`hex${cap}`, t[key].toUpperCase());
    });

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.classList.toggle('preset-active', btn.dataset.preset === t.preset);
    });
  }

  // Terapkan tema cache terlebih dahulu agar tampilan tidak berkedip
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) applyTheme(JSON.parse(cached));
    else applyTheme(DEFAULT_THEME);
  } catch (_e) {
    applyTheme(DEFAULT_THEME);
  }
  syncThemeForm(currentTheme);

  // Pakai data app_settings yang sudah diambil app.js (hemat 1 request)
  window.addEventListener('kas:settings-loaded', (e) => {
    const data = e.detail;
    if (data && data.theme_config && Object.keys(data.theme_config).length > 0) {
      const clean = sanitizeTheme(data.theme_config);
      applyTheme(clean);
      syncThemeForm(clean);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(clean));
      } catch (_e) {}
    }
  });

  // Preset 1 Klik
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = THEME_PRESETS[btn.dataset.preset];
      if (!preset) return;
      applyTheme(preset);
      syncThemeForm(currentTheme);
    });
  });

  // Live Preview warna
  ['primary', 'sidebar', 'bg', 'card', 'text'].forEach(key => {
    const cap = key.charAt(0).toUpperCase() + key.slice(1);
    const input = document.getElementById(`theme${cap}`);
    if (!input) return;
    input.addEventListener('input', () => {
      const next = { ...currentTheme, preset: 'custom', [key]: input.value };
      applyTheme(next);
      syncThemeForm(currentTheme);
    });
  });

  // Live Preview Mode Terang / Gelap
  const modeEl = document.getElementById('themeMode');
  if (modeEl) {
    modeEl.addEventListener('change', () => {
      const mode = modeEl.value;
      const next = { ...currentTheme, preset: 'custom', mode };
      if (mode === 'dark' && isLightColor(next.bg)) {
        next.bg = '#0f172a';
        next.card = '#1e293b';
        next.text = '#f1f5f9';
      } else if (mode === 'light' && !isLightColor(next.bg)) {
        next.bg = '#f1f5f9';
        next.card = '#ffffff';
        next.text = '#1e293b';
      }
      applyTheme(next);
      syncThemeForm(currentTheme);
    });
  }

  // Live Preview Font, Sudut, dan Ukuran Teks
  const bindSelect = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      applyTheme({ ...currentTheme, preset: 'custom', [key]: el.value });
      syncThemeForm(currentTheme);
    });
  };
  bindSelect('themeFont', 'font');
  bindSelect('themeRadius', 'radius');
  bindSelect('themeFontSize', 'fontSize');

  // Reset ke tema bawaan
  const resetBtn = document.getElementById('resetThemeBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      applyTheme(DEFAULT_THEME);
      syncThemeForm(currentTheme);
      if (typeof showToast === 'function') {
        showToast('Tema direset ke default. Klik Simpan Tema untuk menyimpan.');
      }
    });
  }

  // Simpan Tema ke Supabase
  const themeForm = document.getElementById('themeForm');
  if (themeForm) {
    themeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('saveThemeBtn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Menyimpan...';

      const { data: updated, error } = await sb
        .from('app_settings')
        .update({ theme_config: currentTheme })
        .eq('id', 1)
        .select('id')
        .maybeSingle();

      saveBtn.disabled = false;
      saveBtn.textContent = 'Simpan Tema';

      if (error) {
        alert('Gagal menyimpan tema: ' + error.message);
        return;
      }
      if (!updated) {
        alert('Baris pengaturan (id = 1) belum tersedia atau akses ditolak. Simpan Pengaturan Aplikasi terlebih dahulu.');
        return;
      }

      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(currentTheme));
      } catch (_e) {}

      if (typeof showToast === 'function') {
        showToast('Tema tampilan berhasil disimpan!');
      }
    });
  }
})();
