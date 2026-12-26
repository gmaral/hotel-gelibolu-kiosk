/* ==========================================================================
   Hotel Gelibolu - Aladin Main Controller (src/app.js)
   Ekran durumları: idle | greeting | listening | speaking | admin
   Diller: TR / EN
   ========================================================================== */
(function (global) {
  'use strict';

  const STORAGE_HOTEL_DATA = 'aladin_hotel_data_v1';
  const STORAGE_USAGE_STATS = 'aladin_usage_stats_v1';
  const STORAGE_LANG = 'aladin_lang_v1';
  const MAX_QUESTIONS_PER_SESSION = 15;

  const STATES = {
    IDLE: 'idle',
    GREETING: 'greeting',
    LISTENING: 'listening',
    SPEAKING: 'speaking',
    ADMIN: 'admin'
  };

  const I18N = {
    tr: {
      subtitle: 'Aladin Resepsiyon',
      adminBtn: 'Yönetici Girişi',
      localMode: 'Yerel Mod',
      greeting: 'Merhaba, otelimize hoş geldiniz! Ben resepsiyon görevlisiyim. Size nasıl yardımcı olabilirim?',
      statusReady: 'Hazır',
      statusGreeting: 'Karşılama',
      statusListening: 'Dinleniyor...',
      statusSpeaking: 'Konuşuyor',
      statusThinking: 'Yanıt hazırlanıyor',
      statusAdmin: 'Yönetici',
      statusTextMode: 'Yazılı Mod',
      statusNoData: 'Çevrimdışı Veri Yok',
      bellIdle: 'DANIŞMAYA<br>BAĞLAN',
      bellListening: 'DİNLİYORUM<br>BİTİR',
      bellSpeaking: 'KONUŞUYOR<br>SÖZ AL',
      hintIdle: 'Zile dokunun ve konuşmaya başlayın.',
      hintGreeting: 'Hoş geldiniz! Söz almak için zile dokunabilirsiniz.',
      hintListening: 'Sizi dinliyorum... Bitirmek için zile tekrar dokunun.',
      hintSpeaking: 'Aladin yanıtlıyor... Yeni soru için zile dokunabilirsiniz.',
      hintAdmin: 'Yönetici paneli açık.',
      toggleFallback: 'Yazılı Sor',
      fallbackTitle: 'Yazılı Destek & Hızlı Sorular',
      fallbackNotice: 'Mikrofon kullanılamadığında aşağıdaki soruları seçebilir veya yazabilirsiniz.',
      fallbackNewSession: 'Yeni oturum başlatıldı. Sorularınızı sorabilir veya yazabilirsiniz.',
      fallbackLimit: 'Oturum limiti doldu (15/15).',
      fallbackNoVoice: 'Bu cihazda mikrofon tanıma desteklenmiyor. Yazılı destek açıldı.',
      fallbackNoVoiceModule: 'Ses modülü yüklenemedi. Yazılı destek üzerinden sorabilirsiniz.',
      speechNoVoice: 'Tarayıcınızda sesli algılama desteklenmiyor. Aşağıdaki hızlı soru butonlarını veya metin girişini kullanabilirsiniz.',
      thinking: 'Düşünüyorum, lütfen bir saniye bekleyin...',
      limitReached: 'Bu oturumdaki 15 soru sınırına ulaştınız. Yeni bir oturum başlatabilir veya resepsiyon yöneticimizle görüşebilirsiniz.',
      noReply: 'Şu anda yanıt oluşturulamadı. Lütfen resepsiyon yöneticimize danışın.',
      noGemini: 'Yapay zekâ modülü yüklenemedi. Lütfen resepsiyon yöneticimizden destek alınız.',
      youPrefix: 'Siz: "',
      listeningPrefix: 'Dinleniyor: "',
      questionsLeft: function (n) { return 'Kalan soru: ' + n + '/' + MAX_QUESTIONS_PER_SESSION; },
      newSession: 'Yeni Oturum',
      inputPlaceholder: 'Örn: Deluxe oda fiyatı ne kadar?',
      sendBtn: 'Gönder',
      chips: [
        { label: 'Bugün Boş Oda Var mı?', q: 'Bugün boş oda var mı?', accent: true },
        { label: 'Oda Fiyatları', q: 'Oda fiyatları neler?' },
        { label: 'Çatı Odası', q: 'Çatı odası hakkında bilgi alabilir miyim?' },
        { label: 'Kahvaltı & İlave Kişi', q: 'Kahvaltı ve ilave kişi ücreti ne kadar?' },
        { label: 'Çocuk Politikası', q: 'Çocuk konaklama politikası nedir?' },
        { label: 'Gelibolu Gezi Önerileri', q: 'Gelibolu gezi önerileriniz neler?' },
        { label: 'Rezervasyon', q: 'Rezervasyon yapmak istiyorum.', accent: true }
      ]
    },
    en: {
      subtitle: 'Aladin Reception',
      adminBtn: 'Admin Login',
      localMode: 'Local Mode',
      greeting: 'Hello, welcome to Hotel Gelibolu! I am the reception assistant. How may I help you?',
      statusReady: 'Ready',
      statusGreeting: 'Welcome',
      statusListening: 'Listening...',
      statusSpeaking: 'Speaking',
      statusThinking: 'Thinking',
      statusAdmin: 'Admin',
      statusTextMode: 'Text Mode',
      statusNoData: 'Offline Data Missing',
      bellIdle: 'CONNECT TO<br>RECEPTION',
      bellListening: 'LISTENING<br>FINISH',
      bellSpeaking: 'SPEAKING<br>INTERRUPT',
      hintIdle: 'Tap the bell and start speaking.',
      hintGreeting: 'Welcome! Tap the bell anytime to speak.',
      hintListening: 'Listening... Tap the bell again when finished.',
      hintSpeaking: 'Aladin is replying... Tap the bell to ask again.',
      hintAdmin: 'Admin panel is open.',
      toggleFallback: 'Type Question',
      fallbackTitle: 'Text Support & Quick Questions',
      fallbackNotice: 'If the microphone is unavailable, tap a quick question or type below.',
      fallbackNewSession: 'New session started. Feel free to ask or type your questions.',
      fallbackLimit: 'Session limit reached (15/15).',
      fallbackNoVoice: 'Speech recognition is not supported on this device. Text support opened.',
      fallbackNoVoiceModule: 'Voice module could not load. Please use text support.',
      speechNoVoice: 'Speech recognition is not supported in this browser. Please use the quick questions or type below.',
      thinking: 'Thinking, just a moment please...',
      limitReached: 'You have reached the 15-question limit for this session. Start a new session or ask our reception manager.',
      noReply: 'Could not generate a reply right now. Please contact our reception manager.',
      noGemini: 'AI module failed to load. Please contact our reception manager.',
      youPrefix: 'You: "',
      listeningPrefix: 'Listening: "',
      questionsLeft: function (n) { return 'Questions left: ' + n + '/' + MAX_QUESTIONS_PER_SESSION; },
      newSession: 'New Session',
      inputPlaceholder: 'e.g. How much is the Deluxe Room?',
      sendBtn: 'Send',
      chips: [
        { label: 'Available Today?', q: 'Do you have any available rooms today?', accent: true },
        { label: 'Room Rates', q: 'What are your room prices?' },
        { label: 'Attic Room', q: 'Tell me about the Attic Room.' },
        { label: 'Breakfast & Extra Guest', q: 'How much are breakfast and an extra guest?' },
        { label: 'Child Policy', q: 'What is your child policy?' },
        { label: 'Gallipoli Tips', q: 'What places do you recommend visiting in Gallipoli?' },
        { label: 'Reservation', q: 'I would like to make a reservation.', accent: true }
      ]
    }
  };

  let currentLang = 'tr';
  let currentState = STATES.IDLE;
  let defaultHotelData = null;
  let hotelData = null;
  let conversationHistory = [];
  let sessionQuestionCount = 0;
  let isProcessingQuestion = false;
  let activeSpeechToken = 0;
  let initialized = false;
  let dom = {};

  function t() {
    return I18N[currentLang] || I18N.tr;
  }

  function loadSavedLang() {
    try {
      const saved = global.localStorage.getItem(STORAGE_LANG);
      return saved === 'en' ? 'en' : 'tr';
    } catch (_) {
      return 'tr';
    }
  }

  function saveLang(lang) {
    try {
      global.localStorage.setItem(STORAGE_LANG, lang);
    } catch (_) {
      /* Yoksay */
    }
  }

  function cacheDom() {
    dom = {
      shell: document.querySelector('.kiosk-shell'),
      brandSubtitle: document.getElementById('brandSubtitle'),
      langTrBtn: document.getElementById('langTrBtn'),
      langEnBtn: document.getElementById('langEnBtn'),
      adminBtnLabel: document.getElementById('adminBtnLabel'),
      heroImage: document.getElementById('receptionistImage'),
      speechBubble: document.getElementById('speechBubble'),
      speechSpeaker: document.getElementById('speechSpeaker'),
      speechText: document.getElementById('speechText'),
      userTranscript: document.getElementById('userTranscript'),
      connectionStatus: document.getElementById('connectionStatus'),
      speakingIndicator: document.getElementById('speakingIndicator'),
      modeBadge: document.getElementById('modeBadge'),
      connectBellBtn: document.getElementById('connectBellBtn'),
      bellLabel: document.getElementById('bellLabel'),
      hintText: document.getElementById('hintText'),
      adminLoginBtn: document.getElementById('adminLoginBtn'),
      fallbackPanel: document.getElementById('fallbackPanel'),
      fallbackTitle: document.getElementById('fallbackTitle'),
      toggleFallbackBtn: document.getElementById('toggleFallbackBtn'),
      toggleFallbackLabel: document.getElementById('toggleFallbackLabel'),
      closeFallbackBtn: document.getElementById('closeFallbackBtn'),
      fallbackNotice: document.getElementById('fallbackNotice'),
      sessionCounter: document.getElementById('sessionCounter'),
      newSessionBtn: document.getElementById('newSessionBtn'),
      quickQuestions: document.getElementById('quickQuestions'),
      textQuestionForm: document.getElementById('textQuestionForm'),
      questionInput: document.getElementById('questionInput'),
      sendQuestionBtn: document.getElementById('sendQuestionBtn')
    };
  }

  function loadUsageStats() {
    try {
      const raw = global.localStorage.getItem(STORAGE_USAGE_STATS);
      if (!raw) return { requests: 0, estTokens: 0, updatedAt: null };
      const parsed = JSON.parse(raw);
      return {
        requests: Number(parsed.requests) || 0,
        estTokens: Number(parsed.estTokens) || 0,
        updatedAt: parsed.updatedAt || null
      };
    } catch (_) {
      return { requests: 0, estTokens: 0, updatedAt: null };
    }
  }

  function recordUsage(tokensUsed) {
    const stats = loadUsageStats();
    stats.requests += 1;
    stats.estTokens += Math.max(0, Number(tokensUsed) || 0);
    stats.updatedAt = new Date().toISOString();
    try {
      global.localStorage.setItem(STORAGE_USAGE_STATS, JSON.stringify(stats));
    } catch (_) {
      /* Yoksay */
    }
    return stats;
  }

  function resetUsageStats() {
    const empty = { requests: 0, estTokens: 0, updatedAt: new Date().toISOString() };
    try {
      global.localStorage.setItem(STORAGE_USAGE_STATS, JSON.stringify(empty));
    } catch (_) {
      /* Yoksay */
    }
    return empty;
  }

  function renderQuickQuestions() {
    if (!dom.quickQuestions) return;
    dom.quickQuestions.innerHTML = t().chips.map(function (chip) {
      const cls = 'chip-btn' + (chip.accent ? ' chip-btn--accent' : '');
      const safeQ = chip.q.replace(/"/g, '&quot;');
      return '<button class="' + cls + '" type="button" data-question="' + safeQ + '">' + chip.label + '</button>';
    }).join('');
  }

  function updateSessionUI() {
    const remaining = Math.max(0, MAX_QUESTIONS_PER_SESSION - sessionQuestionCount);
    if (dom.sessionCounter) {
      dom.sessionCounter.textContent = t().questionsLeft(remaining);
    }
    if (dom.newSessionBtn) {
      dom.newSessionBtn.textContent = t().newSession;
      dom.newSessionBtn.hidden = remaining > 0;
    }
  }

  function updateModeBadge() {
    if (!dom.modeBadge) return;
    const onlineAi = Boolean(
      global.AladinGemini &&
      global.AladinGemini.hasApiKey() &&
      global.navigator &&
      global.navigator.onLine !== false
    );
    dom.modeBadge.textContent = onlineAi ? 'Gemini 2.5 Flash' : t().localMode;
    dom.modeBadge.className = 'mode-badge' + (onlineAi ? ' mode-badge--ai' : '');
  }

  function setStatus(label, modifier) {
    if (!dom.connectionStatus) return;
    dom.connectionStatus.textContent = label;
    dom.connectionStatus.className = 'status-pill' + (modifier ? ' status-pill--' + modifier : '');
  }

  function updateSpeech(text, options) {
    const opts = options || {};
    if (dom.speechSpeaker) {
      dom.speechSpeaker.textContent = opts.speaker || (hotelData && hotelData.kioskAdi) || 'Aladin';
    }
    if (dom.speechText) {
      dom.speechText.textContent = text;
    }
    if (dom.userTranscript) {
      if (opts.userText) {
        dom.userTranscript.textContent = t().youPrefix + opts.userText + '"';
        dom.userTranscript.hidden = false;
      } else {
        dom.userTranscript.textContent = '';
        dom.userTranscript.hidden = true;
      }
    }
  }

  function getGreetingMessage() {
    if (currentLang === 'en') {
      return I18N.en.greeting;
    }
    return (hotelData && hotelData.karsilamaMesaji) || I18N.tr.greeting;
  }

  function setState(nextState) {
    currentState = nextState;
    document.body.dataset.state = nextState;

    const isSpeaking = nextState === STATES.SPEAKING;
    const isTalking = nextState === STATES.GREETING || isSpeaking;
    const isListening = nextState === STATES.LISTENING;
    const dict = t();

    if (dom.shell) {
      Object.values(STATES).forEach(function (st) {
        dom.shell.classList.remove('state-' + st);
      });
      dom.shell.classList.add('state-' + nextState);
      dom.shell.classList.toggle('is-speaking', isSpeaking);
    }

    if (dom.heroImage) {
      dom.heroImage.classList.toggle('is-speaking', isSpeaking);
      dom.heroImage.classList.toggle('is-listening', isListening);
    }
    if (dom.speechBubble) {
      dom.speechBubble.classList.toggle('is-speaking', isTalking);
    }
    if (dom.speakingIndicator) {
      dom.speakingIndicator.hidden = !isTalking;
    }
    if (dom.connectBellBtn) {
      dom.connectBellBtn.classList.toggle('is-listening', isListening);
      dom.connectBellBtn.classList.toggle('is-speaking', isSpeaking);
      dom.connectBellBtn.setAttribute('aria-pressed', String(isListening || isTalking));
    }
    if (dom.bellLabel) {
      if (isListening) dom.bellLabel.innerHTML = dict.bellListening;
      else if (isTalking) dom.bellLabel.innerHTML = dict.bellSpeaking;
      else dom.bellLabel.innerHTML = dict.bellIdle;
    }

    switch (nextState) {
      case STATES.GREETING:
        setStatus(dict.statusGreeting, 'speaking');
        if (dom.hintText) dom.hintText.textContent = dict.hintGreeting;
        break;
      case STATES.LISTENING:
        setStatus(dict.statusListening, 'listening');
        if (dom.hintText) dom.hintText.textContent = dict.hintListening;
        break;
      case STATES.SPEAKING:
        setStatus(dict.statusSpeaking, 'speaking');
        if (dom.hintText) dom.hintText.textContent = dict.hintSpeaking;
        break;
      case STATES.ADMIN:
        setStatus(dict.statusAdmin, 'warn');
        if (dom.hintText) dom.hintText.textContent = dict.hintAdmin;
        break;
      default:
        setStatus(dict.statusReady, 'ready');
        if (dom.hintText) dom.hintText.textContent = dict.hintIdle;
        break;
    }
  }

  function applyLanguageUI(options) {
    const opts = options || {};
    const dict = t();
    document.documentElement.lang = currentLang;

    if (dom.langTrBtn) {
      const isTr = currentLang === 'tr';
      dom.langTrBtn.classList.toggle('is-active', isTr);
      dom.langTrBtn.setAttribute('aria-pressed', String(isTr));
    }
    if (dom.langEnBtn) {
      const isEn = currentLang === 'en';
      dom.langEnBtn.classList.toggle('is-active', isEn);
      dom.langEnBtn.setAttribute('aria-pressed', String(isEn));
    }

    if (dom.brandSubtitle) dom.brandSubtitle.textContent = dict.subtitle;
    if (dom.adminBtnLabel) dom.adminBtnLabel.textContent = dict.adminBtn;
    if (dom.toggleFallbackLabel) dom.toggleFallbackLabel.textContent = dict.toggleFallback;
    if (dom.fallbackTitle) dom.fallbackTitle.textContent = dict.fallbackTitle;
    if (dom.fallbackNotice) dom.fallbackNotice.textContent = dict.fallbackNotice;
    if (dom.questionInput) dom.questionInput.placeholder = dict.inputPlaceholder;
    if (dom.sendQuestionBtn) dom.sendQuestionBtn.textContent = dict.sendBtn;

    renderQuickQuestions();
    updateSessionUI();
    updateModeBadge();

    if (global.AladinVoice) {
      global.AladinVoice.setLanguage(currentLang);
    }

    if (opts.resetGreeting !== false && currentState !== STATES.ADMIN) {
      conversationHistory = [];
      updateSpeech(getGreetingMessage(), { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin' });
      setState(STATES.IDLE);
    }
  }

  function setLanguage(lang) {
    const next = lang === 'en' ? 'en' : 'tr';
    currentLang = next;
    saveLang(next);
    applyLanguageUI({ resetGreeting: true });
  }

  function setFallbackOpen(open, noticeText) {
    if (!dom.fallbackPanel) return;
    const isOpen = Boolean(open);
    dom.fallbackPanel.hidden = !isOpen;
    if (dom.shell) {
      dom.shell.classList.toggle('is-fallback-open', isOpen);
    }
    if (dom.toggleFallbackBtn) {
      dom.toggleFallbackBtn.setAttribute('aria-expanded', String(isOpen));
      dom.toggleFallbackBtn.classList.toggle('is-active', isOpen);
    }
    if (noticeText && dom.fallbackNotice) {
      dom.fallbackNotice.textContent = noticeText;
    }
    if (isOpen && dom.questionInput) {
      dom.questionInput.focus({ preventScroll: true });
    }
  }

  function startVoiceListening() {
    if (!global.AladinVoice) {
      setState(STATES.IDLE);
      setFallbackOpen(true, t().fallbackNoVoiceModule);
      return;
    }

    if (!global.AladinVoice.isSTTSupported()) {
      setState(STATES.IDLE);
      setStatus(t().statusTextMode, 'warn');
      updateSpeech(t().speechNoVoice, { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin' });
      setFallbackOpen(true, t().fallbackNoVoice);
      return;
    }

    global.AladinVoice.listen({
      lang: currentLang,
      onStart: function () {
        setState(STATES.LISTENING);
      },
      onInterim: function (interim) {
        if (dom.userTranscript) {
          dom.userTranscript.textContent = t().listeningPrefix + interim + '"';
          dom.userTranscript.hidden = false;
        }
      },
      onResult: function (finalText) {
        handleUserQuestion(finalText);
      },
      onError: function (err) {
        if (err && err.code === 'aborted') return;
        setState(STATES.IDLE);
        setStatus(t().statusTextMode, 'warn');
        const msg = (err && err.message) || t().fallbackNoVoice;
        setFallbackOpen(true, msg);
        updateSpeech(msg, { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin' });
      },
      onEnd: function (meta) {
        if (meta && !meta.gotResult && !meta.emittedError && currentState === STATES.LISTENING && !isProcessingQuestion) {
          setState(STATES.IDLE);
        }
      }
    });
  }

  function speakResponse(text, nextAfterSpeak) {
    const token = ++activeSpeechToken;
    let hadError = false;

    if (!global.AladinVoice || !global.AladinVoice.isTTSSupported()) {
      if (typeof nextAfterSpeak === 'function') nextAfterSpeak();
      else setState(STATES.IDLE);
      return;
    }

    global.AladinVoice.speak(text, {
      lang: currentLang,
      onStart: function () {
        if (token !== activeSpeechToken || currentState === STATES.ADMIN) return;
        setState(STATES.SPEAKING);
      },
      onError: function () {
        hadError = true;
        if (token !== activeSpeechToken) return;
        if (currentState !== STATES.ADMIN) {
          setState(STATES.IDLE);
        }
      },
      onEnd: function () {
        if (token !== activeSpeechToken || currentState === STATES.ADMIN) return;
        if (!hadError && typeof nextAfterSpeak === 'function') {
          nextAfterSpeak();
        } else {
          setState(STATES.IDLE);
        }
      }
    });
  }

  function handleBellClick() {
    if (currentState === STATES.ADMIN) return;

    if (sessionQuestionCount >= MAX_QUESTIONS_PER_SESSION) {
      resetSession();
    }

    if (currentState === STATES.LISTENING) {
      if (global.AladinVoice) global.AladinVoice.stopListening();
      setState(STATES.IDLE);
      return;
    }

    if (currentState === STATES.GREETING || currentState === STATES.SPEAKING) {
      activeSpeechToken += 1;
      if (global.AladinVoice) global.AladinVoice.stopSpeaking();
      startVoiceListening();
      return;
    }

    const greeting = getGreetingMessage();
    updateSpeech(greeting, { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin' });
    setState(STATES.GREETING);
    speakResponse(greeting, function () {
      if (currentState === STATES.GREETING || currentState === STATES.SPEAKING) {
        startVoiceListening();
      }
    });
  }

  async function handleUserQuestion(rawText) {
    const query = String(rawText || '').trim();
    if (!query || isProcessingQuestion) return;

    if (sessionQuestionCount >= MAX_QUESTIONS_PER_SESSION) {
      updateSpeech(t().limitReached, { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin', userText: query });
      setFallbackOpen(true, t().fallbackLimit);
      updateSessionUI();
      setState(STATES.IDLE);
      return;
    }

    isProcessingQuestion = true;
    sessionQuestionCount += 1;
    updateSessionUI();

    activeSpeechToken += 1;
    if (global.AladinVoice) {
      global.AladinVoice.stopListening();
      global.AladinVoice.stopSpeaking();
    }
    if (currentState === STATES.SPEAKING || currentState === STATES.GREETING) {
      setState(STATES.IDLE);
    }

    updateSpeech(t().thinking, {
      speaker: (hotelData && hotelData.kioskAdi) || 'Aladin',
      userText: query
    });
    setStatus(t().statusThinking, 'speaking');

    try {
      const result = global.AladinGemini
        ? await global.AladinGemini.ask(query, {
            hotelData: hotelData,
            history: conversationHistory,
            lang: currentLang
          })
        : {
            text: t().noGemini,
            source: 'local',
            usage: { totalTokens: 0 }
          };

      const replyText = result.text || t().noReply;
      conversationHistory.push({ role: 'user', text: query });
      conversationHistory.push({ role: 'model', text: replyText });
      if (conversationHistory.length > 6) {
        conversationHistory = conversationHistory.slice(-6);
      }

      recordUsage(result.usage && result.usage.totalTokens);
      updateModeBadge();

      updateSpeech(replyText, {
        speaker: (hotelData && hotelData.kioskAdi) || 'Aladin',
        userText: query
      });

      setState(STATES.SPEAKING);
      speakResponse(replyText, function () {
        if (currentState === STATES.SPEAKING) {
          setState(STATES.IDLE);
        }
      });
    } finally {
      isProcessingQuestion = false;
    }
  }

  function resetSession() {
    sessionQuestionCount = 0;
    conversationHistory = [];
    updateSessionUI();
    updateSpeech(getGreetingMessage(), { speaker: (hotelData && hotelData.kioskAdi) || 'Aladin' });
    setState(STATES.IDLE);
    if (dom.fallbackNotice) {
      dom.fallbackNotice.textContent = t().fallbackNewSession;
    }
  }

  function readLocalHotelData() {
    try {
      const raw = global.localStorage.getItem(STORAGE_HOTEL_DATA);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.odalar) && parsed.odalar.length) {
        return parsed;
      }
    } catch (_) {
      /* Yoksay */
    }
    return null;
  }

  async function fetchDefaultHotelData() {
    try {
      const response = await fetch('./data/hotel-default.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      defaultHotelData = data;
      return data;
    } catch (_) {
      return null;
    }
  }

  async function loadInitialHotelData() {
    const localOverride = readLocalHotelData();
    const fetchedDefault = await fetchDefaultHotelData();

    if (localOverride) hotelData = localOverride;
    else if (fetchedDefault) hotelData = fetchedDefault;
    else {
      hotelData = null;
      setStatus(t().statusNoData, 'warn');
    }

    if (hotelData) {
      updateSpeech(getGreetingMessage(), { speaker: hotelData.kioskAdi || 'Aladin' });
    }
    if (global.AladinAdmin && hotelData) {
      global.AladinAdmin.updateHotelData(hotelData);
    }
    updateModeBadge();
  }

  function bindEvents() {
    if (dom.langTrBtn) {
      dom.langTrBtn.addEventListener('click', function () { setLanguage('tr'); });
    }
    if (dom.langEnBtn) {
      dom.langEnBtn.addEventListener('click', function () { setLanguage('en'); });
    }

    if (dom.connectBellBtn) {
      dom.connectBellBtn.addEventListener('click', handleBellClick);
    }
    if (dom.toggleFallbackBtn) {
      dom.toggleFallbackBtn.addEventListener('click', function () {
        setFallbackOpen(dom.fallbackPanel.hidden);
      });
    }
    if (dom.closeFallbackBtn) {
      dom.closeFallbackBtn.addEventListener('click', function () {
        setFallbackOpen(false);
      });
    }
    if (dom.quickQuestions) {
      dom.quickQuestions.addEventListener('click', function (event) {
        const btn = event.target.closest('button[data-question]');
        if (!btn) return;
        handleUserQuestion(btn.getAttribute('data-question'));
      });
    }
    if (dom.textQuestionForm) {
      dom.textQuestionForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const value = dom.questionInput.value.trim();
        if (!value) return;
        dom.questionInput.value = '';
        handleUserQuestion(value);
      });
    }
    if (dom.newSessionBtn) {
      dom.newSessionBtn.addEventListener('click', resetSession);
    }
    if (dom.adminLoginBtn) {
      dom.adminLoginBtn.addEventListener('click', function () {
        if (global.AladinVoice) global.AladinVoice.destroy();
        if (global.AladinAdmin) global.AladinAdmin.open(hotelData);
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (global.AladinAdmin && global.AladinAdmin.isOpen()) {
        global.AladinAdmin.close();
      } else if (dom.fallbackPanel && !dom.fallbackPanel.hidden) {
        setFallbackOpen(false);
      }
    });

    global.addEventListener('online', updateModeBadge);
    global.addEventListener('offline', updateModeBadge);
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      global.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {
          /* Yoksay */
        });
      });
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    currentLang = loadSavedLang();
    cacheDom();
    bindEvents();
    applyLanguageUI({ resetGreeting: true });

    if (global.AladinAdmin) {
      global.AladinAdmin.init({
        getHotelData: function () { return hotelData; },
        getUsageStats: loadUsageStats,
        onOpen: function () { setState(STATES.ADMIN); },
        onClose: function () {
          setState(STATES.IDLE);
          if (dom.adminLoginBtn) dom.adminLoginBtn.focus({ preventScroll: true });
        },
        onDataChanged: function (updatedData) {
          hotelData = updatedData;
          updateSpeech(getGreetingMessage(), { speaker: hotelData.kioskAdi || 'Aladin' });
        },
        onResetDefault: async function () {
          const fresh = defaultHotelData || await fetchDefaultHotelData();
          if (fresh) {
            hotelData = fresh;
            updateSpeech(getGreetingMessage(), { speaker: hotelData.kioskAdi || 'Aladin' });
          }
          return hotelData;
        },
        onUsageReset: resetUsageStats,
        onApiKeyChanged: updateModeBadge
      });
    }

    loadInitialHotelData();
    registerServiceWorker();
  }

  if (document.readyState === 'complete') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
    global.addEventListener('load', init, { once: true });
  }

  global.AladinApp = {
    STATES: STATES,
    MAX_QUESTIONS_PER_SESSION: MAX_QUESTIONS_PER_SESSION,
    getState: function () { return currentState; },
    getLanguage: function () { return currentLang; },
    setLanguage: setLanguage,
    getHotelData: function () { return hotelData; },
    getUsageStats: loadUsageStats,
    resetSession: resetSession,
    ask: handleUserQuestion
  };
})(window);
