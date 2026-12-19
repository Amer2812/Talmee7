/* ==========================================================================
   تلميح (Talmee7) — Android PWA Game Engine & Interactive UX Controller
   ========================================================================== */

(() => {
  'use strict';

  const { LEVEL_META, CATEGORIES, BASE_QUESTIONS } = window.TALMEE7_DATA;

  const STORAGE_KEYS = {
    progress: 'talmeeh_progress',
    customQs: 'talmeeh_custom_qs',
    sound: 'talmeeh_sound',
    haptics: 'talmeeh_haptics',
    timer: 'talmeeh_timer',
    theme: 'talmeeh_theme',
    bestStreak: 'talmeeh_best_streak'
  };

  /* ------------------------------------------------------------------------
   * 1. Settings, Theme, Audio & Android Haptics
   * ------------------------------------------------------------------------ */
  let prefs = {
    sound: readBool(STORAGE_KEYS.sound, true),
    haptics: readBool(STORAGE_KEYS.haptics, true),
    timer: readBool(STORAGE_KEYS.timer, false),
    theme: localStorage.getItem(STORAGE_KEYS.theme) || 'light'
  };

  let audioCtx = null;
  let deferredInstallPrompt = null;
  let isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  function readBool(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val === null ? fallback : JSON.parse(val);
    } catch {
      return fallback;
    }
  }

  function applyTheme(theme) {
    prefs.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b2624' : '#0b5c55');

    const moon = document.getElementById('icon-moon');
    const sun = document.getElementById('icon-sun');
    if (moon && sun) {
      moon.classList.toggle('sr-only', theme === 'dark');
      sun.classList.toggle('sr-only', theme !== 'dark');
    }
  }

  function vibrate(pattern) {
    if (!prefs.haptics) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function playTone(freq, duration = 0.12, type = 'sine', vol = 0.11, delay = 0) {
    if (!prefs.sound) return;
    try {
      ensureAudio();
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + delay);
      osc.stop(audioCtx.currentTime + delay + duration);
    } catch {}
  }

  const sfx = {
    tap() {
      playTone(540, 0.055, 'sine', 0.07);
      vibrate(12);
    },
    hint() {
      playTone(440, 0.08, 'triangle', 0.09);
      playTone(620, 0.13, 'triangle', 0.08, 0.06);
      vibrate([15, 25, 18]);
    },
    correct() {
      playTone(523.25, 0.12, 'sine', 0.12, 0);
      playTone(659.25, 0.12, 'sine', 0.12, 0.08);
      playTone(783.99, 0.24, 'sine', 0.14, 0.16);
      vibrate([20, 30, 40]);
    },
    wrong() {
      playTone(250, 0.15, 'sawtooth', 0.055, 0);
      playTone(190, 0.22, 'sawtooth', 0.055, 0.12);
      vibrate([45, 30, 45]);
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        playTone(f, 0.2, 'triangle', 0.12, i * 0.09)
      );
      vibrate([25, 25, 25, 25, 60]);
    },
    tick() {
      playTone(880, 0.035, 'sine', 0.045);
    }
  };

  function updateSoundIcon() {
    document.getElementById('icon-sound-on')?.classList.toggle('sr-only', !prefs.sound);
    document.getElementById('icon-sound-off')?.classList.toggle('sr-only', prefs.sound);
  }

  /* ------------------------------------------------------------------------
   * 2. Real Service Worker & Android PWA Install Handling
   * ------------------------------------------------------------------------ */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function syncInstallButtons() {
    const headerBtn = document.getElementById('btn-header-install');
    const nativeBtn = document.getElementById('btn-native-install');
    if (headerBtn) headerBtn.classList.toggle('is-hidden', isStandalone);
    if (nativeBtn) nativeBtn.style.display = deferredInstallPrompt ? 'inline-flex' : 'none';
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButtons();
    if (state.view === 'home') render();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    isStandalone = true;
    syncInstallButtons();
    closeModal('modal-install');
    showToast('تم تثبيت تطبيق تلميح بنجاح! 🎉');
    if (state.view === 'home') render();
  });

  function triggerNativeInstall() {
    if (!deferredInstallPrompt) {
      openModal('modal-install');
      return;
    }
    sfx.tap();
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.finally(() => {
      deferredInstallPrompt = null;
      syncInstallButtons();
    });
  }

  /* ------------------------------------------------------------------------
   * 3. Data Persistence & Progress Helpers
   * ------------------------------------------------------------------------ */
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadCustomQuestions() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.customQs) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveCustomQuestions(list) {
    localStorage.setItem(STORAGE_KEYS.customQs, JSON.stringify(list));
  }

  function getAllQuestions() {
    return [...BASE_QUESTIONS, ...loadCustomQuestions()];
  }

  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.progress) || '{}') || {};
    } catch {
      return {};
    }
  }

  function saveProgress(prog) {
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(prog));
  }

  function getCatLevelStats(catId, level) {
    const prog = loadProgress();
    return prog[`${catId}_L${level}`] || { solvedIds: [], points: 0 };
  }

  function getTotals() {
    const prog = loadProgress();
    let totalPts = 0;
    let totalSolved = 0;
    Object.values(prog).forEach((entry) => {
      totalPts += entry.points || 0;
      totalSolved += Array.isArray(entry.solvedIds) ? entry.solvedIds.length : 0;
    });
    const bestStreak = parseInt(localStorage.getItem(STORAGE_KEYS.bestStreak) || '0', 10) || 0;
    return { totalPts, totalSolved, bestStreak };
  }

  function isLevelUnlocked(catId, level) {
    if (level === 1) return true;
    const prev = getCatLevelStats(catId, level - 1);
    const prevTotal = getAllQuestions().filter((q) => q.cat === catId && q.level === level - 1).length;
    return prev.points >= LEVEL_META[level].unlockPts || (prevTotal > 0 && prev.solvedIds.length >= prevTotal);
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /* ------------------------------------------------------------------------
   * 4. Application State & Timer
   * ------------------------------------------------------------------------ */
  const ROUND_TIMER_SEC = 30;
  let timerHandle = null;

  const state = {
    view: 'home', // home | levels | game | summary | scores
    mode: 'solo', // solo | family
    answerMode: 'mcq', // mcq | host
    isQuickRound: false,
    activeCat: null,
    activeLevel: 1,
    queue: [],
    results: [], // 'win' | 'loss' per question in queue
    currentIndex: 0,
    revealedHints: 1,
    answered: false,
    lastCorrect: false,
    lastSelected: null,
    lastAwardedPts: 0,
    roundScore: 0,
    streak: 0,
    roundBestStreak: 0,
    timerLeft: ROUND_TIMER_SEC,
    awaitingPass: false,
    unlockedNextLevel: false,
    resetConfirmArmed: false,
    teams: [
      { name: 'فريق الصقور', score: 0 },
      { name: 'فريق النجوم', score: 0 }
    ],
    currentTeamIdx: 0
  };

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startQuestionTimer() {
    stopTimer();
    if (!prefs.timer || state.answered || state.awaitingPass || state.view !== 'game') return;
    state.timerLeft = ROUND_TIMER_SEC;
    timerHandle = setInterval(() => {
      if (state.view !== 'game' || state.answered || state.awaitingPass) {
        stopTimer();
        return;
      }
      state.timerLeft--;
      if (state.timerLeft <= 5 && state.timerLeft > 0) sfx.tick();
      updateTimerDom();
      if (state.timerLeft <= 0) {
        stopTimer();
        handleTimeOut();
      }
    }, 1000);
  }

  function updateTimerDom() {
    const wrap = document.getElementById('timer-ring-wrap');
    const text = document.getElementById('timer-sec-text');
    const fg = document.getElementById('timer-fg-circle');
    if (!wrap || !text || !fg) return;
    text.textContent = `${state.timerLeft}ث`;
    wrap.classList.toggle('urgent', state.timerLeft <= 7);
    const circumference = 2 * Math.PI * 10;
    const offset = circumference * (1 - state.timerLeft / ROUND_TIMER_SEC);
    fg.style.strokeDashoffset = String(offset);
  }

  function handleTimeOut() {
    if (state.answered) return;
    const q = state.queue[state.currentIndex];
    state.answered = true;
    state.lastCorrect = false;
    state.lastAwardedPts = 0;
    state.revealedHints = 4;
    state.streak = 0;
    state.results[state.currentIndex] = 'loss';
    sfx.wrong();
    showToast(`انتهى الوقت! الإجابة الصحيحة: ${q.answer}`);
    render();
  }

  /* ------------------------------------------------------------------------
   * 5. UI Helpers (Toast, Modals, Confetti, Floating Score)
   * ------------------------------------------------------------------------ */
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function showFloatScore(pts) {
    const el = document.createElement('div');
    el.className = 'float-score';
    el.textContent = `+${pts}`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  function fireConfetti(count = 26) {
    const colors = ['#0d9488', '#14b8a6', '#fbbf24', '#f59e0b', '#e11d48', '#2563eb'];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.top = '-12px';
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDuration = `${1 + Math.random() * 0.9}s`;
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 2000);
    }
  }

  function openModal(id) {
    sfx.tap();
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('open');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('open');
  }

  function updateNavActive(navName) {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === navName);
    });
  }

  /* ------------------------------------------------------------------------
   * 6. Game Flow Actions
   * ------------------------------------------------------------------------ */
  function goHome() {
    stopTimer();
    sfx.tap();
    state.view = 'home';
    state.resetConfirmArmed = false;
    updateNavActive('home');
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showScores() {
    stopTimer();
    sfx.tap();
    state.view = 'scores';
    state.resetConfirmArmed = false;
    updateNavActive('scores');
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openCategory(catId) {
    stopTimer();
    sfx.tap();
    state.activeCat = catId;
    state.isQuickRound = false;
    state.view = 'levels';
    updateNavActive('home');
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setMode(mode) {
    sfx.tap();
    if (mode === 'family') {
      openFamilyModal();
    } else {
      state.mode = 'solo';
      state.answerMode = 'mcq';
      render();
    }
  }

  function openFamilyModal() {
    const container = document.getElementById('family-teams-inputs');
    container.innerHTML = state.teams
      .map(
        (t, i) => `
      <div class="team-input-row">
        <input type="text" class="input team-name-input" value="${esc(t.name)}" placeholder="اسم الفريق ${i + 1}" />
        ${i >= 2 ? `<button type="button" class="remove-team-btn" data-remove-team="1" aria-label="حذف الفريق">✕</button>` : ''}
      </div>`
      )
      .join('');
    openModal('modal-family');
  }

  function addFamilyTeamInput() {
    const container = document.getElementById('family-teams-inputs');
    if (container.children.length >= 6) {
      showToast('الحد الأقصى 6 فرق في الجولة');
      return;
    }
    sfx.tap();
    const idx = container.children.length + 1;
    const row = document.createElement('div');
    row.className = 'team-input-row';
    row.innerHTML = `
      <input type="text" class="input team-name-input" value="الفريق ${idx}" placeholder="اسم الفريق ${idx}" />
      <button type="button" class="remove-team-btn" data-remove-team="1" aria-label="حذف الفريق">✕</button>
    `;
    container.appendChild(row);
  }

  function confirmFamilyMode() {
    const inputs = [...document.querySelectorAll('.team-name-input')];
    state.teams = inputs.map((inp, i) => ({
      name: inp.value.trim() || `الفريق ${i + 1}`,
      score: 0
    }));
    state.mode = 'family';
    state.answerMode = 'host';
    state.currentTeamIdx = 0;
    closeModal('modal-family');
    sfx.correct();
    showToast('تم تفعيل التحدي العائلي! اختر فئة أو تحدي سريع');
    render();
  }

  function prepareQueue(questions) {
    return questions.map((q) => ({
      ...q,
      shuffledOptions: Array.isArray(q.options) && q.options.length > 0 ? shuffle(q.options) : null
    }));
  }

  function startQuickChallenge() {
    stopTimer();
    const pool = shuffle(getAllQuestions()).slice(0, 6);
    if (pool.length === 0) return;
    sfx.tap();
    if (state.mode === 'family') {
      state.teams.forEach((t) => (t.score = 0));
      state.currentTeamIdx = 0;
    }
    state.isQuickRound = true;
    state.activeCat = null;
    state.activeLevel = 1;
    state.queue = prepareQueue(pool);
    state.results = new Array(pool.length).fill(null);
    state.currentIndex = 0;
    state.revealedHints = 1;
    state.answered = false;
    state.lastSelected = null;
    state.roundScore = 0;
    state.streak = 0;
    state.roundBestStreak = 0;
    state.awaitingPass = false;
    state.unlockedNextLevel = false;
    state.view = 'game';
    updateNavActive('quick');
    render();
    startQuestionTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startLevel(catId, level) {
    if (!isLevelUnlocked(catId, level)) {
      sfx.wrong();
      showToast(`اجمع ${LEVEL_META[level].unlockPts} نقاط في المستوى السابق لفتح هذا المستوى`);
      return;
    }
    const qs = getAllQuestions().filter((q) => q.cat === catId && q.level === level);
    if (qs.length === 0) {
      showToast('لا توجد أسئلة في هذا المستوى بعد — أضف سؤالاً جديداً!');
      return;
    }
    stopTimer();
    sfx.tap();
    if (state.mode === 'family') {
      state.teams.forEach((t) => (t.score = 0));
      state.currentTeamIdx = 0;
    }
    const stats = getCatLevelStats(catId, level);
    const solvedSet = new Set(stats.solvedIds);
    const orderedQs = [
      ...shuffle(qs.filter((q) => !solvedSet.has(q.id))),
      ...shuffle(qs.filter((q) => solvedSet.has(q.id)))
    ];
    state.isQuickRound = false;
    state.activeCat = catId;
    state.activeLevel = level;
    state.queue = prepareQueue(orderedQs);
    state.results = new Array(qs.length).fill(null);
    state.currentIndex = 0;
    state.revealedHints = 1;
    state.answered = false;
    state.lastSelected = null;
    state.roundScore = 0;
    state.streak = 0;
    state.roundBestStreak = 0;
    state.awaitingPass = false;
    state.unlockedNextLevel = false;
    state.view = 'game';
    updateNavActive('home');
    render();
    startQuestionTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function revealNextHint() {
    if (state.revealedHints < 4 && !state.answered) {
      state.revealedHints++;
      sfx.hint();
      render();
    }
  }

  function toggleAnswerMode() {
    sfx.tap();
    state.answerMode = state.answerMode === 'mcq' ? 'host' : 'mcq';
    render();
  }

  function recordSolvedQuestion(q, pts) {
    const wasNextUnlocked =
      !state.isQuickRound && state.activeLevel < 3
        ? isLevelUnlocked(q.cat, state.activeLevel + 1)
        : true;

    const prog = loadProgress();
    const key = `${q.cat}_L${q.level}`;
    const entry = prog[key] || { solvedIds: [], points: 0 };
    if (!entry.solvedIds.includes(q.id)) {
      entry.solvedIds.push(q.id);
    }
    entry.points += pts;
    prog[key] = entry;
    saveProgress(prog);

    if (!wasNextUnlocked && state.activeLevel < 3 && isLevelUnlocked(q.cat, state.activeLevel + 1)) {
      state.unlockedNextLevel = true;
    }
  }

  function finalizeAnswer(isCorrect, selected = null) {
    stopTimer();
    const q = state.queue[state.currentIndex];
    const pts = isCorrect ? 5 - state.revealedHints : 0;

    state.answered = true;
    state.lastCorrect = isCorrect;
    state.lastSelected = selected;
    state.lastAwardedPts = pts;
    state.revealedHints = 4;
    state.results[state.currentIndex] = isCorrect ? 'win' : 'loss';

    if (isCorrect) {
      state.streak++;
      if (state.streak > state.roundBestStreak) state.roundBestStreak = state.streak;
      const savedBest = parseInt(localStorage.getItem(STORAGE_KEYS.bestStreak) || '0', 10) || 0;
      if (state.streak > savedBest) {
        localStorage.setItem(STORAGE_KEYS.bestStreak, String(state.streak));
      }
      state.roundScore += pts;
      recordSolvedQuestion(q, pts);
      if (state.mode === 'family') {
        state.teams[state.currentTeamIdx].score += pts;
      }
      sfx.correct();
      fireConfetti(22);
      showFloatScore(pts);
      const teamLabel = state.mode === 'family' ? `${state.teams[state.currentTeamIdx].name}: ` : '';
      showToast(`${teamLabel}إجابة صحيحة! +${pts} نقاط 🎉`);
    } else {
      state.streak = 0;
      sfx.wrong();
      showToast(`الإجابة الصحيحة: ${q.answer}`);
    }
    render();
  }

  function nextQuestion() {
    sfx.tap();
    if (state.currentIndex < state.queue.length - 1) {
      state.currentIndex++;
      state.revealedHints = 1;
      state.answered = false;
      state.lastSelected = null;
      state.lastAwardedPts = 0;
      if (state.mode === 'family') {
        state.currentTeamIdx = (state.currentTeamIdx + 1) % state.teams.length;
        state.awaitingPass = true;
        stopTimer();
      } else {
        state.awaitingPass = false;
      }
      render();
      if (!state.awaitingPass) startQuestionTimer();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      stopTimer();
      state.view = 'summary';
      sfx.fanfare();
      fireConfetti(40);
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function readyAfterPass() {
    sfx.tap();
    state.awaitingPass = false;
    render();
    startQuestionTimer();
  }

  function openAddQuestionModal() {
    const select = document.getElementById('aq-cat');
    if (select) {
      select.innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.icon} ${esc(c.name)}</option>`).join('');
      if (state.activeCat) select.value = state.activeCat;
    }
    openModal('modal-add-q');
  }

  function handleSaveCustomQuestion(e) {
    e.preventDefault();
    const cat = document.getElementById('aq-cat').value;
    const level = parseInt(document.getElementById('aq-lvl').value, 10);
    const hints = [
      document.getElementById('aq-h1').value.trim(),
      document.getElementById('aq-h2').value.trim(),
      document.getElementById('aq-h3').value.trim(),
      document.getElementById('aq-h4').value.trim()
    ];
    const answer = document.getElementById('aq-ans').value.trim();
    const optsRaw = document.getElementById('aq-opts').value.trim();
    const fact = document.getElementById('aq-fact').value.trim();

    let options = null;
    if (optsRaw) {
      const distractors = optsRaw
        .split(/[،,]/)
        .map((s) => s.trim())
        .filter((s) => s && s !== answer)
        .slice(0, 3);
      if (distractors.length >= 2) {
        options = [answer, ...distractors];
      }
    }

    const custom = loadCustomQuestions();
    custom.push({
      id: `custom_${Date.now()}`,
      cat,
      level,
      hints,
      answer,
      options,
      fact: fact || 'سؤال مضاف من تصميمك.'
    });
    saveCustomQuestions(custom);
    e.target.reset();
    closeModal('modal-add-q');
    sfx.correct();
    showToast('تم حفظ السؤال وإضافته للفئة بنجاح! ✨');
    render();
  }

  function deleteCustomQuestion(id) {
    const next = loadCustomQuestions().filter((q) => q.id !== id);
    saveCustomQuestions(next);
    sfx.tap();
    showToast('تم حذف السؤال المخصص');
    render();
  }

  /* ------------------------------------------------------------------------
   * 7. View Renderers
   * ------------------------------------------------------------------------ */
  function renderInstallBanner() {
    if (isStandalone) return '';
    return `
      <div class="install-banner">
        <div class="install-banner-info">
          <div class="install-banner-icon">
            <img src="./icons/icon-192.png" alt="" width="44" height="44" />
          </div>
          <div>
            <div class="install-banner-title">ثبّت تلميح على هاتفك الأندرويد</div>
            <div class="install-banner-sub">ملء الشاشة • يعمل بدون إنترنت • مجاني</div>
          </div>
        </div>
        <button type="button" class="install-banner-btn" data-action="install">
          ${deferredInstallPrompt ? 'تثبيت الآن' : 'الطريقة'}
        </button>
      </div>
    `;
  }

  function renderHome() {
    const allQs = getAllQuestions();
    const { totalPts, totalSolved, bestStreak } = getTotals();

    return `
      <div class="view-enter">
        ${renderInstallBanner()}

        <section class="hero-card">
          <div class="hero-top">
            <div>
              <div class="hero-greeting">أهلاً بك في مجلس التحدي</div>
              <h2 class="hero-heading">اكتشف الإجابة من أقل عدد تلميحات</h2>
            </div>
            <div class="hero-score-pill">
              <span class="hero-score-num">${totalPts}</span>
              <span class="hero-score-label">نقطة</span>
            </div>
          </div>

          <div class="hero-stats-row">
            <div class="hero-stat">
              <div class="hero-stat-val">${totalSolved} / ${allQs.length}</div>
              <div class="hero-stat-lbl">أسئلة محلولة</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-val">🔥 ${bestStreak}</div>
              <div class="hero-stat-lbl">أطول سلسلة</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-val">${prefs.timer ? '30ث' : 'مفتوح'}</div>
              <div class="hero-stat-lbl">المؤقت</div>
            </div>
          </div>

          <button id="btn-quick-play" type="button" class="quick-play-btn" data-action="quick">
            <div class="quick-play-meta">
              <span style="font-size:1.35rem;">⚡</span>
              <span>
                تحدي سريع (6 أسئلة عشوائية)
                <span class="quick-play-sub">تشكيلة ذكية من جميع الفئات</span>
              </span>
            </div>
            <span style="font-size:1.15rem;">←</span>
          </button>
        </section>

        <div class="section-header">
          <h2 class="section-title">وضع اللعب</h2>
          <span class="section-meta">4 ← 3 ← 2 ← 1 نقطة</span>
        </div>

        <div class="mode-grid">
          <button type="button" class="mode-card ${state.mode === 'solo' ? 'active-solo' : ''}" data-action="mode-solo">
            <span class="mode-emoji">🎯</span>
            <span class="mode-name">رحلة المستويات</span>
            <span class="mode-desc">تحدي فردي بخيارات ذكية</span>
          </button>
          <button type="button" class="mode-card ${state.mode === 'family' ? 'active-family' : ''}" data-action="mode-family">
            <span class="mode-emoji">👨‍👩‍👧‍👦</span>
            <span class="mode-name">التحدي العائلي</span>
            <span class="mode-desc">فرق وتمرير الهاتف</span>
          </button>
        </div>

        ${
          state.mode === 'family'
            ? `
          <div class="family-strip">
            <div class="family-chips">
              ${state.teams.map((t) => `<span class="team-chip">${esc(t.name)}: ${t.score}</span>`).join('')}
            </div>
            <button type="button" class="link-btn" data-action="edit-family">تعديل الفرق</button>
          </div>`
            : ''
        }

        <div class="section-header">
          <h2 class="section-title">الفئات</h2>
          <span class="section-meta">${allQs.length} سؤالاً متاحاً</span>
        </div>

        <div class="categories-grid">
          ${CATEGORIES.map((cat) => {
            const catQs = allQs.filter((q) => q.cat === cat.id).length;
            const solvedCount = [1, 2, 3].reduce((acc, l) => acc + getCatLevelStats(cat.id, l).solvedIds.length, 0);
            const pct = catQs > 0 ? Math.min(100, Math.round((solvedCount / catQs) * 100)) : 0;
            return `
              <button type="button" class="cat-card" data-open-cat="${cat.id}">
                <div class="cat-card-top">
                  <div class="cat-badge-icon ${cat.gradClass}">${cat.icon}</div>
                  <span class="cat-count-pill">${catQs} سؤال</span>
                </div>
                <div>
                  <h3 class="cat-name">${esc(cat.name)}</h3>
                  <div class="progress-track">
                    <div class="progress-fill ${cat.gradClass}" style="width:${pct}%"></div>
                  </div>
                  <div class="cat-progress-label">
                    <span>الإنجاز ${solvedCount}/${catQs}</span>
                    <span>${pct}%</span>
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderLevels() {
    const cat = CATEGORIES.find((c) => c.id === state.activeCat);
    if (!cat) return renderHome();
    const allQs = getAllQuestions().filter((q) => q.cat === cat.id);

    return `
      <div class="view-enter">
        <div class="sub-topbar">
          <button type="button" class="back-btn" data-action="go-home">→ الرجوع للفئات</button>
          <span class="section-meta">${state.mode === 'family' ? '👨‍👩‍👧‍👦 التحدي العائلي' : '🎯 رحلة المستويات'}</span>
        </div>

        <div class="cat-banner ${cat.gradClass}">
          <div>
            <h2 class="cat-banner-title">${esc(cat.name)}</h2>
            <p class="cat-banner-sub">3 مستويات متدرجة الصعوبة • ${allQs.length} سؤالاً جاهزاً للعب</p>
          </div>
          <div class="cat-banner-emoji">${cat.icon}</div>
        </div>

        <div class="level-list">
          ${[1, 2, 3]
            .map((lvl) => {
              const meta = LEVEL_META[lvl];
              const unlocked = isLevelUnlocked(cat.id, lvl);
              const lvlQs = allQs.filter((q) => q.level === lvl).length;
              const stats = getCatLevelStats(cat.id, lvl);
              const pct = lvlQs > 0 ? Math.min(100, Math.round((stats.solvedIds.length / lvlQs) * 100)) : 0;

              return `
                <button type="button" class="level-card ${unlocked ? '' : 'locked'}" data-start-level="${cat.id}:${lvl}">
                  <div class="level-top">
                    <div class="level-left">
                      <div class="level-num-box">${unlocked ? lvl : '🔒'}</div>
                      <div>
                        <h3 class="level-name">${esc(meta.name)}</h3>
                        <p class="level-sub">${lvlQs} أسئلة في هذا المستوى</p>
                      </div>
                    </div>
                    <span class="pts-badge">${stats.points} نقطة</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill ${cat.gradClass}" style="width:${pct}%"></div>
                  </div>
                  <div class="level-footer">
                    <span style="color:var(--ink-muted);">المحلول: ${stats.solvedIds.length} / ${lvlQs}</span>
                    <span class="level-cta">${unlocked ? 'ابدأ اللعب ←' : `مغلق (${meta.unlockPts} نقاط في السابق)`}</span>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>

        <button type="button" class="dashed-btn" data-action="open-add">
          + إضافة سؤال جديد لفئة ${esc(cat.name)}
        </button>
      </div>
    `;
  }

  function renderGame() {
    const q = state.queue[state.currentIndex];
    if (!q) return renderHome();
    const cat = CATEGORIES.find((c) => c.id === q.cat) || CATEGORIES[0];
    const activeTeam = state.mode === 'family' ? state.teams[state.currentTeamIdx] : null;

    if (state.awaitingPass && activeTeam) {
      return `
        <div class="view-enter">
          <div class="game-topbar">
            <button type="button" class="back-btn" data-action="exit-game">→ خروج</button>
            <div class="game-title-wrap">
              <div class="game-cat-label">${state.isQuickRound ? '⚡ تحدي سريع' : `${cat.icon} ${esc(cat.name)}`}</div>
              <div class="game-q-counter">سؤال ${state.currentIndex + 1} من ${state.queue.length}</div>
            </div>
            <span style="width:60px;"></span>
          </div>

          <div class="pass-card">
            <div class="pass-icon">📱</div>
            <p style="font-size:0.85rem;color:var(--ink-muted);margin:0 0 6px;font-weight:700;">مرّر الهاتف إلى</p>
            <h2 style="margin:0 0 8px;font-size:1.6rem;font-weight:900;">${esc(activeTeam.name)}</h2>
            <p style="font-size:0.86rem;color:var(--ink-secondary);margin:0 0 22px;">
              الرصيد الحالي: <strong>${activeTeam.score} نقطة</strong>
            </p>
            <button type="button" class="btn-gold full-width" data-action="ready-pass">
              جاهز — ابدأ التلميح الأول ←
            </button>
          </div>
        </div>
      `;
    }

    const currentPts = 5 - state.revealedHints;
    const showMcq = state.answerMode === 'mcq' && Array.isArray(q.shuffledOptions) && q.shuffledOptions.length > 0;
    const circumference = 2 * Math.PI * 10;
    const dashOffset = circumference * (1 - state.timerLeft / ROUND_TIMER_SEC);

    return `
      <div class="view-enter">
        <div class="game-topbar">
          <button type="button" class="back-btn" data-action="exit-game">→ خروج</button>
          <div class="game-title-wrap">
            <div class="game-cat-label">${cat.icon} ${esc(cat.name)} ${state.isQuickRound ? '• سريع' : `• م${state.activeLevel}`}</div>
            <div class="game-q-counter">سؤال ${state.currentIndex + 1} من ${state.queue.length}</div>
          </div>
          <button type="button" class="mode-toggle-pill" data-action="toggle-answer-mode">
            ${showMcq ? 'وضع التحكيم' : 'وضع الخيارات'}
          </button>
        </div>

        <div class="question-progress-bar" aria-label="تقدم الجولة">
          ${state.results
            .map((res, idx) => {
              const cls = res === 'win' ? 'done' : res === 'loss' ? 'wrong' : idx === state.currentIndex ? 'current' : '';
              return `<div class="qp-seg ${cls}"></div>`;
            })
            .join('')}
        </div>

        ${
          activeTeam
            ? `
          <div class="turn-banner">
            <span>🎤 دور: ${esc(activeTeam.name)}</span>
            <span>النقاط: ${activeTeam.score}</span>
          </div>`
            : ''
        }

        <div class="game-meta-strip">
          <span class="streak-badge">🔥 سلسلة: ${state.streak}</span>
          ${
            prefs.timer
              ? `
            <div id="timer-ring-wrap" class="timer-ring-wrap ${state.timerLeft <= 7 ? 'urgent' : ''}">
              <svg class="timer-svg" viewBox="0 0 24 24">
                <circle class="timer-bg" cx="12" cy="12" r="10"/>
                <circle id="timer-fg-circle" class="timer-fg" cx="12" cy="12" r="10" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"/>
              </svg>
              <span id="timer-sec-text">${state.timerLeft}ث</span>
            </div>`
              : `<span class="section-meta">نقاط الجولة: ${state.roundScore}</span>`
          }
        </div>

        <div class="card">
          <div class="points-header">
            <span class="points-label">قيمة السؤال الحالية</span>
            <span class="points-value-pill">${currentPts} ${currentPts === 1 ? 'نقطة' : currentPts === 2 ? 'نقطتان' : 'نقاط'}</span>
          </div>

          <div class="points-meter">
            ${[4, 3, 2, 1]
              .map((p, idx) => {
                const isCurrent = idx === state.revealedHints - 1 && !state.answered;
                const isRevealed = idx < state.revealedHints;
                return `<div class="meter-step ${isCurrent ? 'current' : isRevealed ? 'revealed' : ''}">${p} ن</div>`;
              })
              .join('')}
          </div>

          <div class="hints-stack">
            ${q.hints
              .slice(0, state.revealedHints)
              .map(
                (hint, i) => `
              <article class="hint-card ${i === state.revealedHints - 1 && !state.answered ? 'latest' : ''}">
                <div class="hint-card-meta">
                  <span class="hint-tag">التلميح ${i + 1}</span>
                  <span class="hint-pts">${4 - i} ${4 - i === 1 ? 'نقطة' : 4 - i === 2 ? 'نقطتان' : 'نقاط'}</span>
                </div>
                <p class="hint-text">${esc(hint)}</p>
              </article>`
              )
              .join('')}
          </div>

          ${
            !state.answered && state.revealedHints < 4
              ? `
            <button id="btn-next-hint" type="button" class="next-hint-btn" data-action="next-hint">
              <span>إظهار التلميح التالي (${4 - state.revealedHints} نقاط)</span>
              <span>↓</span>
            </button>`
              : ''
          }
        </div>

        ${
          state.answered
            ? `
          <div class="result-card ${state.lastCorrect ? 'is-win' : 'is-loss'}">
            <div class="result-kicker">
              ${state.lastCorrect ? `إجابة صحيحة! أحسنت (+${state.lastAwardedPts} نقاط) 🎉` : 'الإجابة الصحيحة هي:'}
            </div>
            <div class="result-answer">${esc(q.answer)}</div>
            ${q.fact ? `<div class="fact-box">💡 ${esc(q.fact)}</div>` : ''}
            <button id="btn-next-question" type="button" class="btn-primary full-width" data-action="next-question">
              ${state.currentIndex < state.queue.length - 1 ? 'السؤال التالي ←' : 'عرض نتيجة الجولة 🏆'}
            </button>
          </div>`
            : showMcq
            ? `
          <div class="mcq-grid">
            ${q.shuffledOptions
              .map(
                (opt, i) => `
              <button type="button" class="mcq-btn" data-mcq-idx="${i}">
                ${esc(opt)}
              </button>`
              )
              .join('')}
          </div>`
            : `
          <div class="host-actions">
            <button type="button" class="btn-success" data-action="host-win">✓ أجاب صح (+${currentPts})</button>
            <button type="button" class="btn-danger" data-action="host-loss">كشف الإجابة (0)</button>
          </div>`
        }
      </div>
    `;
  }

  function renderSummary() {
    const total = state.queue.length;
    const wins = state.results.filter((r) => r === 'win').length;
    const accuracy = total > 0 ? Math.round((wins / total) * 100) : 0;
    const stars = accuracy >= 85 ? 3 : accuracy >= 50 ? 2 : wins > 0 ? 1 : 0;

    const sortedTeams =
      state.mode === 'family' ? [...state.teams].sort((a, b) => b.score - a.score) : [];

    return `
      <div class="view-enter">
        <section class="summary-hero">
          <div class="stars-row" aria-label="${stars} من 3 نجوم">
            ${[1, 2, 3].map((n) => `<span class="${n <= stars ? '' : 'star-off'}">⭐</span>`).join('')}
          </div>
          <h2 style="margin:0 0 6px;font-size:1.35rem;font-weight:900;">
            ${state.mode === 'family' && sortedTeams[0] ? `الفائز: ${esc(sortedTeams[0].name)} 🏆` : 'انتهت الجولة بنجاح!'}
          </h2>
          <div class="summary-score">+${state.roundScore}</div>
          <p style="margin:4px 0 0;font-size:0.82rem;opacity:0.85;">نقطة مكتسبة في هذه الجولة</p>
        </section>

        ${
          state.unlockedNextLevel
            ? `
          <div class="turn-banner" style="justify-content:center;gap:8px;">
            <span>🔓 تم فتح المستوى ${state.activeLevel + 1} بنجاح!</span>
          </div>`
            : ''
        }

        <div class="summary-grid">
          <div class="summary-stat">
            <div class="summary-stat-val">${wins}/${total}</div>
            <div class="summary-stat-lbl">إجابات صحيحة</div>
          </div>
          <div class="summary-stat">
            <div class="summary-stat-val">${accuracy}%</div>
            <div class="summary-stat-lbl">الدقة</div>
          </div>
          <div class="summary-stat">
            <div class="summary-stat-val">🔥 ${state.roundBestStreak}</div>
            <div class="summary-stat-lbl">أطول سلسلة</div>
          </div>
        </div>

        ${
          state.mode === 'family'
            ? `
          <div class="section-header">
            <h3 class="section-title">منصة التتويج</h3>
          </div>
          <div class="podium-list">
            ${sortedTeams
              .map(
                (t, idx) => `
              <div class="podium-row ${idx === 0 ? 'winner' : ''}">
                <strong>${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`} ${esc(t.name)}</strong>
                <span class="pts-badge">${t.score} نقطة</span>
              </div>`
              )
              .join('')}
          </div>`
            : ''
        }

        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="btn-gold full-width" data-action="replay-round">
            🔄 العب جولة جديدة
          </button>
          ${
            !state.isQuickRound && state.activeCat
              ? `<button type="button" class="btn-primary full-width" data-open-cat="${state.activeCat}">العودة لمستويات الفئة</button>`
              : ''
          }
          <button type="button" class="btn-ghost full-width" data-action="go-home">العودة للرئيسية</button>
        </div>
      </div>
    `;
  }

  function renderScores() {
    const allQs = getAllQuestions();
    const customQs = loadCustomQuestions();
    const { totalPts, totalSolved, bestStreak } = getTotals();

    return `
      <div class="view-enter">
        <section class="summary-hero" style="padding:22px 18px;">
          <div style="font-size:0.78rem;opacity:0.84;font-weight:700;">إجمالي نقاطك المحفوظة</div>
          <div class="summary-score">${totalPts}</div>
          <div style="font-size:0.8rem;opacity:0.86;margin-top:4px;">
            حللت ${totalSolved} من ${allQs.length} سؤالاً • 🔥 أطول سلسلة: ${bestStreak}
          </div>
        </section>

        <div class="section-header">
          <h2 class="section-title">إعدادات التجربة</h2>
        </div>
        <div class="settings-group">
          <div class="setting-row">
            <div>
              <strong style="font-size:0.88rem;display:block;">مؤقت التحدي (30 ثانية)</strong>
              <span style="font-size:0.74rem;color:var(--ink-muted);">عداد دائري حماسي لكل سؤال</span>
            </div>
            <button type="button" class="switch ${prefs.timer ? 'is-on' : ''}" data-action="toggle-timer" aria-label="تبديل المؤقت"></button>
          </div>

          <div class="setting-row">
            <div>
              <strong style="font-size:0.88rem;display:block;">الاهتزاز اللمسي (Haptics)</strong>
              <span style="font-size:0.74rem;color:var(--ink-muted);">استجابة لمسية على هواتف أندرويد</span>
            </div>
            <button type="button" class="switch ${prefs.haptics ? 'is-on' : ''}" data-action="toggle-haptics" aria-label="تبديل الاهتزاز"></button>
          </div>

          <div class="setting-row">
            <div>
              <strong style="font-size:0.88rem;display:block;">الوضع الليلي (مجلس الليل)</strong>
              <span style="font-size:0.74rem;color:var(--ink-muted);">مريح للعين في التجمعات المسائية</span>
            </div>
            <button type="button" class="switch ${prefs.theme === 'dark' ? 'is-on' : ''}" data-action="toggle-theme" aria-label="تبديل الوضع الليلي"></button>
          </div>
        </div>

        <div class="section-header">
          <h2 class="section-title">التقدم حسب الفئة</h2>
        </div>
        <div class="scores-list">
          ${CATEGORIES.map((cat) => {
            const catTotal = allQs.filter((q) => q.cat === cat.id).length;
            let catPts = 0;
            let catSolved = 0;
            [1, 2, 3].forEach((l) => {
              const s = getCatLevelStats(cat.id, l);
              catPts += s.points;
              catSolved += s.solvedIds.length;
            });
            return `
              <div class="score-row">
                <div class="score-row-left">
                  <div class="cat-badge-icon ${cat.gradClass}" style="width:42px;height:42px;font-size:1.3rem;">${cat.icon}</div>
                  <div>
                    <strong style="font-size:0.9rem;display:block;">${esc(cat.name)}</strong>
                    <span style="font-size:0.74rem;color:var(--ink-muted);">المحلول: ${catSolved} / ${catTotal}</span>
                  </div>
                </div>
                <span class="pts-badge">${catPts} ن</span>
              </div>
            `;
          }).join('')}
        </div>

        ${
          customQs.length > 0
            ? `
          <div class="section-header">
            <h2 class="section-title">أسئلتك المضافة (${customQs.length})</h2>
          </div>
          <div class="scores-list">
            ${customQs
              .map((q) => {
                const cat = CATEGORIES.find((c) => c.id === q.cat);
                return `
                  <div class="custom-q-item">
                    <div>
                      <strong style="font-size:0.86rem;display:block;">${esc(q.answer)}</strong>
                      <span style="font-size:0.72rem;color:var(--ink-muted);">${cat ? `${cat.icon} ${esc(cat.name)}` : ''} • مستوى ${q.level}</span>
                    </div>
                    <button type="button" class="remove-team-btn" data-delete-custom="${esc(q.id)}" aria-label="حذف السؤال">🗑</button>
                  </div>`;
              })
              .join('')}
          </div>`
            : ''
        }

        <button type="button" class="btn-ghost full-width" style="color:var(--danger-ink);" data-action="reset-progress">
          ${state.resetConfirmArmed ? 'اضغط مرة أخرى لتأكيد تصفير النقاط' : 'إعادة تصفير سجل النقاط والتقدم'}
        </button>
      </div>
    `;
  }

  function render() {
    const app = document.getElementById('app');
    if (!app) return;
    if (state.view === 'home') app.innerHTML = renderHome();
    else if (state.view === 'levels') app.innerHTML = renderLevels();
    else if (state.view === 'game') app.innerHTML = renderGame();
    else if (state.view === 'summary') app.innerHTML = renderSummary();
    else if (state.view === 'scores') app.innerHTML = renderScores();
  }

  /* ------------------------------------------------------------------------
   * 8. Event Delegation & Initialization
   * ------------------------------------------------------------------------ */
  function bindEvents() {
    document.getElementById('btn-brand-home')?.addEventListener('click', goHome);

    document.getElementById('btn-theme')?.addEventListener('click', () => {
      sfx.tap();
      applyTheme(prefs.theme === 'dark' ? 'light' : 'dark');
      showToast(prefs.theme === 'dark' ? 'تم تفعيل وضع مجلس الليل 🌙' : 'تم تفعيل الوضع النهاري ☀️');
      if (state.view === 'scores') render();
    });

    document.getElementById('btn-sound')?.addEventListener('click', () => {
      prefs.sound = !prefs.sound;
      localStorage.setItem(STORAGE_KEYS.sound, JSON.stringify(prefs.sound));
      updateSoundIcon();
      if (prefs.sound) sfx.tap();
      showToast(prefs.sound ? 'تم تشغيل المؤثرات الصوتية' : 'تم كتم الصوت');
    });

    document.getElementById('btn-header-install')?.addEventListener('click', () => {
      if (deferredInstallPrompt) triggerNativeInstall();
      else openModal('modal-install');
    });

    document.getElementById('btn-native-install')?.addEventListener('click', triggerNativeInstall);

    document.getElementById('nav-home')?.addEventListener('click', goHome);
    document.getElementById('nav-quick')?.addEventListener('click', startQuickChallenge);
    document.getElementById('nav-add')?.addEventListener('click', openAddQuestionModal);
    document.getElementById('nav-scores')?.addEventListener('click', showScores);

    document.getElementById('btn-add-team')?.addEventListener('click', addFamilyTeamInput);
    document.getElementById('btn-confirm-family')?.addEventListener('click', confirmFamilyMode);
    document.getElementById('form-add-q')?.addEventListener('submit', handleSaveCustomQuestion);

    // Close modals on backdrop click or close button
    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }
      if (e.target.classList.contains('modal-backdrop')) {
        e.target.classList.remove('open');
        return;
      }
      const removeTeamBtn = e.target.closest('[data-remove-team]');
      if (removeTeamBtn) {
        removeTeamBtn.parentElement?.remove();
        return;
      }
    });

    // Main app delegated interactions
    document.getElementById('app')?.addEventListener('click', (e) => {
      const catBtn = e.target.closest('[data-open-cat]');
      if (catBtn) {
        openCategory(catBtn.dataset.openCat);
        return;
      }

      const lvlBtn = e.target.closest('[data-start-level]');
      if (lvlBtn) {
        const [catId, lvl] = lvlBtn.dataset.startLevel.split(':');
        startLevel(catId, parseInt(lvl, 10));
        return;
      }

      const mcqBtn = e.target.closest('[data-mcq-idx]');
      if (mcqBtn && !state.answered) {
        const q = state.queue[state.currentIndex];
        const chosen = q.shuffledOptions[parseInt(mcqBtn.dataset.mcqIdx, 10)];
        finalizeAnswer(chosen === q.answer, chosen);
        return;
      }

      const delCustom = e.target.closest('[data-delete-custom]');
      if (delCustom) {
        deleteCustomQuestion(delCustom.dataset.deleteCustom);
        return;
      }

      const actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      const action = actEl.dataset.action;

      if (action === 'install') triggerNativeInstall();
      else if (action === 'quick') startQuickChallenge();
      else if (action === 'mode-solo') setMode('solo');
      else if (action === 'mode-family' || action === 'edit-family') setMode('family');
      else if (action === 'go-home') goHome();
      else if (action === 'open-add') openAddQuestionModal();
      else if (action === 'exit-game') {
        if (state.isQuickRound || !state.activeCat) goHome();
        else openCategory(state.activeCat);
      } else if (action === 'toggle-answer-mode') toggleAnswerMode();
      else if (action === 'next-hint') revealNextHint();
      else if (action === 'host-win') finalizeAnswer(true);
      else if (action === 'host-loss') finalizeAnswer(false);
      else if (action === 'next-question') nextQuestion();
      else if (action === 'ready-pass') readyAfterPass();
      else if (action === 'replay-round') {
        if (state.isQuickRound) startQuickChallenge();
        else if (state.activeCat) startLevel(state.activeCat, state.activeLevel);
        else goHome();
      } else if (action === 'toggle-timer') {
        prefs.timer = !prefs.timer;
        localStorage.setItem(STORAGE_KEYS.timer, JSON.stringify(prefs.timer));
        sfx.tap();
        showToast(prefs.timer ? 'تم تفعيل مؤقت 30 ثانية ⏱️' : 'تم إيقاف المؤقت');
        render();
      } else if (action === 'toggle-haptics') {
        prefs.haptics = !prefs.haptics;
        localStorage.setItem(STORAGE_KEYS.haptics, JSON.stringify(prefs.haptics));
        if (prefs.haptics) vibrate(25);
        showToast(prefs.haptics ? 'تم تفعيل الاهتزاز اللمسي' : 'تم إيقاف الاهتزاز');
        render();
      } else if (action === 'toggle-theme') {
        sfx.tap();
        applyTheme(prefs.theme === 'dark' ? 'light' : 'dark');
        render();
      } else if (action === 'reset-progress') {
        if (!state.resetConfirmArmed) {
          state.resetConfirmArmed = true;
          sfx.tap();
          render();
          return;
        }
        localStorage.removeItem(STORAGE_KEYS.progress);
        localStorage.removeItem(STORAGE_KEYS.bestStreak);
        state.resetConfirmArmed = false;
        sfx.wrong();
        showToast('تم تصفير سجل التقدم والنقاط');
        render();
      }
    });
  }

  function handleShortcutParams() {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'quick') startQuickChallenge();
    else if (action === 'family') openFamilyModal();
    else if (action === 'add') openAddQuestionModal();
  }

  window.addEventListener('DOMContentLoaded', () => {
    applyTheme(prefs.theme);
    updateSoundIcon();
    syncInstallButtons();
    registerServiceWorker();
    bindEvents();
    render();
    handleShortcutParams();
  });
})();
