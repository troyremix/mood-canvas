/* LocalStorage Mood Gallery & Settings Persistence */
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  const GALLERY_KEY = 'moodcanvas_gallery_v1';
  const SETTINGS_KEY = 'moodcanvas_settings_v1';
  const MAX_ITEMS = 36;

  function loadGallery() {
    try {
      const raw = localStorage.getItem(GALLERY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function saveGallery(items) {
    try {
      localStorage.setItem(GALLERY_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
      return true;
    } catch (err) {
      console.warn('[MoodCanvas] Gallery storage quota exceeded:', err);
      return false;
    }
  }

  function addGalleryItem({ blueprint, style, thumbnail }) {
    const items = loadGallery();
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      style,
      blueprint,
      thumbnail,
    };
    items.unshift(entry);
    saveGallery(items);
    return entry;
  }

  function removeGalleryItem(id) {
    const items = loadGallery().filter((item) => item.id !== id);
    saveGallery(items);
    return items;
  }

  function loadSettings() {
    const defaults = {
      provider: 'local',
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gemini-2.5-flash',
      volume: 55,
      showOverlay: true,
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch (_) {
      return defaults;
    }
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) {}
  }

  MC.GalleryStore = {
    loadGallery,
    addGalleryItem,
    removeGalleryItem,
    loadSettings,
    saveSettings,
  };
})(window.MoodCanvas);
