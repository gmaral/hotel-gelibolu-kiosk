/* ==========================================================================
   Hotel Gelibolu - Aladin Voice Module (src/voice.js)
   Web Speech API (TR / EN) STT ve TTS yönetimi
   ========================================================================== */
(function (global) {
  'use strict';

  const SpeechRecognitionAPI = global.SpeechRecognition || global.webkitSpeechRecognition || null;
  const synthesis = global.speechSynthesis || null;

  const MALE_HINTS = {
    tr: ['tolga', 'ahmet', 'kerem', 'mehmet', 'emre', 'murat', 'can', 'burak', 'yusuf', 'male', 'erkek'],
    en: ['daniel', 'david', 'george', 'mark', 'guy', 'ryan', 'arthur', 'oliver', 'james', 'thomas', 'brian', 'christopher', 'eric', 'male', 'uk english male', 'us english male']
  };

  const FEMALE_HINTS = {
    tr: ['yelda', 'emel', 'filiz', 'seda', 'aysel', 'zeynep', 'female', 'kadin', 'kadın'],
    en: ['samantha', 'victoria', 'karen', 'moira', 'zira', 'hazel', 'aria', 'jenny', 'susan', 'libby', 'female', 'uk english female', 'us english female']
  };

  const ERROR_MESSAGES = {
    tr: {
      'not-allowed': 'Mikrofon izni verilmedi. Yazılı destek veya hızlı soru butonlarını kullanabilirsiniz.',
      'audio-capture': 'Mikrofon cihazına ulaşılamadı. Lütfen hızlı soruları veya metin girişini kullanın.',
      'no-speech': 'Ses algılanamadı. Tekrar zile dokunabilir veya sorunuzu yazabilirsiniz.',
      network: 'Ses tanıma bağlantısı kurulamadı. Yazılı destek aktif edildi.',
      aborted: 'Dinleme iptal edildi.',
      'not-supported': 'Bu tarayıcıda ses tanıma (mikrofon) desteklenmiyor. Hızlı soruları veya metin girişini kullanabilirsiniz.',
      'start-failed': 'Mikrofon başlatılamadı. Lütfen tekrar deneyin veya yazılı alanı kullanın.',
      'tts-not-supported': 'Bu cihazda sesli okuma desteklenmiyor.',
      'tts-error': 'Seslendirme başlatılamadı; yanıt ekranda gösteriliyor.',
      unknown: 'Sesli algılama sırasında bir hata oluştu. Yazılı destek üzerinden devam edebilirsiniz.'
    },
    en: {
      'not-allowed': 'Microphone permission was denied. You can use quick questions or type your message below.',
      'audio-capture': 'No microphone was detected. Please use quick questions or the text input below.',
      'no-speech': 'No speech was detected. Tap the bell again or type your question below.',
      network: 'Voice recognition network error. Text support has been opened.',
      aborted: 'Listening cancelled.',
      'not-supported': 'Speech recognition is not supported on this browser. Please use quick questions or type below.',
      'start-failed': 'Could not start the microphone. Please try again or type your question.',
      'tts-not-supported': 'Text-to-speech is not supported on this device.',
      'tts-error': 'Could not play voice reply; the answer is shown on screen.',
      unknown: 'A voice recognition error occurred. You can continue using text support.'
    }
  };

  let currentLang = 'tr';
  let recognition = null;
  let activeUtterance = null;
  let speakWatchdogTimer = null;
  let cachedVoices = { tr: null, en: null };
  let isListeningState = false;
  let isSpeakingState = false;

  function normalizeLang(lang) {
    return String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'tr';
  }

  function getBcp47(lang) {
    return normalizeLang(lang) === 'en' ? 'en-US' : 'tr-TR';
  }

  function getErrMsg(key, lang) {
    const code = normalizeLang(lang || currentLang);
    const dict = ERROR_MESSAGES[code] || ERROR_MESSAGES.tr;
    return dict[key] || dict.unknown;
  }

  function scoreVoice(voice, targetLang) {
    const name = String(voice.name || '').toLowerCase();
    const lang = String(voice.lang || '').toLowerCase();
    let score = 0;

    if (targetLang === 'tr') {
      if (lang === 'tr-tr') score += 50;
      else if (lang.startsWith('tr')) score += 30;
      else return -1;
    } else {
      if (lang === 'en-us' || lang === 'en-gb') score += 50;
      else if (lang.startsWith('en')) score += 35;
      else return -1;
    }

    if ((MALE_HINTS[targetLang] || []).some((hint) => name.includes(hint))) score += 45;
    if ((FEMALE_HINTS[targetLang] || []).some((hint) => name.includes(hint))) score -= 25;
    if (name.includes('google')) score += 10;
    if (name.includes('microsoft')) score += 12;
    if (name.includes('natural')) score += 8;
    if (voice.localService) score += 4;

    return score;
  }

  function selectBestVoice(targetLang) {
    const langKey = normalizeLang(targetLang || currentLang);
    if (!synthesis || typeof synthesis.getVoices !== 'function') return null;
    const voices = synthesis.getVoices();
    if (!voices || !voices.length) return null;

    let best = null;
    let bestScore = -1;

    for (let i = 0; i < voices.length; i += 1) {
      const candidate = voices[i];
      const candidateScore = scoreVoice(candidate, langKey);
      if (candidateScore > bestScore) {
        best = candidate;
        bestScore = candidateScore;
      }
    }

    cachedVoices[langKey] = best;
    return best;
  }

  function refreshVoices() {
    selectBestVoice('tr');
    selectBestVoice('en');
  }

  if (synthesis && typeof synthesis.addEventListener === 'function') {
    synthesis.addEventListener('voiceschanged', refreshVoices);
  }
  refreshVoices();

  function setLanguage(lang) {
    currentLang = normalizeLang(lang);
    stopSpeaking();
    abortListening();
    if (recognition) {
      recognition.lang = getBcp47(currentLang);
    }
    selectBestVoice(currentLang);
    return currentLang;
  }

  function mapRecognitionError(code, lang) {
    switch (code) {
      case 'not-allowed':
      case 'service-not-allowed':
        return { code: 'not-allowed', message: getErrMsg('not-allowed', lang) };
      case 'audio-capture':
        return { code: 'audio-capture', message: getErrMsg('audio-capture', lang) };
      case 'no-speech':
        return { code: 'no-speech', message: getErrMsg('no-speech', lang) };
      case 'network':
        return { code: 'network', message: getErrMsg('network', lang) };
      case 'aborted':
        return { code: 'aborted', message: getErrMsg('aborted', lang) };
      default:
        return { code: code || 'unknown', message: getErrMsg('unknown', lang) };
    }
  }

  function clearWatchdog() {
    if (speakWatchdogTimer) {
      clearTimeout(speakWatchdogTimer);
      speakWatchdogTimer = null;
    }
  }

  function cleanTextForSpeech(text, lang) {
    const code = normalizeLang(lang || currentLang);
    let cleaned = String(text || '')
      .replace(/[*_#`~>]+/g, ' ')
      .replace(/[\[\]]+/g, ', ')
      .replace(/\/night\b/gi, code === 'en' ? ' per night' : ' gecelik')
      .replace(/\/gece\b/gi, ' gecelik');

    if (code === 'en') {
      // İngilizce TTS'in "4.000 TL" metnini "four point zero zero zero tee-ell" diye okumasını önle
      cleaned = cleaned
        .replace(/(\d{1,3})\.(\d{3})(?=\D|$)/g, '$1,$2')
        .replace(/₺\s*([\d,]+)/g, '$1 Turkish lira')
        .replace(/\b(?:TL|TRY)\b/gi, 'Turkish lira')
        .replace(/₺/g, ' Turkish lira');
    } else {
      // Türkçe TTS'in "TL" kısaltmasını harf harf okumasını önle
      cleaned = cleaned
        .replace(/\b(?:TL|TRY)\b/gi, 'lira')
        .replace(/₺/g, ' lira');
    }

    return cleaned.replace(/\s+/g, ' ').replace(/\s+([,.;!?])/g, '$1').trim();
  }

  function stopSpeaking() {
    clearWatchdog();
    isSpeakingState = false;
    activeUtterance = null;
    if (synthesis) {
      try {
        synthesis.cancel();
      } catch (_) {
        /* Yoksay */
      }
    }
  }

  function speak(text, options) {
    const opts = options || {};
    const langKey = normalizeLang(opts.lang || currentLang);
    const spoken = cleanTextForSpeech(text, langKey);

    if (!synthesis || typeof global.SpeechSynthesisUtterance !== 'function' || !spoken) {
      if (typeof opts.onError === 'function') {
        opts.onError({ code: 'tts-not-supported', message: getErrMsg('tts-not-supported', langKey) });
      }
      if (typeof opts.onEnd === 'function') opts.onEnd();
      return;
    }

    stopSpeaking();

    let settled = false;
    function finish(isError, errObj) {
      if (settled) return;
      settled = true;
      clearWatchdog();
      isSpeakingState = false;
      activeUtterance = null;
      if (isError && typeof opts.onError === 'function') {
        opts.onError(errObj);
      }
      if (typeof opts.onEnd === 'function') {
        opts.onEnd();
      }
    }

    try {
      const utterance = new global.SpeechSynthesisUtterance(spoken);
      const voice = cachedVoices[langKey] || selectBestVoice(langKey);

      utterance.lang = (voice && voice.lang) ? voice.lang : getBcp47(langKey);
      if (voice) utterance.voice = voice;
      utterance.rate = typeof opts.rate === 'number' ? opts.rate : (langKey === 'en' ? 0.98 : 0.96);
      utterance.pitch = typeof opts.pitch === 'number' ? opts.pitch : 0.92;
      utterance.volume = 1;

      utterance.onstart = function () {
        isSpeakingState = true;
        if (typeof opts.onStart === 'function') opts.onStart();
      };

      utterance.onend = function () {
        finish(false);
      };

      utterance.onerror = function (event) {
        const errCode = event && event.error ? event.error : 'tts-error';
        if (errCode === 'canceled' || errCode === 'interrupted') {
          finish(false);
          return;
        }
        finish(true, { code: errCode, message: getErrMsg('tts-error', langKey) });
      };

      activeUtterance = utterance;
      const estimatedMs = Math.max(4500, Math.min(28000, spoken.length * 105 + 2500));
      speakWatchdogTimer = setTimeout(function () {
        finish(false);
      }, estimatedMs);

      synthesis.speak(utterance);
    } catch (_) {
      finish(true, { code: 'tts-error', message: getErrMsg('tts-error', langKey) });
    }
  }

  function stopListening() {
    isListeningState = false;
    if (recognition) {
      try { recognition.stop(); } catch (_) { /* Yoksay */ }
    }
  }

  function abortListening() {
    isListeningState = false;
    if (recognition) {
      try { recognition.abort(); } catch (_) { /* Yoksay */ }
    }
  }

  function listen(options) {
    const opts = options || {};
    const langKey = normalizeLang(opts.lang || currentLang);

    if (!SpeechRecognitionAPI) {
      if (typeof opts.onError === 'function') {
        opts.onError({ code: 'not-supported', message: getErrMsg('not-supported', langKey) });
      }
      return false;
    }

    abortListening();

    if (!recognition) {
      recognition = new SpeechRecognitionAPI();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
    }
    recognition.lang = getBcp47(langKey);

    let gotResult = false;
    let emittedError = false;

    recognition.onstart = function () {
      isListeningState = true;
      if (typeof opts.onStart === 'function') opts.onStart();
    };

    recognition.onresult = function (event) {
      let interimText = '';
      let finalText = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res && res[0] ? res[0].transcript : '';
        if (res.isFinal) finalText += transcript;
        else interimText += transcript;
      }

      if (interimText && typeof opts.onInterim === 'function') {
        opts.onInterim(interimText.trim());
      }

      if (finalText.trim()) {
        gotResult = true;
        isListeningState = false;
        if (typeof opts.onResult === 'function') opts.onResult(finalText.trim());
      }
    };

    recognition.onerror = function (event) {
      emittedError = true;
      isListeningState = false;
      const mapped = mapRecognitionError(event && event.error, langKey);
      if (typeof opts.onError === 'function') opts.onError(mapped);
    };

    recognition.onend = function () {
      isListeningState = false;
      if (typeof opts.onEnd === 'function') {
        opts.onEnd({ gotResult: gotResult, emittedError: emittedError });
      }
    };

    try {
      recognition.start();
      return true;
    } catch (_) {
      isListeningState = false;
      if (typeof opts.onError === 'function') {
        opts.onError({ code: 'start-failed', message: getErrMsg('start-failed', langKey) });
      }
      return false;
    }
  }

  function getSelectedVoiceInfo(lang) {
    const langKey = normalizeLang(lang || currentLang);
    const voice = cachedVoices[langKey] || selectBestVoice(langKey);
    if (!voice) return null;
    const isMaleHint = (MALE_HINTS[langKey] || []).some((hint) =>
      String(voice.name || '').toLowerCase().includes(hint)
    );
    return { name: voice.name, lang: voice.lang, maleMatch: isMaleHint };
  }

  global.AladinVoice = {
    isSTTSupported: function () { return Boolean(SpeechRecognitionAPI); },
    isTTSSupported: function () { return Boolean(synthesis && typeof global.SpeechSynthesisUtterance === 'function'); },
    isListening: function () { return isListeningState; },
    isSpeaking: function () { return isSpeakingState; },
    getLanguage: function () { return currentLang; },
    setLanguage: setLanguage,
    getSelectedVoiceInfo: getSelectedVoiceInfo,
    speak: speak,
    stopSpeaking: stopSpeaking,
    listen: listen,
    stopListening: stopListening,
    abortListening: abortListening,
    destroy: function () {
      stopSpeaking();
      abortListening();
    }
  };
})(window);
