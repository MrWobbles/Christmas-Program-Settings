/**
 * Shared navigation, keyboard shortcuts, audio-synced song verse slides,
 * timing recorder, and effect toggles for O Night Divine.
 */
import {
  wrapKaraokeWords,
  resetKaraokeWords,
  applyKaraokeState,
  updateKaraokeWords,
  updateKaraokeWordsAtWordStarts
} from './karaoke.ts';
import { ONIGHT_DIVINE_SCRIPTS } from './onightdivine-script.ts';
import {
  getSyncCodeFromUrl,
  subscribeNarrators,
  subscribeGlowPos,
  subscribeAnimalsLayout,
  subscribeRemoteCommands,
  saveCurrentSceneCloud,
  subscribeGlobalBlackout,
  registerScreenCloud,
  subscribeScreens,
  setScreenBlackoutCloud,
  subscribeScreenBlackout,
  saveIntroIndexCloud,
  subscribeIntroIndex
} from './onightdivine-sync.ts';

(function () {
  const PAGES = [
    { href: 'index.html', label: 'Program Hub & Checklist' },
    { href: 'intro.html', label: 'Intro Screen' },
    { href: 'title.html', label: 'Title Screen' },
    { href: 'song1-amazing-grace.html', label: 'Song 1: Amazing Grace (Prelude)' },
    { href: 'scene1.html', label: '1. The Annunciation (Mary’s House)' },
    { href: 'song2-emmanuel.html', label: 'Song 2: O Come, O Come, Emmanuel' },
    { href: 'scene2.html', label: '2. Joseph’s Dream' },
    { href: 'scene3.html', label: '3. Journey & Outside the Inn' },
    { href: 'scene4.html', label: '4. The Birth of Jesus (Stable)' },
    { href: 'song4-silent-night.html', label: 'Song 3: Silent Night' },
    { href: 'scene5.html', label: '5. The Shepherds’ Field' },
    { href: 'scene6.html', label: '6. Journey of the Magi' },
    { href: 'scene7.html', label: '7. Final Nativity Tableau' },
    { href: 'song3-joy-to-the-world.html', label: 'Song 4: Joy to the World (Closing)' },
  ];

  const SLIDE_ORDER = PAGES.slice(1).map((p) => p.href);
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  const syncCode = getSyncCodeFromUrl();
  const remoteChannelInstance = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('christmas-program-remote')
    : null;

  // Persistent per-tab / per-device screen identity for targeted blackout
  const urlParams = new URLSearchParams(window.location.search);
  const urlScreenParam = (urlParams.get('screen') || '').trim();
  const isPreview = urlParams.get('preview') === '1';

  function getOrCreateScreenId() {
    if (urlScreenParam) {
      return urlScreenParam.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 32) || 'screen-1';
    }
    try {
      let existing = sessionStorage.getItem('onightdivine_screen_id');
      if (!existing) {
        existing = `screen-${Math.random().toString(36).slice(2, 6)}`;
        sessionStorage.setItem('onightdivine_screen_id', existing);
      }
      return existing;
    } catch {
      return `screen-${Math.random().toString(36).slice(2, 6)}`;
    }
  }

  const screenId = getOrCreateScreenId();
  let screenName = (() => {
    if (urlScreenParam) return urlScreenParam;
    try {
      const saved = sessionStorage.getItem('onightdivine_screen_name');
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore storage errors
    }
    return `Screen ${screenId.slice(-4).toUpperCase()}`;
  })();

  let isScreenBlackedOut = (() => {
    try {
      return sessionStorage.getItem('onightdivine_screen_blackout') === '1';
    } catch {
      return false;
    }
  })();

  let blackoutOverlay = null;
  let switcherBlackoutBtn = null;
  let switcherScreenLabel = null;
  let broadcastScreenRegisterFn = null;

  function withSyncCode(href) {
    const qs = new URLSearchParams();
    if (syncCode) qs.set('sync-code', syncCode);
    if (urlScreenParam) qs.set('screen', urlScreenParam);
    if (isPreview) qs.set('preview', '1');
    const query = qs.toString();
    return query ? `${href}?${query}` : href;
  }

  function applyScreenBlackoutUI(blackedOut, instant = false) {
    if (isPreview) return;
    isScreenBlackedOut = Boolean(blackedOut);
    try {
      sessionStorage.setItem('onightdivine_screen_blackout', isScreenBlackedOut ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (blackoutOverlay) {
      if (instant) {
        blackoutOverlay.classList.add('is-instant');
        blackoutOverlay.classList.toggle('is-active', isScreenBlackedOut);
        requestAnimationFrame(() => blackoutOverlay && blackoutOverlay.classList.remove('is-instant'));
      } else {
        blackoutOverlay.classList.toggle('is-active', isScreenBlackedOut);
      }
    }
    if (switcherBlackoutBtn) {
      switcherBlackoutBtn.classList.toggle('is-on', isScreenBlackedOut);
      switcherBlackoutBtn.textContent = isScreenBlackedOut ? 'Blacked Out (B)' : 'Blackout (B)';
    }
  }

  function setScreenBlackout(blackedOut, syncToCloud = true) {
    applyScreenBlackoutUI(blackedOut, false);
    if (broadcastScreenRegisterFn) broadcastScreenRegisterFn();
    if (syncToCloud && syncCode) {
      void setScreenBlackoutCloud(syncCode, screenId, isScreenBlackedOut);
    }
  }

  function setupBlackoutOverlay() {
    if (isPreview) return;
    if (document.querySelector('.blackout-curtain')) {
      blackoutOverlay = document.querySelector('.blackout-curtain');
    } else {
      blackoutOverlay = document.createElement('div');
      blackoutOverlay.className = 'blackout-curtain';
      blackoutOverlay.setAttribute('aria-hidden', 'true');
      document.body.appendChild(blackoutOverlay);
    }
    applyScreenBlackoutUI(isScreenBlackedOut, true);
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function buildSwitcher() {
    if (isPreview) return;
    const nav = document.createElement('div');
    nav.className = 'scene-switcher';

    const tab = document.createElement('div');
    tab.className = 'scene-switcher__tab';
    tab.textContent = 'Program';
    tab.tabIndex = 0;

    const menu = document.createElement('div');
    menu.className = 'scene-switcher__menu';

    const screenInfo = document.createElement('div');
    screenInfo.className = 'scene-switcher__screen-info';
    switcherScreenLabel = document.createElement('span');
    switcherScreenLabel.textContent = screenName;
    switcherBlackoutBtn = document.createElement('button');
    switcherBlackoutBtn.type = 'button';
    switcherBlackoutBtn.className = 'scene-switcher__blackout-btn';
    switcherBlackoutBtn.textContent = isScreenBlackedOut ? 'Blacked Out (B)' : 'Blackout (B)';
    switcherBlackoutBtn.classList.toggle('is-on', isScreenBlackedOut);
    switcherBlackoutBtn.addEventListener('click', () => {
      setScreenBlackout(!isScreenBlackedOut, true);
    });
    screenInfo.appendChild(switcherScreenLabel);
    screenInfo.appendChild(switcherBlackoutBtn);
    menu.appendChild(screenInfo);
    menu.appendChild(document.createElement('hr'));

    PAGES.forEach((page, idx) => {
      if (idx === 1 || idx === 2) {
        menu.appendChild(document.createElement('hr'));
      }
      const a = document.createElement('a');
      a.href = withSyncCode(page.href);
      a.textContent = page.label;
      if (page.href === currentFile) {
        a.classList.add('active');
      }
      menu.appendChild(a);
    });

    nav.appendChild(tab);
    nav.appendChild(menu);
    document.body.appendChild(nav);
  }

  function toggleLayer(selector, btn) {
    const el = document.querySelector(selector);
    if (!el) return;
    const active = el.classList.toggle('is-active');
    if (btn) btn.classList.toggle('is-on', active);
  }

  function toggleFade(btn) {
    setScreenBlackout(!isScreenBlackedOut, true);
    if (btn) btn.classList.toggle('is-on', isScreenBlackedOut);
  }

  function toggleShift(btn) {
    const bg = document.querySelector('.js-shift-bg');
    if (!bg) return;
    const shifted = bg.classList.toggle('is-shifted');
    if (btn) btn.classList.toggle('is-on', shifted);
  }

  function applyNarratorNamesToPanel(names) {
    document.querySelectorAll('.script-entry__speaker[data-speaker-key]').forEach((sp) => {
      const key = sp.getAttribute('data-speaker-key') || '';
      const custom = names && names[key] && names[key].trim();
      sp.textContent = `${custom || key}:`;
    });
  }

  function setupScriptPanel() {
    if (isPreview) return;
    const entries = ONIGHT_DIVINE_SCRIPTS[currentFile];
    if (!entries || !entries.length) return;

    let savedNames = {};
    try {
      savedNames = JSON.parse(localStorage.getItem('onightdivine_narrator_names_v1') || '{}');
    } catch {
      savedNames = {};
    }

    const panel = document.createElement('aside');
    panel.className = 'script-panel is-hidden';
    panel.setAttribute('aria-label', 'Scene Script');

    const heading = document.createElement('h2');
    heading.textContent = 'Scene Script';
    panel.appendChild(heading);

    entries.forEach((entry) => {
      const div = document.createElement('div');
      div.className = entry.type === 'direction' ? 'script-entry script-entry--direction' : 'script-entry';
      if (entry.speaker) {
        const sp = document.createElement('span');
        sp.className = 'script-entry__speaker';
        sp.setAttribute('data-speaker-key', entry.speaker);
        const custom = savedNames[entry.speaker] && savedNames[entry.speaker].trim();
        sp.textContent = `${custom || entry.speaker}:`;
        div.appendChild(sp);
      }
      div.appendChild(document.createTextNode(entry.text));
      panel.appendChild(div);
    });

    document.body.appendChild(panel);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'script-toggle-pill';
    pill.textContent = 'Script (C)';
    pill.addEventListener('click', () => {
      panel.classList.toggle('is-hidden');
    });
    document.body.appendChild(pill);
  }

  function setupHud() {
    if (isPreview) return;
    const hud = document.querySelector('.tech-hud');
    if (!hud) return;

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'hud-toggle-pill';
    pill.textContent = 'Tech Info (I)';
    pill.addEventListener('click', () => {
      hud.classList.toggle('is-hidden');
    });
    document.body.appendChild(pill);

    document.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        if (action === 'effect') toggleLayer('.js-effect-layer', btn);
        if (action === 'star') toggleLayer('.js-star-layer', btn);
        if (action === 'fade') toggleFade(btn);
        if (action === 'shift') toggleShift(btn);
        if (action === 'mark-time' && verseController) verseController.markTime();
        if (action === 'mark-word' && verseController) verseController.markWord();
        if (action === 'reset-words' && verseController) verseController.resetWords();
        if (action === 'copy-words' && verseController) verseController.copyWords(btn);
      });
    });
  }

  // Multi-verse song slide + audio-sync controller
  let verseController = null;
  function setupVerses() {
    const slides = Array.from(document.querySelectorAll('.verse-slide'));
    if (!slides.length) return;

    const audioEl = document.querySelector('audio');
    const storageKey = `onightdivine_word_timings:${currentFile}`;
    let currentVerse = 0;
    let markIndex = 0;
    let wordMarkIndex = 0;
    let manualWordIdx = -1;
    let rafId = 0;

    const slideWords = slides.map((slide) =>
      wrapKaraokeWords(slide.querySelectorAll('.verse-slide__lines, .verse-slide__refrain'))
    );

    // Restore any locally recorded word timings for this song
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      slides.forEach((slide, idx) => {
        if (typeof saved[idx] === 'string' && saved[idx].trim()) {
          slide.setAttribute('data-word-starts', saved[idx]);
        }
      });
    } catch {
      // Ignore storage errors
    }

    function saveWordTimingsToStorage() {
      try {
        const data = {};
        slides.forEach((slide, idx) => {
          const val = slide.getAttribute('data-word-starts');
          if (val) data[idx] = val;
        });
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch {
        // Ignore storage errors
      }
    }

    function getWordStarts(index) {
      const raw = slides[index]?.getAttribute('data-word-starts');
      if (!raw) return [];
      return raw
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((n) => Number.isFinite(n));
    }

    function resetKaraoke(index) {
      resetKaraokeWords(slideWords[index] || []);
    }

    function updateKaraokeAtTime(t) {
      const words = slideWords[currentVerse];
      if (!words || !words.length) return;

      const starts = getTimedStarts();
      const start = starts[currentVerse];
      const nextStart = starts[currentVerse + 1];
      const fallbackEnd = audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > start
        ? audioEl.duration
        : start + 40;
      const end = Number.isFinite(nextStart) && nextStart > start ? nextStart : fallbackEnd;
      const isPlaying = Boolean(audioEl && !audioEl.paused);

      const wordStarts = getWordStarts(currentVerse);
      if (wordStarts.length > 0) {
        updateKaraokeWordsAtWordStarts(words, t, wordStarts, end, isPlaying);
      } else {
        updateKaraokeWords(words, t, start, end, isPlaying);
      }
    }

    function stopKaraokeLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function startKaraokeLoop() {
      stopKaraokeLoop();
      const tick = () => {
        if (!audioEl || audioEl.paused) {
          rafId = 0;
          return;
        }
        updateKaraokeAtTime(audioEl.currentTime);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    const nav = document.createElement('div');
    nav.className = 'verse-nav';
    nav.setAttribute('aria-label', 'Verse navigation');

    const buttons = slides.map((slide, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'verse-nav__btn';
      const startAttr = slide.getAttribute('data-start');
      btn.textContent = startAttr !== null ? `V${idx + 1} (${formatTime(Number(startAttr))})` : `Verse ${idx + 1}`;
      btn.addEventListener('click', () => {
        showVerse(idx);
        const start = Number(slide.getAttribute('data-start'));
        if (audioEl && Number.isFinite(start) && audioEl.readyState > 0) {
          audioEl.currentTime = start;
        }
      });
      nav.appendChild(btn);
      return btn;
    });

    let timeReadout = null;
    if (audioEl) {
      timeReadout = document.createElement('span');
      timeReadout.style.cssText = 'font-size:12px;color:#cbd5e1;margin-left:6px;font-variant-numeric:tabular-nums;';
      timeReadout.textContent = '00:00 / 00:00';
      nav.appendChild(timeReadout);
    }

    function showVerse(index) {
      const nextIdx = Math.max(0, Math.min(slides.length - 1, index));
      if (nextIdx !== currentVerse) {
        resetKaraoke(currentVerse);
        wordMarkIndex = 0;
        manualWordIdx = -1;
      }
      currentVerse = nextIdx;
      slides.forEach((s, i) => s.classList.toggle('is-active', i === currentVerse));
      buttons.forEach((b, i) => b.classList.toggle('is-active', i === currentVerse));
      renderTimingOutput();
    }

    function getTimedStarts() {
      return slides.map((s) => {
        const val = s.getAttribute('data-start');
        return val !== null && val !== '' ? Number(val) : NaN;
      });
    }

    function renderTimingOutput() {
      const out = document.querySelector('.js-timing-output');
      if (out) {
        const lines = slides.map((s, i) => `Verse ${i + 1}: data-start="${s.getAttribute('data-start') ?? ''}"`);
        out.textContent = lines.join(' | ');
      }
      const wordOut = document.querySelector('.js-word-timing-output');
      if (wordOut) {
        const words = slideWords[currentVerse] || [];
        const ws = getWordStarts(currentVerse);
        const nextWord = words[wordMarkIndex]?.textContent || 'done';
        wordOut.textContent = `V${currentVerse + 1} (${ws.length}/${words.length} words, next: "${nextWord}"): data-word-starts="${ws.join(',')}"`;
      }
    }

    if (audioEl) {
      audioEl.addEventListener('loadedmetadata', () => {
        if (timeReadout) timeReadout.textContent = `${formatTime(audioEl.currentTime)} / ${formatTime(audioEl.duration)}`;
      });

      audioEl.addEventListener('timeupdate', () => {
        const t = audioEl.currentTime;
        if (timeReadout) timeReadout.textContent = `${formatTime(t)} / ${formatTime(audioEl.duration)}`;

        const starts = getTimedStarts();
        let matched = -1;
        for (let i = 0; i < starts.length; i++) {
          if (Number.isFinite(starts[i]) && t >= starts[i]) {
            matched = i;
          }
        }
        if (matched !== -1 && matched !== currentVerse) {
          showVerse(matched);
        }
        updateKaraokeAtTime(t);
      });

      audioEl.addEventListener('play', startKaraokeLoop);
      audioEl.addEventListener('pause', stopKaraokeLoop);
      audioEl.addEventListener('ended', () => {
        stopKaraokeLoop();
        resetKaraoke(currentVerse);
      });
      audioEl.addEventListener('seeked', () => updateKaraokeAtTime(audioEl.currentTime));
    }

    document.body.appendChild(nav);
    showVerse(0);
    renderTimingOutput();

    verseController = {
      next() {
        if (currentVerse < slides.length - 1) {
          showVerse(currentVerse + 1);
          return true;
        }
        return false;
      },
      prev() {
        if (currentVerse > 0) {
          showVerse(currentVerse - 1);
          return true;
        }
        return false;
      },
      nextWord() {
        const words = slideWords[currentVerse] || [];
        if (manualWordIdx < words.length - 1) {
          manualWordIdx += 1;
          applyKaraokeState(words, manualWordIdx, 100);
          return true;
        }
        if (currentVerse < slides.length - 1) {
          showVerse(currentVerse + 1);
          return true;
        }
        return false;
      },
      resetCurrentWords() {
        manualWordIdx = -1;
        resetKaraoke(currentVerse);
      },
      markTime() {
        if (!audioEl) return;
        const sec = Math.round(audioEl.currentTime * 10) / 10;
        const idx = Math.min(markIndex, slides.length - 1);
        slides[idx].setAttribute('data-start', String(sec));
        buttons[idx].textContent = `V${idx + 1} (${formatTime(sec)})`;
        showVerse(idx);
        markIndex = idx < slides.length - 1 ? idx + 1 : 0;
        renderTimingOutput();
      },
      markWord() {
        if (!audioEl) return;
        const words = slideWords[currentVerse] || [];
        if (!words.length) return;
        const sec = Math.round(audioEl.currentTime * 100) / 100;
        const ws = getWordStarts(currentVerse);
        ws[wordMarkIndex] = sec;
        const trimmed = ws.slice(0, wordMarkIndex + 1);
        slides[currentVerse].setAttribute('data-word-starts', trimmed.join(','));
        if (wordMarkIndex === 0) {
          slides[currentVerse].setAttribute('data-start', String(Math.round(sec * 10) / 10));
          buttons[currentVerse].textContent = `V${currentVerse + 1} (${formatTime(sec)})`;
        }
        saveWordTimingsToStorage();
        updateKaraokeAtTime(audioEl.currentTime);
        if (wordMarkIndex < words.length - 1) {
          wordMarkIndex += 1;
        } else if (currentVerse < slides.length - 1) {
          showVerse(currentVerse + 1);
        }
        renderTimingOutput();
      },
      resetWords() {
        slides[currentVerse].removeAttribute('data-word-starts');
        wordMarkIndex = 0;
        saveWordTimingsToStorage();
        resetKaraoke(currentVerse);
        renderTimingOutput();
      },
      copyWords(btn) {
        const ws = getWordStarts(currentVerse);
        const text = `data-word-starts="${ws.join(',')}"`;
        navigator.clipboard?.writeText(text).then(() => {
          if (btn) {
            const orig = btn.textContent;
            btn.textContent = 'Copied!';
            setTimeout(() => { btn.textContent = orig; }, 1500);
          }
        });
      }
    };
  }

  // Intro Screen 3-box highlight controller
  let introController = null;
  function setupIntroBoxes() {
    const boxes = Array.from(document.querySelectorAll('.intro-box'));
    if (!boxes.length) return;
    let currentIdx = 0;

    function setActive(index, sync = true) {
      currentIdx = Math.max(0, Math.min(boxes.length - 1, Number(index) || 0));
      boxes.forEach((box, idx) => {
        box.classList.toggle('is-active', idx === currentIdx);
      });
      if (sync && !isPreview && syncCode) {
        void saveIntroIndexCloud(syncCode, currentIdx);
      }
    }

    boxes.forEach((box, idx) => {
      box.addEventListener('click', () => {
        if (!isPreview) setActive(idx, true);
      });
    });

    setActive(0, false);

    introController = {
      next() {
        if (currentIdx < boxes.length - 1) {
          setActive(currentIdx + 1, true);
          return true;
        }
        return false;
      },
      prev() {
        if (currentIdx > 0) {
          setActive(currentIdx - 1, true);
          return true;
        }
        return false;
      },
      setIndex(idx) {
        setActive(idx, false);
      },
    };
  }

  let isNavigating = false;

  function goNextPage() {
    if (isPreview || isNavigating) return;
    const idx = SLIDE_ORDER.indexOf(currentFile);
    if (idx !== -1 && idx < SLIDE_ORDER.length - 1) {
      isNavigating = true;
      window.location.href = withSyncCode(SLIDE_ORDER[idx + 1]);
    }
  }

  function goPrevPage() {
    if (isPreview || isNavigating) return;
    const idx = SLIDE_ORDER.indexOf(currentFile);
    if (idx > 0) {
      isNavigating = true;
      window.location.href = withSyncCode(SLIDE_ORDER[idx - 1]);
    }
  }

  function setupKeyboard() {
    if (isPreview) return;
    document.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.ctrlKey && e.key.toLowerCase() === 'r' && verseController) {
        e.preventDefault();
        verseController.resetCurrentWords();
        return;
      }
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (introController && introController.next()) return;
        if (verseController && verseController.next()) return;
        if (introController && introController.next()) return;
        goNextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (introController && introController.prev()) return;
        if (verseController && verseController.prev()) return;
        if (introController && introController.prev()) return;
        goPrevPage();
      } else if (e.key.toLowerCase() === 'i') {
        const hud = document.querySelector('.tech-hud');
        if (hud) hud.classList.toggle('is-hidden');
      } else if (e.key.toLowerCase() === 'c') {
        const scriptPanel = document.querySelector('.script-panel');
        if (scriptPanel) scriptPanel.classList.toggle('is-hidden');
      } else if (e.key.toLowerCase() === 't' && verseController) {
        verseController.markTime();
      } else if (e.key.toLowerCase() === 'w' && verseController) {
        verseController.markWord();
      } else if (e.key === 'Enter' && (verseController || introController)) {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault();
        if (verseController) {
          if (!verseController.next()) goNextPage();
        } else if (introController) {
          if (!introController.next()) goNextPage();
        }
      } else if (e.key.toLowerCase() === 'l' || e.key === ' ') {
        if (verseController && e.key === ' ') {
          e.preventDefault();
          if (!verseController.nextWord()) goNextPage();
          return;
        }
        if (introController && e.key === ' ') {
          e.preventDefault();
          if (!introController.next()) goNextPage();
          return;
        }
        const btn = document.querySelector('[data-action="effect"]');
        if (document.querySelector('.js-effect-layer')) {
          e.preventDefault();
          toggleLayer('.js-effect-layer', btn);
        }
      } else if (e.key.toLowerCase() === 's') {
        const btn = document.querySelector('[data-action="star"]');
        toggleLayer('.js-star-layer', btn);
      } else if (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const btn = document.querySelector('[data-action="fade"]');
        toggleFade(btn);
      }
    });
  }

  function setupPlaceholderImages() {
    document.querySelectorAll('img.placeholder-img').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
      });
    });
  }

  function setupRemoteChannel() {
    if (!remoteChannelInstance) return;
    const channel = remoteChannelInstance;
    const glowStorageKey = `onightdivine_glow_pos:${currentFile}`;
    const effectLayer = document.querySelector('.js-effect-layer');

    function getGlowPos() {
      const defaultX = effectLayer && effectLayer.classList.contains('light-burst--soft') ? 60 : 50;
      const defaultY = 35;
      if (!effectLayer) return { x: defaultX, y: defaultY };
      const xStr = effectLayer.style.getPropertyValue('--glow-x');
      const yStr = effectLayer.style.getPropertyValue('--glow-y');
      return {
        x: xStr ? parseFloat(xStr) : defaultX,
        y: yStr ? parseFloat(yStr) : defaultY,
      };
    }

    function applyGlowPos(x, y, persist) {
      if (!effectLayer) return;
      const cx = Math.max(0, Math.min(100, Number(x)));
      const cy = Math.max(0, Math.min(100, Number(y)));
      effectLayer.style.setProperty('--glow-x', `${cx}%`);
      effectLayer.style.setProperty('--glow-y', `${cy}%`);
      if (persist) {
        try {
          localStorage.setItem(glowStorageKey, JSON.stringify({ x: cx, y: cy }));
        } catch {
          // Ignore storage errors
        }
      }
    }

    function applyAnimalLayout(animal, x, y, size, persist) {
      const el = document.querySelector(`.js-animal-${animal}`);
      if (!el) return;
      el.style.setProperty('--animal-x', `${Math.max(0, Math.min(100, Number(x)))}%`);
      el.style.setProperty('--animal-y', `${Math.max(0, Math.min(100, Number(y)))}%`);
      el.style.setProperty('--animal-size', `${Math.max(5, Math.min(40, Number(size)))}vw`);
      if (persist) {
        try {
          localStorage.setItem(`onightdivine_animal_layout:${animal}`, JSON.stringify({ x, y, size }));
        } catch {
          // Ignore storage errors
        }
      }
    }

    document.querySelectorAll('.shadow-animal').forEach((el) => {
      const match = el.className.match(/js-animal-(\w+)/);
      if (!match) return;
      try {
        const saved = JSON.parse(localStorage.getItem(`onightdivine_animal_layout:${match[1]}`) || 'null');
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.size)) {
          applyAnimalLayout(match[1], saved.x, saved.y, saved.size, false);
        }
      } catch {
        // Ignore storage errors
      }
    });

    if (effectLayer) {
      try {
        const saved = JSON.parse(localStorage.getItem(glowStorageKey) || 'null');
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          applyGlowPos(saved.x, saved.y, false);
        }
      } catch {
        // Ignore storage errors
      }
    }

    function broadcastScreenRegister() {
      if (isPreview) return;
      channel.postMessage({
        type: 'screen-register',
        screenId,
        screenName,
        page: currentFile,
        title: document.title,
        blackedOut: isScreenBlackedOut,
      });
    }
    broadcastScreenRegisterFn = broadcastScreenRegister;

    function broadcastSceneState() {
      if (isPreview) return;
      const glowPos = getGlowPos();
      channel.postMessage({
        type: 'scene-state',
        page: currentFile,
        title: document.title,
        isSong: Boolean(document.querySelector('.verse-slide')),
        hasIntroBoxes: Boolean(document.querySelector('.intro-box')),
        hasAudio: Boolean(document.querySelector('audio')),
        hasEffect: Boolean(effectLayer),
        hasStar: Boolean(document.querySelector('.js-star-layer')),
        hasShift: Boolean(document.querySelector('.js-shift-bg')),
        hasFade: Boolean(document.querySelector('[data-action="fade"]')),
        hasHud: Boolean(document.querySelector('.tech-hud')),
        hasAnimals: Boolean(document.querySelector('.shadow-animal')),
        glowX: glowPos.x,
        glowY: glowPos.y,
      });
      broadcastScreenRegister();
    }

    const PROCESSED_IDS_KEY = isPreview ? 'onightdivine_preview_processed_remote_ids' : 'onightdivine_processed_remote_ids';
    const processedRemoteIds = new Set(
      (() => {
        try {
          return JSON.parse(sessionStorage.getItem(PROCESSED_IDS_KEY) || '[]');
        } catch {
          return [];
        }
      })()
    );

    function handleAction(action, payload) {
      if (!action) return;
      const remoteId = payload && payload.id;
      if (remoteId) {
        if (processedRemoteIds.has(remoteId)) return;
        processedRemoteIds.add(remoteId);
        if (processedRemoteIds.size > 100) {
          const first = processedRemoteIds.values().next().value;
          processedRemoteIds.delete(first);
        }
        try {
          sessionStorage.setItem(PROCESSED_IDS_KEY, JSON.stringify(Array.from(processedRemoteIds)));
        } catch {
          // Ignore storage errors
        }
      }

      if (action === 'query-scene') {
        if (isPreview) return;
        broadcastSceneState();
        if (syncCode) void saveCurrentSceneCloud(syncCode, currentFile, document.title);
        return;
      }

      if (action === 'query-screens') {
        broadcastScreenRegister();
        return;
      }

      if (action === 'set-blackout' && payload) {
        if (payload.targetScreenId === 'all' || payload.targetScreenId === screenId) {
          applyScreenBlackoutUI(Boolean(payload.blackedOut), false);
          broadcastScreenRegister();
        }
        return;
      }

      if (action === 'rename-screen' && payload) {
        if (payload.targetScreenId === screenId && typeof payload.screenName === 'string' && payload.screenName.trim()) {
          screenName = payload.screenName.trim();
          try {
            sessionStorage.setItem('onightdivine_screen_name', screenName);
          } catch {
            // Ignore storage errors
          }
          if (switcherScreenLabel) switcherScreenLabel.textContent = screenName;
          broadcastScreenRegister();
        }
        return;
      }

      if (action === 'navigate-to' && payload && payload.page) {
        if (!isPreview && !isNavigating && payload.page !== currentFile) {
          isNavigating = true;
          window.location.href = withSyncCode(payload.page);
        }
      } else if (action === 'prev-page') {
        if (introController && introController.prev()) return;
        if (verseController && verseController.prev()) return;
        goPrevPage();
      } else if (action === 'next-page') {
        if (introController && introController.next()) return;
        if (verseController && verseController.next()) return;
        goNextPage();
      } else if (action === 'next-word' && verseController) {
        if (!verseController.nextWord()) goNextPage();
      } else if (action === 'next-verse' && verseController) {
        if (!verseController.next()) goNextPage();
      } else if (action === 'reset-words' && verseController) {
        verseController.resetCurrentWords();
      } else if (action === 'toggle-effect') {
        toggleLayer('.js-effect-layer', document.querySelector('[data-action="effect"]'));
      } else if (action === 'toggle-star') {
        toggleLayer('.js-star-layer', document.querySelector('[data-action="star"]'));
      } else if (action === 'toggle-fade' || action === 'toggle-blackout') {
        if (!payload?.targetScreenId || payload.targetScreenId === 'all' || payload.targetScreenId === screenId) {
          toggleFade(document.querySelector('[data-action="fade"]'));
        }
      } else if (action && action.startsWith('toggle-animal-')) {
        const animalKey = action.slice('toggle-animal-'.length);
        toggleLayer(`.js-animal-${animalKey}`);
      } else if (action === 'toggle-shift') {
        toggleShift(document.querySelector('[data-action="shift"]'));
      } else if (action === 'toggle-hud') {
        const hud = document.querySelector('.tech-hud');
        if (hud) hud.classList.toggle('is-hidden');
      } else if (action === 'toggle-script') {
        const scriptPanel = document.querySelector('.script-panel');
        if (scriptPanel) scriptPanel.classList.toggle('is-hidden');
      } else if (action === 'mark-time' && verseController) {
        verseController.markTime();
      } else if (action === 'mark-word' && verseController) {
        verseController.markWord();
      } else if (action === 'set-glow-pos' && payload) {
        applyGlowPos(payload.x, payload.y, true);
      } else if (action === 'set-animal-layout' && payload) {
        applyAnimalLayout(payload.animal, payload.x, payload.y, payload.size, true);
      } else if (action === 'update-narrators' && payload) {
        applyNarratorNamesToPanel(payload.names || {});
      }
    }

    channel.addEventListener('message', (event) => {
      const action = event.data && event.data.action;
      handleAction(action, event.data);
    });

    // Firebase cross-device sync listeners (scoped by syncCode)
    if (syncCode) {
      subscribeNarrators(syncCode, (names) => {
        try {
          localStorage.setItem('onightdivine_narrator_names_v1', JSON.stringify(names));
        } catch {
          // Ignore storage errors
        }
        applyNarratorNamesToPanel(names);
      });

      function applyAnimalLayout(animal, x, y, size, persist) {
      const el = document.querySelector(`.js-animal-${animal}`);
      if (!el) return;
      el.style.setProperty('--animal-x', `${Math.max(0, Math.min(100, Number(x)))}%`);
      el.style.setProperty('--animal-y', `${Math.max(0, Math.min(100, Number(y)))}%`);
      el.style.setProperty('--animal-size', `${Math.max(5, Math.min(40, Number(size)))}vw`);
      if (persist) {
        try {
          localStorage.setItem(`onightdivine_animal_layout:${animal}`, JSON.stringify({ x, y, size }));
        } catch {
          // Ignore storage errors
        }
      }
    }

    document.querySelectorAll('.shadow-animal').forEach((el) => {
      const match = el.className.match(/js-animal-(\w+)/);
      if (!match) return;
      try {
        const saved = JSON.parse(localStorage.getItem(`onightdivine_animal_layout:${match[1]}`) || 'null');
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.size)) {
          applyAnimalLayout(match[1], saved.x, saved.y, saved.size, false);
        }
      } catch {
        // Ignore storage errors
      }
    });

    if (effectLayer) {
        subscribeGlowPos(syncCode, currentFile, (pos) => {
          if (pos) applyGlowPos(pos.x, pos.y, true);
        });
      }

      if (document.querySelector('.shadow-animal')) {
        subscribeAnimalsLayout(syncCode, (layouts) => {
          Object.entries(layouts).forEach(([animal, pos]) => {
            if (pos) applyAnimalLayout(animal, pos.x, pos.y, pos.size, true);
          });
        });
      }

      subscribeRemoteCommands(syncCode, (payload) => {
        handleAction(payload.action, payload);
      });

      if (introController) {
        subscribeIntroIndex(syncCode, (idx) => {
          introController.setIndex(idx);
        });
      }

      if (!isPreview) {
        void registerScreenCloud(syncCode, {
          id: screenId,
          name: screenName,
          page: currentFile,
          title: document.title,
          online: true,
          lastSeen: Date.now(),
        });

        subscribeScreenBlackout(syncCode, screenId, (blackedOut) => {
          applyScreenBlackoutUI(blackedOut, false);
          broadcastScreenRegister();
        });

        subscribeGlobalBlackout(syncCode, (blackedOut) => {
          applyScreenBlackoutUI(blackedOut, false);
          broadcastScreenRegister();
        });

        subscribeScreens(syncCode, (screens) => {
          const mine = screens && screens[screenId];
          if (mine && mine.name && mine.name.trim() && mine.name.trim() !== screenName) {
            screenName = mine.name.trim();
            try {
              sessionStorage.setItem('onightdivine_screen_name', screenName);
            } catch {
              // Ignore storage errors
            }
            if (switcherScreenLabel) switcherScreenLabel.textContent = screenName;
          }
        });

        void saveCurrentSceneCloud(syncCode, currentFile, document.title);
      }
    }

    if (!isPreview) {
      broadcastSceneState();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (isPreview) {
      document.body.classList.add('is-preview');
    }
    setupBlackoutOverlay();
    buildSwitcher();
    setupHud();
    setupScriptPanel();
    setupIntroBoxes();
    setupVerses();
    setupKeyboard();
    setupRemoteChannel();
    setupPlaceholderImages();
  });
})();
