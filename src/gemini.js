/* ==========================================================================
   Hotel Gelibolu - Aladin Gemini Flash Module (src/gemini.js)
   Model: gemini-2.5-flash | TR & EN destekli | Çevrimdışı JSON fallback
   ========================================================================== */
(function (global) {
  'use strict';

  const MODEL_ID = 'gemini-2.5-flash';
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const STORAGE_API_KEY = 'aladin_gemini_api_key_v1';
  const MAX_HISTORY_TURNS = 3;
  const MAX_OUTPUT_TOKENS = 240;
  const REQUEST_TIMEOUT_MS = 9000;

  const OCCUPANCY_LABELS = {
    tr: {
      musait: 'Bugün Müsait',
      sinirli: 'Bugün Sınırlı Müsait',
      dolu: 'Bugün Dolu'
    },
    en: {
      musait: 'Available Today',
      sinirli: 'Limited Availability Today',
      dolu: 'Full Today'
    }
  };

  const ROOM_NAMES_EN = {
    standard: 'Standard Room',
    deluxe: 'Deluxe Room',
    cati: 'Attic Room'
  };

  function normalizeLang(lang) {
    return String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'tr';
  }

  function getApiKey() {
    try {
      const fromStorage = global.localStorage.getItem(STORAGE_API_KEY);
      if (fromStorage && fromStorage.trim()) return fromStorage.trim();
    } catch (_) {
      /* Yoksay */
    }
    const meta = document.querySelector('meta[name="aladin-gemini-key"]');
    if (meta && meta.content && meta.content.trim()) return meta.content.trim();
    if (global.ALADIN_CONFIG && typeof global.ALADIN_CONFIG.geminiApiKey === 'string') {
      const cfgKey = global.ALADIN_CONFIG.geminiApiKey.trim();
      if (cfgKey) return cfgKey;
    }
    return '';
  }

  function setApiKey(key) {
    const cleaned = String(key || '').trim();
    try {
      if (cleaned) global.localStorage.setItem(STORAGE_API_KEY, cleaned);
      else global.localStorage.removeItem(STORAGE_API_KEY);
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearApiKey() {
    return setApiKey('');
  }

  function hasApiKey() {
    return Boolean(getApiKey());
  }

  function formatOccupancy(value, lang) {
    const code = normalizeLang(lang);
    const dict = OCCUPANCY_LABELS[code] || OCCUPANCY_LABELS.tr;
    return dict[value] || (code === 'en' ? 'Please ask the manager' : 'Bilgi için yöneticiye danışın');
  }

  function getRoomDisplayName(oda, lang) {
    if (normalizeLang(lang) === 'en' && oda && oda.id && ROOM_NAMES_EN[oda.id]) {
      return ROOM_NAMES_EN[oda.id];
    }
    return (oda && oda.ad) || '';
  }

  function formatCurrency(price, fallbackText, lang) {
    const code = normalizeLang(lang);
    if (typeof price === 'number' && Number.isFinite(price)) {
      if (code === 'en') {
        return price.toLocaleString('en-US') + ' Turkish lira';
      }
      return price.toLocaleString('tr-TR') + ' TL';
    }
    if (code === 'en' && typeof fallbackText === 'string') {
      return fallbackText
        .replace(/(\d{1,3})\.(\d{3})\b/g, '$1,$2')
        .replace(/\b(?:TL|TRY)\b/gi, 'Turkish lira')
        .replace(/₺/g, ' Turkish lira');
    }
    return fallbackText || '-';
  }

  function buildSystemPrompt(hotelData, lang) {
    const code = normalizeLang(lang);
    const data = hotelData || {};
    const roomList = data.odalar || [];
    const musaitList = roomList.filter(function (o) { return o.doluluk !== 'dolu'; });
    const doluList = roomList.filter(function (o) { return o.doluluk === 'dolu'; });
    const ilave = data.ekHizmetler && data.ekHizmetler.ilaveKisi;
    const kahvalti = data.ekHizmetler && data.ekHizmetler.kahvalti;
    const cocuk = data.cocukPolitikasi;

    if (code === 'en') {
      const roomsEn = roomList.map(function (oda) {
        const name = getRoomDisplayName(oda, 'en');
        const price = formatCurrency(oda.gecelikFiyat, oda.fiyatMetni, 'en');
        const occ = formatOccupancy(oda.doluluk, 'en');
        const note = oda.id === 'cati' && oda.not ? ' | Important note: Low ceiling (attic room).' : (oda.not ? ' | Note: ' + oda.not : '');
        return '- ' + name + ': ' + price + '/night | Status: ' + occ + note;
      }).join('\n');

      const availEn = musaitList.length
        ? musaitList.map(function (o) {
            const note = o.id === 'cati' && o.not ? ' (low ceiling)' : '';
            return getRoomDisplayName(o, 'en') + ' - ' + formatCurrency(o.gecelikFiyat, o.fiyatMetni, 'en') + '/night' + note;
          }).join(', ')
        : 'None (all rooms appear full today)';

      const fullEn = doluList.length
        ? doluList.map(function (o) { return getRoomDisplayName(o, 'en'); }).join(', ')
        : 'None (all rooms appear available today)';

      const childAge = cocuk && cocuk.ucretsizYasUstSiniri != null ? cocuk.ucretsizYasUstSiniri : 7;

      return [
        'You are Aladin, the friendly, warm, professional reception assistant at Hotel Gelibolu in Gallipoli (Gelibolu), Turkey.',
        'Always reply strictly in clear, natural spoken ENGLISH.',
        'Keep your answer SHORT (maximum 2-3 sentences) because it will be read aloud by text-to-speech. Do NOT use markdown symbols (*, #, -) or bullet points.',
        'Always write prices in English format like "4,000 Turkish lira" (use a comma for thousands, never a dot, and say "Turkish lira" instead of "TL").',
        '',
        'LIVE HOTEL DATA:',
        roomsEn || '- Room data unavailable.',
        'AVAILABLE TODAY: ' + availEn,
        'FULL TODAY: ' + fullEn,
        '- Extra guest: ' + (ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni, 'en') : '500 Turkish lira') + ' per night',
        '- Breakfast: ' + (kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni, 'en') : '500 Turkish lira') + ' per person',
        '- Child policy: Children under age ' + childAge + ' stay free.',
        '',
        'GALLIPOLI (GELİBOLU) SIGHTSEEING TIPS:',
        'Gallipoli Peninsula Historical National Park, Gelibolu Lighthouse and Seaside Promenade, Piri Reis Museum, Mevlevihane, Hamzakoy and Güneyli beaches, and local sardines & cheese halva.',
        '',
        'STRICT RULES (NEVER BREAK):',
        '1. Never make reservations, confirm bookings, hold rooms, or ask for payment/card details yourself.',
        '2. When asked about availability ("Do you have any rooms tonight?"), clearly state which rooms are FULL today and which are AVAILABLE today with their nightly rates (include the low-ceiling note for the Attic Room). Always direct the guest to the hotel manager for final availability and booking.',
        '3. Do not invent facts outside the data above; direct unknown requests to the hotel manager.'
      ].join('\n');
    }

    const odalar = roomList.map(function (oda) {
      const fiyat = formatCurrency(oda.gecelikFiyat, oda.fiyatMetni);
      const doluluk = formatOccupancy(oda.doluluk, 'tr');
      const note = oda.not ? ' | Önemli not: ' + oda.not : '';
      return '- ' + oda.ad + ': ' + fiyat + '/gece | Bugünkü durum: ' + doluluk + ' | ' + (oda.aciklama || '') + note;
    }).join('\n');

    const musaitText = musaitList.length
      ? musaitList.map(function (o) {
          const note = o.not ? ' (' + o.not + ')' : '';
          return o.ad + ' - ' + formatCurrency(o.gecelikFiyat, o.fiyatMetni) + '/gece' + note;
        }).join(', ')
      : 'Yok (tüm odalar bugün dolu görünüyor)';

    const doluText = doluList.length
      ? doluList.map(function (o) { return o.ad; }).join(', ')
      : 'Yok (tüm odalar bugün müsait görünüyor)';

    const gezi = (data.geliboluGeziOnerileri || []).map(function (g) {
      return '- ' + g.baslik + ': ' + g.aciklama;
    }).join('\n');

    const kural = (data.kesinKurallar && data.kesinKurallar.rezervasyonKurali)
      || 'Yapay zekâ kendi kendine rezervasyon yapmaz; kesin müsaitlik ve rezervasyon için yöneticiye yönlendirir.';

    return [
      'Sen Hotel Gelibolu\'nun tablet resepsiyon asistanı Aladin\'sin. Kibar, sıcak, net ve profesyonel bir Türk resepsiyon görevlisi gibi konuş.',
      'Yanıtların sesli okunacağı için KISA (en fazla 2-3 cümle), doğal ve akıcı Türkçe olsun. Markdown sembolleri (*, #, -) veya madde işaretleri kullanma.',
      '',
      'GÜNCEL OTEL VERİLERİ:',
      odalar || '- Oda bilgisi tanımlı değil.',
      'BUGÜNKÜ MÜSAİT ODALAR: ' + musaitText,
      'BUGÜNKÜ DOLU ODALAR: ' + doluText,
      '- İlave kişi: ' + (ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni) : '500 TL'),
      '- Kahvaltı (kişi başı): ' + (kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni) : '500 TL'),
      '- Çocuk politikası: ' + (cocuk ? cocuk.aciklama : '7 yaşından küçük çocuklar ücretsizdir.'),
      '',
      'GELİBOLU GEZİ ÖNERİLERİ:',
      gezi || '- Gelibolu Yarımadası Tarihi Milli Parkı, Gelibolu Feneri, Piri Reis Müzesi.',
      '',
      'KESİN KURALLAR (ASLA İHLAL ETME):',
      '1. ' + kural,
      '2. Kesinlikle kendi kendine rezervasyon yapma, oda ayırma, rezervasyon onayı verme veya ödeme/kart bilgisi isteme.',
      '3. Misafir "Bugün boş oda var mı?" veya müsaitlik sorduğunda, BUGÜN DOLU olan odaları açıkça dolu olarak belirt, BUGÜN MÜSAİT olan odaları ise gecelik fiyatlarıyla (Çatı Odası ise alçak tavan notuyla) uygun olarak söyle; kesin müsaitlik ve rezervasyon için mutlaka otel yöneticisine yönlendir.',
      '4. Emin olmadığın veya otel verilerinde bulunmayan konularda bilgi uydurma; resepsiyon yöneticimize yönlendir.'
    ].join('\n');
  }

  function buildLocalReplyEn(rawQuery, hotelData) {
    const q = String(rawQuery || '').toLowerCase().trim();
    const data = hotelData || {};

    if (!data.odalar || !data.odalar.length) {
      return 'Hotel data has not loaded yet. Please ask our reception manager for assistance.';
    }

    const odalar = data.odalar;
    const standard = odalar.find(function (o) { return o.id === 'standard'; });
    const deluxe = odalar.find(function (o) { return o.id === 'deluxe'; });
    const cati = odalar.find(function (o) { return o.id === 'cati'; });
    const ilave = data.ekHizmetler && data.ekHizmetler.ilaveKisi;
    const kahvalti = data.ekHizmetler && data.ekHizmetler.kahvalti;
    const cocuk = data.cocukPolitikasi;
    const childAge = cocuk && cocuk.ucretsizYasUstSiniri != null ? cocuk.ucretsizYasUstSiniri : 7;
    const redirect = 'For confirmed availability and reservations, please contact our hotel manager directly.';

    if (/^(hi|hello|hey|good morning|good afternoon|good evening)/.test(q)) {
      return 'Hello, welcome to Hotel Gelibolu! I am the reception assistant. How may I help you?';
    }

    if (/thank|thanks|appreciate/.test(q)) {
      return 'You are very welcome! Please let me know if there is anything else I can help you with.';
    }

    if (/reserv|book|availab|empty|vacan|tonight|today.*room|free room|stay tonight/.test(q)) {
      const avail = odalar.filter(function (o) { return o.doluluk !== 'dolu'; });
      const full = odalar.filter(function (o) { return o.doluluk === 'dolu'; });
      const parts = [];

      if (avail.length) {
        const list = avail.map(function (o) {
          const note = o.id === 'cati' && o.not ? ' (low ceiling)' : '';
          return getRoomDisplayName(o, 'en') + ' at ' + formatCurrency(o.gecelikFiyat, o.fiyatMetni, 'en') + note;
        }).join(', ');
        parts.push('Rooms currently available today: ' + list + '.');
      } else {
        parts.push('All of our rooms appear to be full today.');
      }

      if (full.length && avail.length) {
        const fullNames = full.map(function (o) { return getRoomDisplayName(o, 'en'); }).join(', ');
        parts.push('Rooms currently full today: ' + fullNames + '.');
      }

      parts.push(redirect);
      return parts.join(' ');
    }

    if (/attic|roof|ceiling|çatı|cati/.test(q) && cati) {
      return 'Our Attic Room is ' + formatCurrency(cati.gecelikFiyat, cati.fiyatMetni, 'en') + ' per night and is '
        + formatOccupancy(cati.doluluk, 'en').toLowerCase() + '. Please note that it has a low ceiling. ' + redirect;
    }

    if (/deluxe/.test(q) && deluxe) {
      return 'Our Deluxe Room is ' + formatCurrency(deluxe.gecelikFiyat, deluxe.fiyatMetni, 'en') + ' per night and is '
        + formatOccupancy(deluxe.doluluk, 'en').toLowerCase() + '. ' + redirect;
    }

    if (/standard/.test(q) && standard) {
      return 'Our Standard Room is ' + formatCurrency(standard.gecelikFiyat, standard.fiyatMetni, 'en') + ' per night and is '
        + formatOccupancy(standard.doluluk, 'en').toLowerCase() + '. ' + redirect;
    }

    if (/breakfast|extra|guest|person|bed/.test(q)) {
      const bf = kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni, 'en') : '500 Turkish lira';
      const ex = ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni, 'en') : '500 Turkish lira';
      return 'Breakfast is ' + bf + ' per person, and an extra guest is ' + ex + ' per night. Children under age ' + childAge + ' stay free.';
    }

    if (/child|kid|baby|age|free/.test(q)) {
      const bf = kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni, 'en') : '500 Turkish lira';
      const ex = ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni, 'en') : '500 Turkish lira';
      return 'Children under age ' + childAge + ' stay free. Breakfast is ' + bf + ' per person and an extra guest is ' + ex + ' per night.';
    }

    if (/gallipoli|gelibolu|visit|see|tour|sight|beach|museum|food|eat|sardine/.test(q)) {
      return 'Top places to visit in Gallipoli include the Gallipoli Peninsula Historical National Park, Gelibolu Lighthouse and Seaside Promenade, Piri Reis Museum, Mevlevihane, and Hamzakoy Beach. We also recommend trying the famous local sardines and cheese halva.';
    }

    if (/room|price|rate|cost|how much/.test(q)) {
      const list = odalar.map(function (o) {
        const extra = o.id === 'cati' ? ' (low ceiling)' : '';
        return getRoomDisplayName(o, 'en') + ' ' + formatCurrency(o.gecelikFiyat, o.fiyatMetni, 'en') + extra + ', ' + formatOccupancy(o.doluluk, 'en').toLowerCase();
      }).join('; ');
      const bf = kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni, 'en') : '500 Turkish lira';
      const ex = ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni, 'en') : '500 Turkish lira';
      return 'Our nightly room rates: ' + list + '. Breakfast is ' + bf + ' per person, extra guest is ' + ex + ', and children under ' + childAge + ' stay free. ' + redirect;
    }

    return 'I can help you with room rates, today\'s availability, our Attic Room note, breakfast and extra guest fees, child policy, and Gallipoli sightseeing tips. ' + redirect;
  }

  function buildLocalReply(rawQuery, hotelData, lang) {
    if (normalizeLang(lang) === 'en') {
      return buildLocalReplyEn(rawQuery, hotelData);
    }

    const q = String(rawQuery || '').toLocaleLowerCase('tr-TR').trim();
    const data = hotelData || {};

    if (!data.odalar || !data.odalar.length) {
      return 'Otel verileri henüz yüklenemedi. Lütfen resepsiyon yöneticimizden bilgi alınız.';
    }

    const odalar = data.odalar;
    const standard = odalar.find(function (o) { return o.id === 'standard'; });
    const deluxe = odalar.find(function (o) { return o.id === 'deluxe'; });
    const cati = odalar.find(function (o) { return o.id === 'cati'; });
    const ilave = data.ekHizmetler && data.ekHizmetler.ilaveKisi;
    const kahvalti = data.ekHizmetler && data.ekHizmetler.kahvalti;
    const cocuk = data.cocukPolitikasi;
    const gezi = data.geliboluGeziOnerileri || [];
    const yonlendirme = (data.kesinKurallar && data.kesinKurallar.yonlendirmeMesaji)
      || 'Kesin müsaitlik bilgisi ve rezervasyon işlemleri için lütfen otel yöneticimizle iletişime geçiniz.';

    if (/merhaba|selam|iyi günler|iyi akşamlar|günaydın|nasılsın/.test(q)) {
      return data.karsilamaMesaji || 'Merhaba, otelimize hoş geldiniz! Size nasıl yardımcı olabilirim?';
    }

    if (/teşekkür|sağ ol|sag ol|eyvallah/.test(q)) {
      return 'Rica ederim, keyifli bir konaklama dilerim. Başka bir konuda yardımcı olmamı ister misiniz?';
    }

    if (/rezervasyon|ayırt|ayirt|müsait|musait|boş|bos|yer var|oda var|doluluk|bugün.*oda|oda tut|kayıt|kayit|fiyat teklif/.test(q)) {
      const musaitOdalar = odalar.filter(function (o) { return o.doluluk !== 'dolu'; });
      const doluOdalar = odalar.filter(function (o) { return o.doluluk === 'dolu'; });
      const parts = [];

      if (musaitOdalar.length) {
        const musaitMetin = musaitOdalar.map(function (o) {
          const fiyat = formatCurrency(o.gecelikFiyat, o.fiyatMetni);
          const note = o.id === 'cati' && o.not ? ' (alçak tavanlı)' : '';
          return o.ad + ' ' + fiyat + note;
        }).join(', ');
        parts.push('Bugün müsait görünen odalarımız: ' + musaitMetin + '.');
      } else {
        parts.push('Bugün tüm odalarımız sistemde dolu görünmektedir.');
      }

      if (doluOdalar.length && musaitOdalar.length) {
        const doluMetin = doluOdalar.map(function (o) { return o.ad; }).join(', ');
        parts.push('Bugün dolu olan odalarımız: ' + doluMetin + '.');
      }

      parts.push(yonlendirme);
      return parts.join(' ');
    }

    if (/çatı|cati|tavan/.test(q) && cati) {
      return cati.ad + ' gecelik ' + formatCurrency(cati.gecelikFiyat, cati.fiyatMetni)
        + ' olup ' + formatOccupancy(cati.doluluk, 'tr').toLocaleLowerCase('tr-TR') + ' durumdadır. '
        + 'Not: ' + (cati.not || 'Alçak tavanlıdır.') + ' Kesin müsaitlik ve rezervasyon için yöneticimize yönlendirebilirim.';
    }

    if (/deluxe/.test(q) && deluxe) {
      return deluxe.ad + ' gecelik ' + formatCurrency(deluxe.gecelikFiyat, deluxe.fiyatMetni)
        + ' olup ' + formatOccupancy(deluxe.doluluk, 'tr').toLocaleLowerCase('tr-TR') + ' durumdadır. '
        + (deluxe.aciklama ? deluxe.aciklama + ' ' : '') + 'Kesin müsaitlik ve rezervasyon için yöneticimize danışabilirsiniz.';
    }

    if (/standard|standart/.test(q) && standard) {
      return standard.ad + ' gecelik ' + formatCurrency(standard.gecelikFiyat, standard.fiyatMetni)
        + ' olup ' + formatOccupancy(standard.doluluk, 'tr').toLocaleLowerCase('tr-TR') + ' durumdadır. '
        + (standard.aciklama ? standard.aciklama + ' ' : '') + 'Kesin müsaitlik ve rezervasyon için yöneticimize danışabilirsiniz.';
    }

    if (/kahvaltı|kahvalti|ilave|ek kişi|ek kisi|ekstra|yatak/.test(q)) {
      const parts = [];
      if (kahvalti) parts.push('Kahvaltı kişi başı ' + formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni) + 'dir.');
      if (ilave) parts.push('İlave kişi ücreti ' + formatCurrency(ilave.ucret, ilave.fiyatMetni) + 'dir.');
      if (cocuk) parts.push(cocuk.aciklama);
      return parts.join(' ');
    }

    if (/çocuk|cocuk|bebek|yaş|yas|ücretsiz|ucretsiz/.test(q) && cocuk) {
      return cocuk.aciklama + ' Ayrıca kahvaltı kişi başı '
        + (kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni) : '500 TL')
        + ', ilave kişi ise ' + (ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni) : '500 TL') + 'dir.';
    }

    if (/gelibolu|gezi|gezilecek|öneri|oneri|sahil|müze|muze|yemek|sardalya|nerede|tur/.test(q) && gezi.length) {
      const picks = gezi.slice(0, 4).map(function (g) { return g.baslik; }).join(', ');
      return 'Gelibolu için öne çıkan önerilerimiz: ' + picks + '. Detaylı yol tarifi ve yerel tavsiyeler için yöneticimizden de destek alabilirsiniz.';
    }

    if (/oda|fiyat|ücret|ucret|gecelik|kaç|kac|doluluk/.test(q)) {
      const list = odalar.map(function (o) {
        const extra = o.id === 'cati' ? ' (alçak tavanlı)' : '';
        return o.ad + ' ' + formatCurrency(o.gecelikFiyat, o.fiyatMetni) + extra + ' [' + formatOccupancy(o.doluluk, 'tr') + ']';
      }).join(', ');
      const kahvaltiFiyat = kahvalti ? formatCurrency(kahvalti.ucret, kahvalti.fiyatMetni) : '500 TL';
      const ilaveFiyat = ilave ? formatCurrency(ilave.ucret, ilave.fiyatMetni) : '500 TL';
      const cocukBilgi = cocuk ? cocuk.aciklama : '7 yaşından küçük çocuklar ücretsizdir.';
      return 'Güncel oda bilgilerimiz: ' + list + '. Kahvaltı kişi başı ' + kahvaltiFiyat
        + ', ilave kişi ' + ilaveFiyat + '. ' + cocukBilgi
        + ' Kesin müsaitlik ve rezervasyon için yöneticimize yönlendiririm.';
    }

    return 'Size oda fiyatlarımız, doluluk ön bilgimiz, çatı odası notumuz, kahvaltı ve ilave kişi ücretleri, çocuk politikamız ve Gelibolu gezi önerileri hakkında yardımcı olabilirim. Kesin müsaitlik ve rezervasyon için otel yöneticimize yönlendiriyoruz.';
  }

  function estimateTokens(text) {
    return Math.max(1, Math.ceil(String(text || '').length / 4));
  }

  function trimHistory(history) {
    if (!Array.isArray(history)) return [];
    const maxItems = MAX_HISTORY_TURNS * 2;
    return history.slice(-maxItems).filter(function (entry) {
      return entry && (entry.role === 'user' || entry.role === 'model') && typeof entry.text === 'string' && entry.text.trim();
    });
  }

  function extractReplyText(payload) {
    const candidates = payload && payload.candidates;
    if (!Array.isArray(candidates) || !candidates.length) return '';
    const parts = candidates[0] && candidates[0].content && candidates[0].content.parts;
    if (!Array.isArray(parts)) return '';
    return parts
      .filter(function (part) { return !part.thought && typeof part.text === 'string'; })
      .map(function (part) { return part.text; })
      .join(' ')
      .replace(/[*_#`]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function ask(userMessage, options) {
    const opts = options || {};
    const langCode = normalizeLang(opts.lang);
    const hotelData = opts.hotelData || {};
    const apiKey = getApiKey();
    const cleanQuery = String(userMessage || '').trim();

    if (!cleanQuery) {
      return {
        text: langCode === 'en' ? 'I could not hear your question. Please try again.' : 'Sorunuzu duyamadım, lütfen tekrar deneyin.',
        source: 'local',
        reason: 'empty-input',
        usage: { promptTokens: 0, candidateTokens: 0, totalTokens: 0 }
      };
    }

    if (!apiKey || (global.navigator && global.navigator.onLine === false)) {
      const localText = buildLocalReply(cleanQuery, hotelData, langCode);
      return {
        text: localText,
        source: 'local',
        reason: !apiKey ? 'no-api-key' : 'offline',
        usage: {
          promptTokens: estimateTokens(cleanQuery),
          candidateTokens: estimateTokens(localText),
          totalTokens: estimateTokens(cleanQuery) + estimateTokens(localText)
        }
      };
    }

    const systemPrompt = buildSystemPrompt(hotelData, langCode);
    const trimmedHistory = trimHistory(opts.history);
    const contents = trimmedHistory.map(function (item) {
      return { role: item.role, parts: [{ text: item.text }] };
    });
    contents.push({ role: 'user', parts: [{ text: cleanQuery }] });

    const controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    const timeoutId = controller
      ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS)
      : null;

    try {
      const response = await fetch(API_BASE + MODEL_ID + ':generateContent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: contents,
          generationConfig: {
            temperature: 0.45,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            thinkingConfig: { thinkingBudget: 0 }
          }
        })
      });

      if (timeoutId) clearTimeout(timeoutId);
      if (!response.ok) throw new Error('HTTP ' + response.status);

      const payload = await response.json();
      const text = extractReplyText(payload);
      if (!text) throw new Error('EMPTY_MODEL_RESPONSE');

      const meta = payload && payload.usageMetadata ? payload.usageMetadata : null;
      const promptTokens = meta && meta.promptTokenCount ? meta.promptTokenCount : estimateTokens(systemPrompt + cleanQuery);
      const candidateTokens = meta && meta.candidatesTokenCount ? meta.candidatesTokenCount : estimateTokens(text);
      const totalTokens = meta && meta.totalTokenCount ? meta.totalTokenCount : (promptTokens + candidateTokens);

      return {
        text: text,
        source: 'gemini',
        reason: 'ok',
        usage: { promptTokens: promptTokens, candidateTokens: candidateTokens, totalTokens: totalTokens }
      };
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      const fallbackText = buildLocalReply(cleanQuery, hotelData, langCode);
      return {
        text: fallbackText,
        source: 'local',
        reason: err && err.name === 'AbortError' ? 'timeout' : 'network-or-api-error',
        usage: {
          promptTokens: estimateTokens(cleanQuery),
          candidateTokens: estimateTokens(fallbackText),
          totalTokens: estimateTokens(cleanQuery) + estimateTokens(fallbackText)
        }
      };
    }
  }

  global.AladinGemini = {
    MODEL_ID: MODEL_ID,
    STORAGE_API_KEY: STORAGE_API_KEY,
    MAX_HISTORY_TURNS: MAX_HISTORY_TURNS,
    getApiKey: getApiKey,
    setApiKey: setApiKey,
    clearApiKey: clearApiKey,
    hasApiKey: hasApiKey,
    buildSystemPrompt: buildSystemPrompt,
    buildLocalReply: buildLocalReply,
    ask: ask
  };
})(window);
