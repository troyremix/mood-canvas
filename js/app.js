/* Main UI & Application Orchestrator */
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  const STYLE_NAMES = {
    biolum: '暗夜流光',
    silk: '液态丝绸',
    mist: '极光雾境',
    prism: '琉璃虹彩',
    water: '墨影水波',
    ember: '星尘余烬',
    pandora: '暗夜流光',
    nebula: '暗夜流光',
    ink: '液态丝绸',
    aurora: '极光雾境',
  };

  const VALID_STYLES = ['biolum', 'silk', 'mist', 'prism', 'water', 'ember'];

  function normalizeStyle(style) {
    if (VALID_STYLES.includes(style)) return style;
    if (style === 'ink') return 'silk';
    if (style === 'aurora') return 'mist';
    return 'biolum';
  }

  const SOURCE_LABELS = {
    local: '本地语义引擎',
    gemini: 'Gemini AI 解析',
    openai: '大模型 API 解析',
  };

  let settings = MC.GalleryStore.loadSettings();
  let currentBlueprint = MC.MoodEngine.getInitialBlueprint();
  let currentStyle = currentBlueprint.recommendedStyle;
  let exportMode = 'postcard';
  let latestExportDataUrl = '';
  let toastTimer = null;

  // DOM References
  const canvasEl = document.getElementById('artCanvas');
  const overlayEl = document.getElementById('poemOverlay');
  const overlayMoodTag = document.getElementById('overlayMoodTag');
  const overlaySourceBadge = document.getElementById('overlaySourceBadge');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayPoem = document.getElementById('overlayPoem');
  const overlayInsight = document.getElementById('overlayInsight');

  const paletteSwatches = document.getElementById('paletteSwatches');
  const paletteMeta = document.getElementById('paletteMeta');

  const styleBtns = Array.from(document.querySelectorAll('.style-btn'));
  const presetRow = document.getElementById('presetRow');
  const moodForm = document.getElementById('moodForm');
  const moodInput = document.getElementById('moodInput');
  const autoStyleCheck = document.getElementById('autoStyleCheck');
  const generateBtn = document.getElementById('generateBtn');

  const paletteWidget = document.getElementById('paletteWidget');
  const paletteToggleBtn = document.getElementById('paletteToggleBtn');
  const palettePopover = document.getElementById('palettePopover');
  const paletteGrid = document.getElementById('paletteGrid');
  const audioToggleBtn = document.getElementById('audioToggleBtn');
  const saveGalleryBtn = document.getElementById('saveGalleryBtn');
  const exportBtn = document.getElementById('exportBtn');
  const galleryBtn = document.getElementById('galleryBtn');
  const galleryCount = document.getElementById('galleryCount');
  const settingsBtn = document.getElementById('settingsBtn');
  const zenBtn = document.getElementById('zenBtn');
  const exitZenBtn = document.getElementById('exitZenBtn');

  const galleryDrawer = document.getElementById('galleryDrawer');
  const galleryList = document.getElementById('galleryList');

  const settingsModal = document.getElementById('settingsModal');
  const aiProviderSelect = document.getElementById('aiProviderSelect');
  const apiConfigFields = document.getElementById('apiConfigFields');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const baseUrlGroup = document.getElementById('baseUrlGroup');
  const apiBaseUrlInput = document.getElementById('apiBaseUrlInput');
  const apiModelInput = document.getElementById('apiModelInput');
  const volumeSlider = document.getElementById('volumeSlider');
  const volumeValue = document.getElementById('volumeValue');
  const showOverlayCheck = document.getElementById('showOverlayCheck');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');

  const exportModal = document.getElementById('exportModal');
  const exportPreviewImg = document.getElementById('exportPreviewImg');
  const exportModeTabs = Array.from(document.querySelectorAll('.mode-tab'));
  const postcardOptions = document.getElementById('postcardOptions');
  const exportIncludeText = document.getElementById('exportIncludeText');
  const exportIncludeDate = document.getElementById('exportIncludeDate');
  const downloadPngBtn = document.getElementById('downloadPngBtn');

  const toastEl = document.getElementById('toast');

  // Initialize Engines
  const audioEngine = new MC.AudioEngine();
  audioEngine.setVolume(settings.volume / 100);

  const canvasEngine = new MC.CanvasEngine(canvasEl, (nx, ny) => {
    audioEngine.playRippleTone(nx, ny);
  });

  function showToast(msg, duration = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, duration);
  }

  function applyThemeForStyle(style) {
    const norm = normalizeStyle(style);
    document.body.dataset.style = norm;
    document.body.classList.remove('theme-light');
    document.body.classList.add('theme-dark');

    styleBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.style === norm);
    });
  }

  function updateOverlayAndPalette(blueprint, style) {
    const norm = normalizeStyle(style);
    overlayMoodTag.textContent = blueprint.moodLabel || '静谧 · 幽蓝';
    overlaySourceBadge.textContent = SOURCE_LABELS[blueprint.source] || '本地语义引擎';
    overlayTitle.textContent = blueprint.title || '暗夜流光';
    overlayPoem.textContent = blueprint.poem || '';
    overlayInsight.textContent = blueprint.insight || '';

    overlayEl.classList.toggle('hidden-overlay', !settings.showOverlay);

    const colors = blueprint.palette.colors;
    paletteSwatches.innerHTML = colors
      .map((c) => `<span class="swatch" style="background:${c}"></span>`)
      .join('');

    const energyWord = blueprint.params.energy > 0.7
      ? '深沉涌动'
      : blueprint.params.energy > 0.45
        ? '轻盈流转'
        : '静谧呼吸';
    paletteMeta.textContent = `${STYLE_NAMES[norm]} · ${energyWord}`;
  }

  function applyBlueprint(blueprint, forcedStyle) {
    currentBlueprint = blueprint;
    const rawTarget = forcedStyle || (autoStyleCheck.checked ? blueprint.recommendedStyle : currentStyle);
    currentStyle = normalizeStyle(rawTarget);

    applyThemeForStyle(currentStyle);
    updateOverlayAndPalette(currentBlueprint, currentStyle);
    canvasEngine.setBlueprint(currentBlueprint, currentStyle);
    audioEngine.setMoodMusic(currentBlueprint.music);
  }

  function renderPresets() {
    presetRow.innerHTML = '';
    MC.MoodEngine.PRESETS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        moodInput.value = preset.text;
        autoResizeTextarea();
        handleGenerate();
      });
      presetRow.appendChild(btn);
    });
  }

  function autoResizeTextarea() {
    moodInput.style.height = 'auto';
    moodInput.style.height = `${Math.min(108, moodInput.scrollHeight)}px`;
  }

  async function handleGenerate() {
    const text = moodInput.value.trim();
    if (!text) {
      showToast('先写下一句心情或点一个灵感示例吧');
      moodInput.focus();
      return;
    }

    generateBtn.classList.add('loading');
    generateBtn.disabled = true;

    try {
      const { blueprint, fallbackUsed } = await MC.MoodEngine.analyzeMood(text, settings);
      applyBlueprint(blueprint);
      if (fallbackUsed) {
        showToast('外部 API 暂不可用，已用本地语义引擎为你绘成心象');
      } else {
        showToast(`已生成「${blueprint.title}」· ${STYLE_NAMES[currentStyle]}`);
      }
    } finally {
      generateBtn.classList.remove('loading');
      generateBtn.disabled = false;
    }
  }

  // Gallery Rendering
  function formatShortDate(iso) {
    try {
      const d = new Date(iso);
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${m}/${day} ${hh}:${mm}`;
    } catch (_) {
      return '';
    }
  }

  function renderGallery() {
    const items = MC.GalleryStore.loadGallery();
    galleryCount.textContent = String(items.length);

    if (!items.length) {
      galleryList.innerHTML = `
        <div class="gallery-empty">
          画廊还是空的。<br/>
          写下此刻的心情，点击顶部「收藏」把这一刻保存下来吧。
        </div>`;
      return;
    }

    galleryList.innerHTML = '';
    items.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'gallery-card';
      card.innerHTML = `
        <div class="gallery-thumb-wrap">
          <img class="gallery-thumb" src="${item.thumbnail}" alt="${item.blueprint.title}" />
        </div>
        <div class="gallery-card-body">
          <div class="gallery-card-top">
            <span class="gallery-card-title">${item.blueprint.title}</span>
            <span class="gallery-card-date">${formatShortDate(item.createdAt)}</span>
          </div>
          <p class="gallery-card-poem">${item.blueprint.poem}</p>
          <div class="gallery-card-footer">
            <span>${STYLE_NAMES[item.style] || item.style} · ${item.blueprint.moodLabel}</span>
            <button type="button" class="gallery-delete-btn" data-id="${item.id}">删除</button>
          </div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.gallery-delete-btn')) return;
        moodInput.value = item.blueprint.inputText || '';
        autoResizeTextarea();
        applyBlueprint(item.blueprint, item.style);
        closeOverlayPanel(galleryDrawer);
        showToast(`已重现「${item.blueprint.title}」`);
      });

      const delBtn = card.querySelector('.gallery-delete-btn');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        MC.GalleryStore.removeGalleryItem(item.id);
        renderGallery();
        showToast('已从画廊移除');
      });

      galleryList.appendChild(card);
    });
  }

  // Settings Modal Sync
  function syncSettingsForm() {
    aiProviderSelect.value = settings.provider || 'local';
    apiKeyInput.value = settings.apiKey || '';
    apiBaseUrlInput.value = settings.baseUrl || 'https://api.openai.com/v1';
    apiModelInput.value = settings.model || (settings.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
    volumeSlider.value = settings.volume;
    volumeValue.textContent = `${settings.volume}%`;
    showOverlayCheck.checked = settings.showOverlay;
    toggleApiFieldsVisibility();
  }

  function toggleApiFieldsVisibility() {
    const prov = aiProviderSelect.value;
    if (prov === 'local') {
      apiConfigFields.classList.add('hidden');
    } else {
      apiConfigFields.classList.remove('hidden');
      if (prov === 'gemini') {
        baseUrlGroup.classList.add('hidden');
        if (!apiModelInput.value || apiModelInput.value.startsWith('gpt')) {
          apiModelInput.value = 'gemini-2.5-flash';
        }
        apiModelInput.placeholder = 'gemini-2.5-flash';
      } else {
        baseUrlGroup.classList.remove('hidden');
        if (!apiModelInput.value || apiModelInput.value.startsWith('gemini')) {
          apiModelInput.value = 'gpt-4o-mini';
        }
        apiModelInput.placeholder = 'gpt-4o-mini / deepseek-chat';
      }
    }
  }

  // Export Modal
  function refreshExportPreview() {
    latestExportDataUrl = MC.ExportEngine.generateExportDataUrl(
      canvasEl,
      currentBlueprint,
      currentStyle,
      {
        mode: exportMode,
        includeText: exportIncludeText.checked,
        includeDate: exportIncludeDate.checked,
      }
    );
    exportPreviewImg.src = latestExportDataUrl;
    postcardOptions.classList.toggle('hidden', exportMode === 'wallpaper');
  }

  // Modal / Drawer Helpers
  function openOverlayPanel(el) {
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeOverlayPanel(el) {
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function renderPaletteGrid() {
    paletteGrid.innerHTML = '';
    const activeAccent = currentBlueprint.palette.colors[0];
    MC.MoodEngine.PALETTES.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-option';
      if (pal.colors[0].toLowerCase() === activeAccent.toLowerCase()) {
        btn.classList.add('active');
      }
      btn.innerHTML = `
        <div class="palette-option-bar">
          ${pal.colors.map((c) => `<span style="background:${c}"></span>`).join('')}
        </div>
        <div class="palette-option-name">${pal.name}</div>
        <div class="palette-option-desc">${pal.desc}</div>
      `;
      btn.addEventListener('click', () => {
        currentBlueprint = {
          ...currentBlueprint,
          palette: {
            bg: pal.bg,
            bg2: pal.bg2,
            colors: [...pal.colors],
            accent: pal.accent,
          },
        };
        canvasEngine.setPalette(currentBlueprint.palette);
        updateOverlayAndPalette(currentBlueprint, currentStyle);
        renderPaletteGrid();
        showToast(`已切换配色：${pal.name}（${pal.desc}）`);
      });
      paletteGrid.appendChild(btn);
    });
  }

  function togglePalettePopover(forceState) {
    const willOpen = typeof forceState === 'boolean'
      ? forceState
      : !palettePopover.classList.contains('open');
    if (willOpen) renderPaletteGrid();
    palettePopover.classList.toggle('open', willOpen);
    palettePopover.setAttribute('aria-hidden', String(!willOpen));
    paletteToggleBtn.classList.toggle('active-state', willOpen);
    paletteToggleBtn.setAttribute('aria-expanded', String(willOpen));
  }

  function closeAllPanels() {
    closeOverlayPanel(galleryDrawer);
    closeOverlayPanel(settingsModal);
    closeOverlayPanel(exportModal);
    togglePalettePopover(false);
  }

  // Event Wiring
  styleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const style = btn.dataset.style;
      currentStyle = style;
      applyThemeForStyle(style);
      updateOverlayAndPalette(currentBlueprint, style);
      canvasEngine.setStyle(style);
      showToast(`已切换画风：${STYLE_NAMES[style]}`);
    });
  });

  moodForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleGenerate();
  });

  moodInput.addEventListener('input', autoResizeTextarea);
  moodInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleGenerate();
    }
  });

  paletteToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePalettePopover();
  });

  paletteWidget.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePalettePopover();
  });

  document.addEventListener('click', (e) => {
    if (palettePopover.classList.contains('open') &&
        !palettePopover.contains(e.target) &&
        !paletteToggleBtn.contains(e.target) &&
        !paletteWidget.contains(e.target)) {
      togglePalettePopover(false);
    }
  });

  audioToggleBtn.addEventListener('click', async () => {
    const isOn = await audioEngine.toggle();
    audioToggleBtn.classList.toggle('active-state', isOn);
    audioToggleBtn.setAttribute('aria-pressed', String(isOn));
    showToast(isOn ? '情绪环境音已开启 · 轻点画布可弹奏泛音' : '环境音已静音');
  });

  saveGalleryBtn.addEventListener('click', () => {
    const thumb = canvasEngine.captureSnapshot(520);
    MC.GalleryStore.addGalleryItem({
      blueprint: currentBlueprint,
      style: currentStyle,
      thumbnail: thumb,
    });
    renderGallery();
    showToast(`已将「${currentBlueprint.title}」收藏到情绪画廊`);
  });

  galleryBtn.addEventListener('click', () => {
    renderGallery();
    openOverlayPanel(galleryDrawer);
  });

  settingsBtn.addEventListener('click', () => {
    syncSettingsForm();
    openOverlayPanel(settingsModal);
  });

  aiProviderSelect.addEventListener('change', toggleApiFieldsVisibility);
  volumeSlider.addEventListener('input', () => {
    volumeValue.textContent = `${volumeSlider.value}%`;
    audioEngine.setVolume(Number(volumeSlider.value) / 100);
  });

  saveSettingsBtn.addEventListener('click', () => {
    settings = {
      provider: aiProviderSelect.value,
      apiKey: apiKeyInput.value.trim(),
      baseUrl: apiBaseUrlInput.value.trim() || 'https://api.openai.com/v1',
      model: apiModelInput.value.trim() || 'gemini-2.5-flash',
      volume: Number(volumeSlider.value),
      showOverlay: showOverlayCheck.checked,
    };
    MC.GalleryStore.saveSettings(settings);
    audioEngine.setVolume(settings.volume / 100);
    overlayEl.classList.toggle('hidden-overlay', !settings.showOverlay);
    closeOverlayPanel(settingsModal);
    showToast('设置已保存');
  });

  exportBtn.addEventListener('click', () => {
    refreshExportPreview();
    openOverlayPanel(exportModal);
  });

  exportModeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      exportMode = tab.dataset.exportMode;
      exportModeTabs.forEach((t) => t.classList.toggle('active', t === tab));
      refreshExportPreview();
    });
  });

  exportIncludeText.addEventListener('change', refreshExportPreview);
  exportIncludeDate.addEventListener('change', refreshExportPreview);

  downloadPngBtn.addEventListener('click', () => {
    if (!latestExportDataUrl) refreshExportPreview();
    const suffix = exportMode === 'wallpaper' ? '壁纸' : '明信片';
    const safeTitle = (currentBlueprint.title || '心象').replace(/[\\/:*?"<>|]/g, '');
    MC.ExportEngine.downloadDataUrl(latestExportDataUrl, `心象_${safeTitle}_${suffix}.png`);
    showToast('高清 PNG 已开始下载');
  });

  zenBtn.addEventListener('click', () => {
    document.body.classList.add('zen-mode');
    showToast('已进入沉浸模式 · 按 H 或点击右上角退出', 2000);
  });

  exitZenBtn.addEventListener('click', () => {
    document.body.classList.remove('zen-mode');
  });

  // Close buttons & backdrops
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = document.getElementById(el.dataset.close);
      if (target) closeOverlayPanel(target);
    });
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const typing = document.activeElement === moodInput ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

    if (e.key === 'Escape') {
      closeAllPanels();
      document.body.classList.remove('zen-mode');
      return;
    }
    if (typing) return;

    if (e.key.toLowerCase() === 'h') {
      document.body.classList.toggle('zen-mode');
    } else if (e.key.toLowerCase() === 'm') {
      audioToggleBtn.click();
    } else if (e.key.toLowerCase() === 'c') {
      canvasEngine.clearSimulation();
      showToast('画布已清空');
    } else if (e.key.toLowerCase() === 'p') {
      togglePalettePopover();
    }
  });

  // Boot
  renderPresets();
  renderGallery();
  applyThemeForStyle(currentStyle);
  updateOverlayAndPalette(currentBlueprint, currentStyle);
  canvasEngine.setBlueprint(currentBlueprint, currentStyle);
  canvasEngine.start();
})(window.MoodCanvas);
