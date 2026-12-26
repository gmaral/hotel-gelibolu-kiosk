/* ==========================================================================
   Hotel Gelibolu - Aladin Admin Module (src/admin.js)
   PIN doğrulama, oda/doluluk/fiyat yönetimi, Gemini API anahtarı ve JSON yedek
   ========================================================================== */
(function (global) {
  'use strict';

  const STORAGE_PIN_HASH = 'aladin_admin_pin_hash_v1';
  const STORAGE_HOTEL_DATA = 'aladin_hotel_data_v1';
  const DEFAULT_PIN = '1956'; // İlk kurulum varsayılan PIN (giriş yaptıktan sonra değiştirilebilir)

  let callbacks = {};
  let modalEl = null;
  let contentEl = null;
  let activeTab = 'rooms';
  let isAuthenticated = false;
  let currentHotelData = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function simpleFallbackHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'fb_' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  async function hashPin(pin) {
    const salted = 'aladin-gelibolu::' + String(pin || '');
    if (global.crypto && global.crypto.subtle && typeof global.TextEncoder === 'function') {
      try {
        const bytes = new global.TextEncoder().encode(salted);
        const digest = await global.crypto.subtle.digest('SHA-256', bytes);
        const hex = Array.from(new Uint8Array(digest))
          .map(function (b) { return b.toString(16).padStart(2, '0'); })
          .join('');
        return 'sha256_' + hex;
      } catch (_) {
        return simpleFallbackHash(salted);
      }
    }
    return simpleFallbackHash(salted);
  }

  function getStoredPinHash() {
    try {
      return global.localStorage.getItem(STORAGE_PIN_HASH) || '';
    } catch (_) {
      return '';
    }
  }

  function isUsingDefaultPin() {
    return !getStoredPinHash();
  }

  async function verifyPin(pin) {
    const stored = getStoredPinHash();
    if (!stored) {
      return String(pin || '') === DEFAULT_PIN;
    }
    const candidate = await hashPin(pin);
    return candidate === stored;
  }

  async function setCustomPin(newPin) {
    const hashed = await hashPin(newPin);
    global.localStorage.setItem(STORAGE_PIN_HASH, hashed);
  }

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data || {}));
  }

  function formatTL(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return '0 TL';
    return n.toLocaleString('tr-TR') + ' TL';
  }

  function showToast(targetEl, message, kind) {
    if (!targetEl) return;
    targetEl.textContent = message;
    targetEl.className = 'admin-feedback admin-feedback--' + (kind || 'info');
    targetEl.hidden = false;
  }

  function validateImportedData(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (!Array.isArray(obj.odalar) || !obj.odalar.length) return false;
    return obj.odalar.every(function (oda) {
      return oda && typeof oda.ad === 'string' && Number.isFinite(Number(oda.gecelikFiyat));
    });
  }

  function getUsageStats() {
    if (typeof callbacks.getUsageStats === 'function') {
      return callbacks.getUsageStats();
    }
    return { requests: 0, estTokens: 0 };
  }

  function renderPinScreen() {
    const defaultHint = '<p class="pin-hint">Yönetici PIN kodunuzu girerek ayarlara ulaşabilirsiniz.</p>';

    contentEl.innerHTML =
      '<div class="modal-body">' +
        '<div class="policy-callout">' +
          '<strong>Kesin Kural:</strong> Yapay zekâ kendi kendine rezervasyon yapmaz; kesin müsaitlik ve rezervasyon işlemleri yönetici onayına tabidir.' +
        '</div>' +
        '<form id="adminPinForm" class="pin-form" autocomplete="off">' +
          '<label for="adminPinInput" class="admin-label">Yönetici PIN Kodu</label>' +
          '<div class="pin-input-row">' +
            '<input id="adminPinInput" class="text-input pin-input" type="password" inputmode="numeric" maxlength="12" placeholder="PIN giriniz" required>' +
            '<button class="send-btn" type="submit">Giriş Yap</button>' +
          '</div>' +
          defaultHint +
          '<p id="adminPinError" class="admin-feedback admin-feedback--error" hidden></p>' +
        '</form>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button id="adminCancelBtn" class="admin-secondary-btn" type="button">Vazgeç</button>' +
      '</div>';

    const form = contentEl.querySelector('#adminPinForm');
    const pinInput = contentEl.querySelector('#adminPinInput');
    const errorEl = contentEl.querySelector('#adminPinError');
    const cancelBtn = contentEl.querySelector('#adminCancelBtn');

    cancelBtn.addEventListener('click', close);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const val = pinInput.value.trim();
      const ok = await verifyPin(val);
      if (!ok) {
        showToast(errorEl, 'Hatalı PIN kodu. Lütfen tekrar deneyin.', 'error');
        pinInput.select();
        return;
      }
      isAuthenticated = true;
      activeTab = 'rooms';
      renderDashboard();
    });

    setTimeout(function () {
      pinInput.focus({ preventScroll: true });
    }, 30);
  }

  function renderRoomsTab(data) {
    const rooms = data.odalar || [];
    const cards = rooms.map(function (oda, idx) {
      const isFull = oda.doluluk === 'dolu';
      const normalizedStatus = isFull ? 'dolu' : 'musait';
      return (
        '<div class="admin-room-card ' + (isFull ? 'is-full' : 'is-available') + '" data-room-index="' + idx + '">' +
          '<div class="admin-room-head">' +
            '<span class="admin-room-name">' + escapeHtml(oda.ad) + '</span>' +
            '<input type="hidden" name="doluluk" value="' + normalizedStatus + '">' +
            '<div class="occupancy-toggle" role="group" aria-label="' + escapeHtml(oda.ad) + ' bugün doluluk durumu">' +
              '<button type="button" class="occ-btn occ-btn--available' + (!isFull ? ' is-active' : '') + '" data-status="musait" aria-pressed="' + String(!isFull) + '">Bugün Müsait</button>' +
              '<button type="button" class="occ-btn occ-btn--full' + (isFull ? ' is-active' : '') + '" data-status="dolu" aria-pressed="' + String(isFull) + '">Bugün Dolu</button>' +
            '</div>' +
          '</div>' +
          '<div class="admin-grid-2">' +
            '<label class="admin-field">' +
              '<span>Gecelik Fiyat (TL)</span>' +
              '<input class="admin-input" type="number" name="gecelikFiyat" min="0" step="50" value="' + escapeHtml(oda.gecelikFiyat) + '" required>' +
            '</label>' +
            '<label class="admin-field">' +
              '<span>Özel Not (opsiyonel)</span>' +
              '<input class="admin-input" type="text" name="not" value="' + escapeHtml(oda.not || '') + '" placeholder="Örn: Alçak tavanlıdır">' +
            '</label>' +
          '</div>' +
          '<label class="admin-field">' +
            '<span>Oda Açıklaması</span>' +
            '<textarea class="admin-textarea" name="aciklama" rows="2">' + escapeHtml(oda.aciklama || '') + '</textarea>' +
          '</label>' +
        '</div>'
      );
    }).join('');

    return (
      '<form id="adminRoomsForm" class="admin-form">' +
        cards +
        '<p id="adminFeedback" class="admin-feedback" hidden></p>' +
        '<div class="admin-actions-row">' +
          '<button class="send-btn" type="submit">Kaydet</button>' +
        '</div>' +
      '</form>'
    );
  }

  function renderServicesTab(data) {
    const ilave = (data.ekHizmetler && data.ekHizmetler.ilaveKisi) || {};
    const kahvalti = (data.ekHizmetler && data.ekHizmetler.kahvalti) || {};
    const cocuk = data.cocukPolitikasi || {};

    return (
      '<form id="adminServicesForm" class="admin-form">' +
        '<div class="admin-grid-2">' +
          '<label class="admin-field">' +
            '<span>İlave Kişi Ücreti (TL)</span>' +
            '<input class="admin-input" type="number" name="ilaveKisi" min="0" step="50" value="' + escapeHtml(ilave.ucret != null ? ilave.ucret : 500) + '" required>' +
          '</label>' +
          '<label class="admin-field">' +
            '<span>Kahvaltı Ücreti / Kişi Başı (TL)</span>' +
            '<input class="admin-input" type="number" name="kahvalti" min="0" step="50" value="' + escapeHtml(kahvalti.ucret != null ? kahvalti.ucret : 500) + '" required>' +
          '</label>' +
        '</div>' +
        '<div class="admin-grid-2">' +
          '<label class="admin-field">' +
            '<span>Ücretsiz Çocuk Yaş Üst Sınırı</span>' +
            '<input class="admin-input" type="number" name="cocukYas" min="0" max="18" value="' + escapeHtml(cocuk.ucretsizYasUstSiniri != null ? cocuk.ucretsizYasUstSiniri : 7) + '" required>' +
          '</label>' +
          '<label class="admin-field">' +
            '<span>Çocuk Politikası Metni</span>' +
            '<input class="admin-input" type="text" name="cocukAciklama" value="' + escapeHtml(cocuk.aciklama || '7 yaşından küçük çocuklar ücretsizdir.') + '" required>' +
          '</label>' +
        '</div>' +
        '<label class="admin-field">' +
          '<span>Karşılama Mesajı</span>' +
          '<textarea class="admin-textarea" name="karsilamaMesaji" rows="2" required>' + escapeHtml(data.karsilamaMesaji || '') + '</textarea>' +
        '</label>' +
        '<p id="adminFeedback" class="admin-feedback" hidden></p>' +
        '<div class="admin-actions-row">' +
          '<button class="send-btn" type="submit">Hizmetleri Kaydet</button>' +
        '</div>' +
      '</form>'
    );
  }

  function renderAiTab() {
    const hasKey = global.AladinGemini ? global.AladinGemini.hasApiKey() : false;
    const currentKey = global.AladinGemini ? global.AladinGemini.getApiKey() : '';
    const stats = getUsageStats();
    const modelName = global.AladinGemini ? global.AladinGemini.MODEL_ID : 'gemini-2.5-flash';

    return (
      '<div class="admin-form">' +
        '<div class="admin-status-box">' +
          '<div>' +
            '<strong>Model:</strong> ' + escapeHtml(modelName) +
            '<div class="admin-muted">Anahtar yalnızca bu tabletin localStorage alanında saklanır.</div>' +
          '</div>' +
          '<span class="status-pill ' + (hasKey ? 'status-pill--ready' : 'status-pill--warn') + '">' +
            (hasKey ? 'Anahtar Tanımlı' : 'Yerel / Çevrimdışı Mod') +
          '</span>' +
        '</div>' +
        '<form id="adminApiKeyForm" autocomplete="off">' +
          '<label class="admin-field">' +
            '<span>Gemini API Anahtarı</span>' +
            '<div class="pin-input-row">' +
              '<input id="geminiKeyInput" class="admin-input" type="password" value="' + escapeHtml(currentKey) + '" placeholder="AIza...">' +
              '<button id="toggleKeyVisibilityBtn" class="admin-secondary-btn" type="button">Göster</button>' +
            '</div>' +
          '</label>' +
          '<div class="admin-actions-row">' +
            '<button class="send-btn" type="submit">Anahtarı Kaydet</button>' +
            '<button id="clearApiKeyBtn" class="admin-danger-btn" type="button">Anahtarı Temizle</button>' +
          '</div>' +
        '</form>' +
        '<div class="admin-stats-card">' +
          '<div><span>Toplam İstek</span><strong>' + escapeHtml(stats.requests || 0) + '</strong></div>' +
          '<div><span>Tahmini Token</span><strong>' + escapeHtml((stats.estTokens || 0).toLocaleString('tr-TR')) + '</strong></div>' +
          '<button id="resetUsageBtn" class="admin-secondary-btn" type="button">Sayacı Sıfırla</button>' +
        '</div>' +
        '<p id="adminFeedback" class="admin-feedback" hidden></p>' +
      '</div>'
    );
  }

  function renderSecurityTab() {
    return (
      '<div class="admin-form">' +
        '<form id="adminChangePinForm" class="admin-room-card" autocomplete="off">' +
          '<div class="admin-room-head"><span class="admin-room-name">Yönetici PIN Değiştir</span></div>' +
          '<div class="admin-grid-3">' +
            '<label class="admin-field"><span>Mevcut PIN</span><input class="admin-input" type="password" inputmode="numeric" name="oldPin" required></label>' +
            '<label class="admin-field"><span>Yeni PIN (min 4)</span><input class="admin-input" type="password" inputmode="numeric" name="newPin" minlength="4" maxlength="12" required></label>' +
            '<label class="admin-field"><span>Yeni PIN Tekrar</span><input class="admin-input" type="password" inputmode="numeric" name="confirmPin" minlength="4" maxlength="12" required></label>' +
          '</div>' +
          '<div class="admin-actions-row">' +
            '<button class="send-btn" type="submit">PIN Güncelle</button>' +
          '</div>' +
        '</form>' +
        '<div class="admin-room-card">' +
          '<div class="admin-room-head"><span class="admin-room-name">JSON Yedekleme ve Sıfırlama</span></div>' +
          '<div class="admin-actions-row admin-actions-wrap">' +
            '<button id="exportJsonBtn" class="admin-secondary-btn" type="button">JSON Dışa Aktar</button>' +
            '<label class="admin-secondary-btn admin-file-label">JSON İçe Aktar<input id="importJsonInput" type="file" accept="application/json,.json" hidden></label>' +
            '<button id="resetDefaultBtn" class="admin-danger-btn" type="button">Varsayılana Sıfırla</button>' +
          '</div>' +
        '</div>' +
        '<p id="adminFeedback" class="admin-feedback" hidden></p>' +
      '</div>'
    );
  }

  function persistHotelData(updatedData) {
    currentHotelData = cloneData(updatedData);
    global.localStorage.setItem(STORAGE_HOTEL_DATA, JSON.stringify(currentHotelData));
    if (typeof callbacks.onDataChanged === 'function') {
      callbacks.onDataChanged(cloneData(currentHotelData));
    }
  }

  function bindRoomsEvents(feedbackEl) {
    const form = contentEl.querySelector('#adminRoomsForm');
    if (!form) return;

    form.querySelectorAll('.occupancy-toggle').forEach(function (group) {
      group.addEventListener('click', function (event) {
        const btn = event.target.closest('button[data-status]');
        if (!btn) return;
        const status = btn.getAttribute('data-status') === 'dolu' ? 'dolu' : 'musait';
        const card = group.closest('.admin-room-card');
        if (!card) return;
        const hiddenInput = card.querySelector('input[name="doluluk"]');
        if (hiddenInput) hiddenInput.value = status;

        group.querySelectorAll('button[data-status]').forEach(function (b) {
          const active = b.getAttribute('data-status') === status;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });

        card.classList.toggle('is-full', status === 'dolu');
        card.classList.toggle('is-available', status !== 'dolu');
        showToast(feedbackEl, 'Değişiklikleri Aladin\'e yansıtmak için "Kaydet" butonuna dokunun.', 'info');
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const next = cloneData(currentHotelData);
      const cards = form.querySelectorAll('.admin-room-card');
      cards.forEach(function (card) {
        const idx = Number(card.getAttribute('data-room-index'));
        const oda = next.odalar[idx];
        if (!oda) return;
        const doluluk = card.querySelector('[name="doluluk"]').value === 'dolu' ? 'dolu' : 'musait';
        const fiyat = Number(card.querySelector('[name="gecelikFiyat"]').value);
        const notText = card.querySelector('[name="not"]').value.trim();
        const aciklama = card.querySelector('[name="aciklama"]').value.trim();

        oda.doluluk = doluluk;
        oda.gecelikFiyat = Number.isFinite(fiyat) && fiyat >= 0 ? fiyat : oda.gecelikFiyat;
        oda.fiyatMetni = formatTL(oda.gecelikFiyat);
        oda.not = notText || null;
        oda.aciklama = aciklama;
      });
      persistHotelData(next);
      showToast(feedbackEl, 'Kaydedildi! Güncel doluluk ve oda bilgileri Aladin\'e anında yansıtıldı.', 'success');
    });
  }

  function bindServicesEvents(feedbackEl) {
    const form = contentEl.querySelector('#adminServicesForm');
    if (!form) return;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const next = cloneData(currentHotelData);
      const ilaveVal = Number(form.querySelector('[name="ilaveKisi"]').value);
      const kahvaltiVal = Number(form.querySelector('[name="kahvalti"]').value);
      const cocukYas = Number(form.querySelector('[name="cocukYas"]').value);
      const cocukAciklama = form.querySelector('[name="cocukAciklama"]').value.trim();
      const karsilama = form.querySelector('[name="karsilamaMesaji"]').value.trim();

      next.ekHizmetler = next.ekHizmetler || {};
      next.ekHizmetler.ilaveKisi = Object.assign({}, next.ekHizmetler.ilaveKisi, {
        ucret: ilaveVal,
        fiyatMetni: formatTL(ilaveVal),
        aciklama: 'İlave kişi ücreti kişi başı gecelik ' + formatTL(ilaveVal) + 'dir.'
      });
      next.ekHizmetler.kahvalti = Object.assign({}, next.ekHizmetler.kahvalti, {
        ucret: kahvaltiVal,
        fiyatMetni: formatTL(kahvaltiVal),
        birim: 'kişi başı',
        aciklama: 'Kahvaltı kişi başı ' + formatTL(kahvaltiVal) + 'dir.'
      });
      next.cocukPolitikasi = {
        ucretsizYasUstSiniri: cocukYas,
        aciklama: cocukAciklama
      };
      if (karsilama) next.karsilamaMesaji = karsilama;

      persistHotelData(next);
      showToast(feedbackEl, 'Ek hizmetler ve karşılama metni güncellendi.', 'success');
    });
  }

  function bindAiEvents(feedbackEl) {
    const form = contentEl.querySelector('#adminApiKeyForm');
    const keyInput = contentEl.querySelector('#geminiKeyInput');
    const toggleBtn = contentEl.querySelector('#toggleKeyVisibilityBtn');
    const clearBtn = contentEl.querySelector('#clearApiKeyBtn');
    const resetUsageBtn = contentEl.querySelector('#resetUsageBtn');

    toggleBtn.addEventListener('click', function () {
      const hidden = keyInput.type === 'password';
      keyInput.type = hidden ? 'text' : 'password';
      toggleBtn.textContent = hidden ? 'Gizle' : 'Göster';
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!global.AladinGemini) return;
      const saved = global.AladinGemini.setApiKey(keyInput.value);
      if (saved) {
        if (typeof callbacks.onApiKeyChanged === 'function') callbacks.onApiKeyChanged();
        renderDashboard();
        const freshFeedback = contentEl.querySelector('#adminFeedback');
        showToast(freshFeedback, keyInput.value.trim() ? 'Gemini API anahtarı bu tablete kaydedildi.' : 'Anahtar boş kaydedildi; yerel mod aktif.', 'success');
      } else {
        showToast(feedbackEl, 'Anahtar kaydedilemedi (localStorage hatası).', 'error');
      }
    });

    clearBtn.addEventListener('click', function () {
      if (!global.AladinGemini) return;
      global.AladinGemini.clearApiKey();
      if (typeof callbacks.onApiKeyChanged === 'function') callbacks.onApiKeyChanged();
      renderDashboard();
      const freshFeedback = contentEl.querySelector('#adminFeedback');
      showToast(freshFeedback, 'API anahtarı temizlendi. Yerel/çevrimdışı mod aktif.', 'info');
    });

    resetUsageBtn.addEventListener('click', function () {
      if (typeof callbacks.onUsageReset === 'function') {
        callbacks.onUsageReset();
      }
      renderDashboard();
      const freshFeedback = contentEl.querySelector('#adminFeedback');
      showToast(freshFeedback, 'İstek ve tahmini token sayacı sıfırlandı.', 'success');
    });
  }

  function bindSecurityEvents(feedbackEl) {
    const pinForm = contentEl.querySelector('#adminChangePinForm');
    const exportBtn = contentEl.querySelector('#exportJsonBtn');
    const importInput = contentEl.querySelector('#importJsonInput');
    const resetBtn = contentEl.querySelector('#resetDefaultBtn');

    pinForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      const oldPin = pinForm.querySelector('[name="oldPin"]').value.trim();
      const newPin = pinForm.querySelector('[name="newPin"]').value.trim();
      const confirmPin = pinForm.querySelector('[name="confirmPin"]').value.trim();

      if (!(await verifyPin(oldPin))) {
        showToast(feedbackEl, 'Mevcut PIN hatalı.', 'error');
        return;
      }
      if (newPin.length < 4) {
        showToast(feedbackEl, 'Yeni PIN en az 4 karakter olmalıdır.', 'error');
        return;
      }
      if (newPin !== confirmPin) {
        showToast(feedbackEl, 'Yeni PIN alanları eşleşmiyor.', 'error');
        return;
      }

      try {
        await setCustomPin(newPin);
        pinForm.reset();
        showToast(feedbackEl, 'Yönetici PIN kodu başarıyla güncellendi.', 'success');
      } catch (_) {
        showToast(feedbackEl, 'PIN kaydedilemedi (localStorage hatası).', 'error');
      }
    });

    exportBtn.addEventListener('click', function () {
      const jsonStr = JSON.stringify(currentHotelData, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hotel-gelibolu-config.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast(feedbackEl, 'Yapılandırma JSON dosyası indirildi.', 'success');
    });

    importInput.addEventListener('change', function () {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (!validateImportedData(parsed)) {
            showToast(feedbackEl, 'Geçersiz JSON yapısı: odalar alanı eksik veya hatalı.', 'error');
            return;
          }
          persistHotelData(parsed);
          showToast(feedbackEl, 'JSON verisi başarıyla içe aktarıldı ve kaydedildi.', 'success');
        } catch (_) {
          showToast(feedbackEl, 'JSON dosyası okunamadı. Geçerli bir JSON seçiniz.', 'error');
        } finally {
          importInput.value = '';
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    resetBtn.addEventListener('click', async function () {
      if (!global.confirm('Tüm yönetici düzenlemeleri silinip data/hotel-default.json varsayılanlarına dönülecek. Onaylıyor musunuz?')) {
        return;
      }
      try {
        global.localStorage.removeItem(STORAGE_HOTEL_DATA);
      } catch (_) {
        /* Yoksay */
      }
      if (typeof callbacks.onResetDefault === 'function') {
        const fresh = await callbacks.onResetDefault();
        currentHotelData = cloneData(fresh);
      }
      showToast(feedbackEl, 'Otel verileri varsayılan ayarlara sıfırlandı.', 'success');
    });
  }

  function renderDashboard() {
    let tabHtml = '';
    if (activeTab === 'rooms') tabHtml = renderRoomsTab(currentHotelData || {});
    else if (activeTab === 'services') tabHtml = renderServicesTab(currentHotelData || {});
    else if (activeTab === 'ai') tabHtml = renderAiTab();
    else tabHtml = renderSecurityTab();

    contentEl.innerHTML =
      '<nav class="admin-tabs" role="tablist" aria-label="Yönetici sekmeleri">' +
        '<button type="button" role="tab" class="admin-tab' + (activeTab === 'rooms' ? ' is-active' : '') + '" data-tab="rooms">Odalar &amp; Doluluk</button>' +
        '<button type="button" role="tab" class="admin-tab' + (activeTab === 'services' ? ' is-active' : '') + '" data-tab="services">Ek Hizmetler</button>' +
        '<button type="button" role="tab" class="admin-tab' + (activeTab === 'ai' ? ' is-active' : '') + '" data-tab="ai">Gemini &amp; Kota</button>' +
        '<button type="button" role="tab" class="admin-tab' + (activeTab === 'security' ? ' is-active' : '') + '" data-tab="security">Güvenlik &amp; Veri</button>' +
      '</nav>' +
      '<div class="modal-body admin-body">' +
        tabHtml +
      '</div>' +
      '<div class="modal-footer admin-footer">' +
        '<button id="adminLogoutBtn" class="admin-secondary-btn" type="button">Oturumu Kilitle</button>' +
        '<button id="adminCloseFooterBtn" class="modal-primary-btn" type="button">Kapat</button>' +
      '</div>';

    contentEl.querySelectorAll('.admin-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeTab = btn.getAttribute('data-tab');
        renderDashboard();
      });
    });

    contentEl.querySelector('#adminLogoutBtn').addEventListener('click', function () {
      isAuthenticated = false;
      renderPinScreen();
    });
    contentEl.querySelector('#adminCloseFooterBtn').addEventListener('click', close);

    const feedbackEl = contentEl.querySelector('#adminFeedback');
    if (activeTab === 'rooms') bindRoomsEvents(feedbackEl);
    else if (activeTab === 'services') bindServicesEvents(feedbackEl);
    else if (activeTab === 'ai') bindAiEvents(feedbackEl);
    else bindSecurityEvents(feedbackEl);
  }

  function ensureDom() {
    if (!modalEl) modalEl = document.getElementById('adminModal');
    if (!contentEl) contentEl = document.getElementById('adminModalDynamic');
    return Boolean(modalEl && contentEl);
  }

  function open(hotelData) {
    if (!ensureDom()) return;
    currentHotelData = cloneData(hotelData || (callbacks.getHotelData ? callbacks.getHotelData() : {}));
    modalEl.hidden = false;
    if (typeof callbacks.onOpen === 'function') callbacks.onOpen();

    if (isAuthenticated) renderDashboard();
    else renderPinScreen();
  }

  function close() {
    if (!modalEl) return;
    modalEl.hidden = true;
    if (typeof callbacks.onClose === 'function') callbacks.onClose();
  }

  function isOpen() {
    return Boolean(modalEl && !modalEl.hidden);
  }

  function init(options) {
    callbacks = options || {};
    modalEl = document.getElementById('adminModal');
    contentEl = document.getElementById('adminModalDynamic');
    const closeBtn = document.getElementById('closeAdminModalBtn');

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (modalEl) {
      modalEl.addEventListener('click', function (event) {
        if (event.target === modalEl) close();
      });
    }
  }

  global.AladinAdmin = {
    STORAGE_HOTEL_DATA: STORAGE_HOTEL_DATA,
    DEFAULT_PIN: DEFAULT_PIN,
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    updateHotelData: function (data) {
      currentHotelData = cloneData(data);
    }
  };
})(window);
