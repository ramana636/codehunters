(() => {
  "use strict";

  // =========================================================================
  // 1. Core Game Logic (Faithful port of CodeHunter.py)
  // =========================================================================

  function generateSecret() {
    const pool = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 4).join("");
  }

  function evaluateGuess(guess, secret) {
    let correctDigits = 0;
    let correctPositions = 0;
    for (let i = 0; i < 4; i++) {
      if (secret.includes(guess[i])) {
        correctDigits++;
      }
      if (guess[i] === secret[i]) {
        correctPositions++;
      }
    }
    return { correctDigits, correctPositions };
  }

  function getAgentRank(attempts) {
    if (attempts <= 2) return "Mythic Ghost";
    if (attempts <= 4) return "Master";
    if (attempts <= 6) return "Code Hunter";
    if (attempts <= 9) return "Vault Breaker";
    return "Sleuth";
  }

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  // =========================================================================
  // 2. Application State & Persistence
  // =========================================================================

  const STATS_KEY = "codehunter_stats_v1";

  function loadStats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STATS_KEY));
      if (parsed && typeof parsed.played === "number") return parsed;
    } catch (_) {}
    return { played: 0, wins: 0, streak: 0, bestAttempts: null };
  }

  function saveStats(stats) {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  }

  const state = {
    view: "lobby", // 'lobby' | 'game'
    mode: "classic", // 'classic' | 'blitz' | 'master'
    secret: "",
    currentGuess: [],
    attempts: [], // [{ guess, correctDigits, correctPositions }]
    locked: false,
    elapsedSeconds: 0,
    blitzRemaining: 90,
    timerId: null,
    stats: loadStats(),
  };

  // =========================================================================
  // 3. DOM References
  // =========================================================================

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    viewLobby: $("#view-lobby"),
    viewGame: $("#view-game"),
    brandHome: $("#brand-home"),
    hudStreak: $("#hud-streak"),
    hudBest: $("#hud-best"),
    btnSound: $("#btn-sound"),
    iconSoundOn: $("#icon-sound-on"),
    iconSoundOff: $("#icon-sound-off"),
    btnRules: $("#btn-rules"),
    btnLobbyRules: $("#btn-lobby-rules"),
    btnStats: $("#btn-stats"),
    btnStartGame: $("#btn-start-game"),
    modeCards: $$(".mode-card"),
    activeModePill: $("#active-mode-pill"),
    attemptCount: $("#game-attempt-count"),
    attemptCap: $("#game-attempt-cap"),
    gameTimer: $("#game-timer"),
    bannerText: $("#banner-text"),
    cipherSlots: $("#cipher-slots"),
    slots: $$("#cipher-slots .slot"),
    gameToast: $("#game-toast"),
    keypadButtons: $$("#keypad .key-btn"),
    btnClear: $("#btn-clear"),
    btnBackspace: $("#btn-backspace"),
    btnSubmit: $("#btn-submit"),
    noteChips: $$("#scratchpad .note-chip"),
    btnGiveUp: $("#btn-give-up"),
    btnNewCode: $("#btn-new-code"),
    attemptLog: $("#attempt-log"),
    logEmpty: $("#log-empty"),
    modalEndgame: $("#modal-endgame"),
    endgameBadge: $("#endgame-badge"),
    endgameTitle: $("#endgame-title"),
    endgameSub: $("#endgame-sub"),
    revealedCode: $("#revealed-code"),
    endAttempts: $("#end-attempts"),
    endTime: $("#end-time"),
    endRank: $("#end-rank"),
    btnPlayAgain: $("#btn-play-again"),
    btnShare: $("#btn-share"),
    btnBackLobby: $("#btn-back-lobby"),
    modalRules: $("#modal-rules"),
    closeRules: $("#close-rules"),
    modalStats: $("#modal-stats"),
    closeStats: $("#close-stats"),
    statPlayed: $("#stat-played"),
    statWinrate: $("#stat-winrate"),
    statStreak: $("#stat-streak"),
    statBest: $("#stat-best"),
    btnResetStats: $("#btn-reset-stats"),
  };

  // =========================================================================
  // 4. UI Rendering & Helpers
  // =========================================================================

  let toastTimer = null;

  function showToast(msg, type = "error") {
    clearTimeout(toastTimer);
    els.gameToast.textContent = msg;
    els.gameToast.className = `game-toast show ${type === "info" ? "info" : ""}`;
    toastTimer = setTimeout(() => {
      els.gameToast.classList.remove("show");
    }, 2400);
  }

  function shakeSlots() {
    els.cipherSlots.classList.remove("shake");
    void els.cipherSlots.offsetWidth;
    els.cipherSlots.classList.add("shake");
  }

  function updateHudStats() {
    els.hudStreak.textContent = String(state.stats.streak);
    els.hudBest.textContent = state.stats.bestAttempts !== null ? String(state.stats.bestAttempts) : "--";

    const winrate = state.stats.played > 0
      ? Math.round((state.stats.wins / state.stats.played) * 100)
      : 0;
    els.statPlayed.textContent = String(state.stats.played);
    els.statWinrate.textContent = `${winrate}%`;
    els.statStreak.textContent = String(state.stats.streak);
    els.statBest.textContent = state.stats.bestAttempts !== null ? String(state.stats.bestAttempts) : "--";
  }

  function updateSoundIcons() {
    const muted = window.soundFX.muted;
    els.iconSoundOn.classList.toggle("hidden", muted);
    els.iconSoundOff.classList.toggle("hidden", !muted);
  }

  function renderSlots(popIndex = -1) {
    els.slots.forEach((slot, idx) => {
      const val = state.currentGuess[idx] || "";
      const charEl = slot.querySelector(".slot-char");
      charEl.textContent = val;

      slot.classList.toggle("filled", Boolean(val));
      slot.classList.toggle("active", idx === state.currentGuess.length && !state.locked);

      slot.classList.remove("pop");
      if (idx === popIndex) {
        void slot.offsetWidth;
        slot.classList.add("pop");
      }
    });

    // Disable keypad digits already in the current guess
    els.keypadButtons.forEach((btn) => {
      const d = btn.dataset.digit;
      btn.disabled = state.locked || state.currentGuess.includes(d) || state.currentGuess.length >= 4;
    });

    els.btnSubmit.disabled = state.locked || state.currentGuess.length !== 4;
  }

  function renderTimer() {
    if (state.mode === "blitz") {
      els.gameTimer.textContent = formatTime(state.blitzRemaining);
      els.gameTimer.classList.toggle("urgent", state.blitzRemaining <= 15);
    } else {
      els.gameTimer.textContent = formatTime(state.elapsedSeconds);
      els.gameTimer.classList.remove("urgent");
    }
  }

  function renderAttemptHeader() {
    const nextNum = state.attempts.length + 1;
    els.attemptCount.textContent = String(state.locked ? state.attempts.length : nextNum);
    if (state.mode === "master") {
      els.attemptCap.classList.remove("hidden");
    } else {
      els.attemptCap.classList.add("hidden");
    }
  }

  function makePips(count, colorClass) {
    let html = '<span class="pips">';
    for (let i = 0; i < 4; i++) {
      html += `<span class="pip ${i < count ? colorClass : ""}"></span>`;
    }
    html += "</span>";
    return html;
  }

  function appendAttemptRow(entry, index, isWin) {
    els.logEmpty.classList.add("hidden");

    const row = document.createElement("div");
    row.className = `attempt-row${isWin ? " is-win" : ""}`;

    const digitsHtml = entry.guess
      .split("")
      .map((d) => `<span class="digit-chip">${d}</span>`)
      .join("");

    row.innerHTML = `
      <span class="attempt-num">#${String(index).padStart(2, "0")}</span>
      <div class="attempt-digits">${digitsHtml}</div>
      <div class="attempt-signals">
        <div class="signal-box digits" title="Correct digits in the secret">
          <span class="signal-lbl">DIGITS</span>
          <span class="signal-val">${entry.correctDigits}</span>
          ${makePips(entry.correctDigits, "on-cyan")}
        </div>
        <div class="signal-box positions" title="Correct digits in the exact right position">
          <span class="signal-lbl">POS</span>
          <span class="signal-val">${entry.correctPositions}</span>
          ${makePips(entry.correctPositions, "on-emerald")}
        </div>
      </div>
    `;

    // Prepend newest attempt at the top for effortless scanning
    els.attemptLog.prepend(row);
  }

  function resetScratchpad() {
    els.noteChips.forEach((chip) => {
      chip.dataset.state = "neutral";
    });
  }

  // =========================================================================
  // 5. Game Lifecycle & Transitions
  // =========================================================================

  function stopTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    renderTimer();
    state.timerId = setInterval(() => {
      if (state.locked) return;
      state.elapsedSeconds++;
      if (state.mode === "blitz") {
        state.blitzRemaining = Math.max(0, state.blitzRemaining - 1);
        renderTimer();
        if (state.blitzRemaining === 0) {
          finishGame(false, "Security Lockdown! Time expired.");
        }
      } else {
        renderTimer();
      }
    }, 1000);
  }

  function switchView(target) {
    state.view = target;
    els.modalRules.classList.add("hidden");
    els.modalStats.classList.add("hidden");
    if (target === "lobby") {
      stopTimer();
      els.modalEndgame.classList.add("hidden");
      els.viewGame.classList.add("hidden");
      els.viewLobby.classList.remove("hidden");
    } else {
      els.viewLobby.classList.add("hidden");
      els.viewGame.classList.remove("hidden");
    }
  }

  function startNewMission() {
    state.secret = generateSecret();
    state.currentGuess = [];
    state.attempts = [];
    state.locked = false;
    state.elapsedSeconds = 0;
    state.blitzRemaining = 90;

    const modeLabels = {
      classic: "CLASSIC HUNTER",
      blitz: "CYBER BLITZ · 90S",
      master: "7-SHOT HEIST",
    };
    els.activeModePill.textContent = modeLabels[state.mode];
    els.bannerText.textContent = "Enter 4 unique digits (1–9) to probe the lock";

    // Clear previous log rows
    els.attemptLog.querySelectorAll(".attempt-row").forEach((r) => r.remove());
    els.logEmpty.classList.remove("hidden");
    els.modalEndgame.classList.add("hidden");

    resetScratchpad();
    renderAttemptHeader();
    renderSlots();
    switchView("game");
    startTimer();
    window.soundFX.ensureContext();
  }

  function inputDigit(digit) {
    if (state.locked || state.view !== "game") return;
    if (digit === "0") {
      window.soundFX.error();
      shakeSlots();
      showToast("Vault cipher uses digits 1–9 only (no zero)!");
      return;
    }
    if (state.currentGuess.includes(digit)) {
      window.soundFX.error();
      shakeSlots();
      showToast("All digits must be different!");
      return;
    }
    if (state.currentGuess.length >= 4) {
      return;
    }

    const idx = state.currentGuess.length;
    state.currentGuess.push(digit);
    window.soundFX.keyTap(idx);
    renderSlots(idx);
  }

  function removeLastDigit() {
    if (state.locked || state.view !== "game") return;
    if (state.currentGuess.length === 0) return;
    state.currentGuess.pop();
    window.soundFX.backspace();
    renderSlots();
  }

  function clearDigits() {
    if (state.locked || state.view !== "game") return;
    if (state.currentGuess.length === 0) return;
    state.currentGuess = [];
    window.soundFX.backspace();
    renderSlots();
  }

  function submitGuess() {
    if (state.locked || state.view !== "game") return;
    if (state.currentGuess.length !== 4) {
      window.soundFX.error();
      shakeSlots();
      showToast("Enter exactly 4 digits!");
      return;
    }

    const guess = state.currentGuess.join("");
    if (new Set(guess).size !== 4) {
      window.soundFX.error();
      shakeSlots();
      showToast("All digits must be different!");
      return;
    }

    state.locked = true;
    els.cipherSlots.classList.add("decoding");

    const { correctDigits, correctPositions } = evaluateGuess(guess, state.secret);
    const isWin = guess === state.secret;

    window.soundFX.scan(correctPositions, correctDigits);

    setTimeout(() => {
      els.cipherSlots.classList.remove("decoding");

      const entry = { guess, correctDigits, correctPositions };
      state.attempts.push(entry);
      appendAttemptRow(entry, state.attempts.length, isWin);

      if (isWin) {
        finishGame(true);
        return;
      }

      // Check 7-shot failure condition
      if (state.mode === "master" && state.attempts.length >= 7) {
        finishGame(false, "Vault sealed! Out of 7 attempts.");
        return;
      }

      // Dynamic encouraging status banner
      if (correctPositions >= 3) {
        els.bannerText.textContent = "🔥 So close! 3 positions locked in!";
      } else if (correctDigits === 4) {
        els.bannerText.textContent = "💡 You found all 4 digits — now unscramble their order!";
      } else if (correctDigits === 0) {
        els.bannerText.textContent = "❄️ Zero hits — cross those 4 digits out below!";
      } else {
        els.bannerText.textContent = `Signal received: ${correctDigits} digit(s), ${correctPositions} position(s).`;
      }

      state.locked = false;
      state.currentGuess = [];
      renderAttemptHeader();
      renderSlots();
    }, 340);
  }

  function finishGame(won, customReason = null) {
    state.locked = true;
    stopTimer();

    const totalAttempts = state.attempts.length;
    state.stats.played += 1;

    if (won) {
      state.stats.wins += 1;
      state.stats.streak += 1;
      if (state.stats.bestAttempts === null || totalAttempts < state.stats.bestAttempts) {
        state.stats.bestAttempts = totalAttempts;
      }
      window.soundFX.win();
      launchConfetti();
    } else {
      state.stats.streak = 0;
      window.soundFX.lose();
    }

    saveStats(state.stats);
    updateHudStats();
    renderAttemptHeader();

    // Populate endgame modal
    els.endgameBadge.textContent = won ? "VAULT BREACHED" : "MISSION FAILED";
    els.endgameBadge.classList.toggle("loss", !won);
    els.endgameTitle.textContent = won ? "Hurray! Code Cracked!" : "Vault Lockdown";
    els.endgameSub.textContent = won
      ? `The number is correct — total attempts took: ${totalAttempts}`
      : (customReason || "Thanks for playing! Ready for another run?");

    els.revealedCode.innerHTML = state.secret
      .split("")
      .map((d) => `<span>${d}</span>`)
      .join("");

    els.endAttempts.textContent = String(totalAttempts);
    els.endTime.textContent = formatTime(state.elapsedSeconds);
    els.endRank.textContent = won ? getAgentRank(totalAttempts) : "Busted";

    els.modalEndgame.classList.remove("hidden");
  }

  function copySignalCard() {
    const rows = state.attempts
      .map((a, i) => {
        const dPips = "🟦".repeat(a.correctDigits) + "⬜".repeat(4 - a.correctDigits);
        const pPips = "🟩".repeat(a.correctPositions) + "⬜".repeat(4 - a.correctPositions);
        return `#${i + 1} ${dPips} | ${pPips}`;
      })
      .join("\n");

    const header = `🔐 CODE HUNTER (${state.mode.toUpperCase()}) — ${state.attempts.length} attempts (${formatTime(state.elapsedSeconds)})`;
    const text = `${header}\n${rows}`;

    const markCopied = () => {
      els.btnShare.textContent = "✅ Copied to Clipboard!";
      setTimeout(() => {
        els.btnShare.textContent = "📋 Copy Signal Card";
      }, 2000);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(() => {});
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        markCopied();
      } catch (_) {}
      document.body.removeChild(ta);
    }
  }

  // =========================================================================
  // 6. Event Bindings
  // =========================================================================

  els.modeCards.forEach((card) => {
    card.addEventListener("click", () => {
      els.modeCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      state.mode = card.dataset.mode;
      window.soundFX.keyTap(1);
    });
  });

  els.btnStartGame.addEventListener("click", startNewMission);
  els.btnPlayAgain.addEventListener("click", startNewMission);
  els.btnNewCode.addEventListener("click", startNewMission);

  els.btnBackLobby.addEventListener("click", () => switchView("lobby"));
  els.btnGiveUp.addEventListener("click", () => {
    if (!state.locked && state.attempts.length > 0) {
      finishGame(false, `Aborted! The secret code was ${state.secret}.`);
    } else {
      switchView("lobby");
    }
  });
  els.brandHome.addEventListener("click", () => switchView("lobby"));

  els.keypadButtons.forEach((btn) => {
    btn.addEventListener("click", () => inputDigit(btn.dataset.digit));
  });

  els.btnBackspace.addEventListener("click", removeLastDigit);
  els.btnClear.addEventListener("click", clearDigits);
  els.btnSubmit.addEventListener("click", submitGuess);
  els.btnShare.addEventListener("click", copySignalCard);

  // Detective Notes Cycle: neutral -> out -> maybe -> locked -> neutral
  const noteCycle = ["neutral", "out", "maybe", "locked"];
  els.noteChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const current = chip.dataset.state || "neutral";
      const next = noteCycle[(noteCycle.indexOf(current) + 1) % noteCycle.length];
      chip.dataset.state = next;
      window.soundFX.keyTap(0);
    });
  });

  // Modals
  const openModal = (m) => m.classList.remove("hidden");
  const closeModal = (m) => m.classList.add("hidden");

  els.btnRules.addEventListener("click", () => openModal(els.modalRules));
  els.btnLobbyRules.addEventListener("click", () => openModal(els.modalRules));
  els.closeRules.addEventListener("click", () => closeModal(els.modalRules));
  els.modalRules.addEventListener("click", (e) => {
    if (e.target === els.modalRules) closeModal(els.modalRules);
  });

  els.btnStats.addEventListener("click", () => openModal(els.modalStats));
  els.closeStats.addEventListener("click", () => closeModal(els.modalStats));
  els.modalStats.addEventListener("click", (e) => {
    if (e.target === els.modalStats) closeModal(els.modalStats);
  });

  els.btnResetStats.addEventListener("click", () => {
    state.stats = { played: 0, wins: 0, streak: 0, bestAttempts: null };
    saveStats(state.stats);
    updateHudStats();
  });

  els.btnSound.addEventListener("click", () => {
    window.soundFX.toggleMute();
    updateSoundIcons();
  });

  // Keyboard Support
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Close open overlays on Escape
    if (!els.modalRules.classList.contains("hidden")) {
      if (e.key === "Escape") closeModal(els.modalRules);
      return;
    }
    if (!els.modalStats.classList.contains("hidden")) {
      if (e.key === "Escape") closeModal(els.modalStats);
      return;
    }

    // Lobby / Endgame quick-command shortcuts (homage to CodeHunter.py '1' and '2')
    if (!els.modalEndgame.classList.contains("hidden")) {
      if (e.key === "1" || e.key === "Enter") startNewMission();
      if (e.key === "2" || e.key === "Escape") switchView("lobby");
      return;
    }

    if (state.view === "lobby") {
      if (e.key === "1" || e.key === "Enter") {
        e.preventDefault();
        startNewMission();
      }
      return;
    }

    // Active Game Input
    if (e.key >= "0" && e.key <= "9") {
      e.preventDefault();
      // Briefly animate pressed keypad button
      const btn = els.keypadButtons.find((b) => b.dataset.digit === e.key);
      if (btn) {
        btn.classList.add("pressed");
        setTimeout(() => btn.classList.remove("pressed"), 110);
      }
      inputDigit(e.key);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      removeLastDigit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      clearDigits();
    } else if (e.key === "Enter") {
      e.preventDefault();
      submitGuess();
    }
  });

  // =========================================================================
  // 7. Ambient Cipher Matrix & Victory Confetti Canvases
  // =========================================================================

  const bgCanvas = document.getElementById("bg-canvas");
  const bgCtx = bgCanvas.getContext("2d");
  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas.getContext("2d");

  let particles = [];
  let confetti = [];
  const pointer = { x: -999, y: -999 };

  function resizeCanvases() {
    bgCanvas.width = fxCanvas.width = window.innerWidth;
    bgCanvas.height = fxCanvas.height = window.innerHeight;
  }

  function initParticles() {
    const count = Math.min(45, Math.floor(window.innerWidth / 28));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      char: String(Math.floor(Math.random() * 9) + 1),
      alpha: 0.08 + Math.random() * 0.16,
      size: 11 + Math.random() * 6,
    }));
  }

  function launchConfetti() {
    const colors = ["#22d3ee", "#10b981", "#8b5cf6", "#f59e0b", "#f43f5e", "#ffffff"];
    const cx = fxCanvas.width / 2;
    const cy = fxCanvas.height / 2;
    for (let i = 0; i < 120; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 10;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.25,
        life: 1,
      });
    }
  }

  function animateLoop() {
    // Background particles
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -20) p.x = bgCanvas.width + 20;
      if (p.x > bgCanvas.width + 20) p.x = -20;
      if (p.y < -20) p.y = bgCanvas.height + 20;
      if (p.y > bgCanvas.height + 20) p.y = -20;

      // Subtle mouse repulsion
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 120 && dist > 1) {
        p.x += (dx / dist) * 0.6;
        p.y += (dy / dist) * 0.6;
      }

      bgCtx.font = `700 ${p.size}px "JetBrains Mono", monospace`;
      bgCtx.fillStyle = `rgba(34, 211, 238, ${p.alpha})`;
      bgCtx.fillText(p.char, p.x, p.y);
    }

    // Confetti burst
    if (confetti.length > 0) {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.22; // gravity
        c.vx *= 0.99;
        c.rot += c.vRot;
        c.life -= 0.012;

        if (c.life <= 0 || c.y > fxCanvas.height + 30) {
          confetti.splice(i, 1);
          continue;
        }

        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, c.life);
        fxCtx.translate(c.x, c.y);
        fxCtx.rotate(c.rot);
        fxCtx.fillStyle = c.color;
        fxCtx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
        fxCtx.restore();
      }
    } else {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }

    requestAnimationFrame(animateLoop);
  }

  window.addEventListener("resize", () => {
    resizeCanvases();
    initParticles();
  });

  window.addEventListener("mousemove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });

  // Boot
  resizeCanvases();
  initParticles();
  animateLoop();
  updateHudStats();
  updateSoundIcons();
})();
