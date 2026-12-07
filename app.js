(() => {
  "use strict";

  // =========================================================================
  // 1. Core Game Logic (Faithful to CodeHunter.py)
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
      if (secret.includes(guess[i])) correctDigits++;
      if (guess[i] === secret[i]) correctPositions++;
    }
    return { correctDigits, correctPositions };
  }

  function getAgentRank(attempts) {
    if (attempts <= 2) return "Psychic";
    if (attempts <= 4) return "Mastermind";
    if (attempts <= 6) return "Sharp Sleuth";
    if (attempts <= 9) return "Code Breaker";
    return "Persistent";
  }

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  // =========================================================================
  // 2. State, Theme & Persistence
  // =========================================================================

  const STATS_KEY = "codehunter_stats_v1";

  const MODE_META = {
    classic: {
      index: 0,
      label: "Classic",
      desc: "The faithful <code>CodeHunter.py</code> experience — take your time and deduce at your own pace.",
    },
    blitz: {
      index: 1,
      label: "90s Sprint",
      desc: "Race a 90-second countdown! Quick instincts and sharp elimination win the round.",
    },
    master: {
      index: 2,
      label: "7-Shot Heist",
      desc: "You only get 7 attempts to crack the combination — make every clue count.",
    },
  };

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
    view: "lobby",
    transitioning: false,
    mode: "classic",
    secret: "",
    slots: ["", "", "", ""],
    activeSlot: 0,
    attempts: [],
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
    modeSlider: $("#mode-slider"),
    modeButtons: $$("#mode-segmented .seg-btn"),
    modeDescription: $("#mode-description"),
    activeModePill: $("#active-mode-pill"),
    attemptCount: $("#game-attempt-count"),
    attemptCap: $("#game-attempt-cap"),
    gameTimer: $("#game-timer"),
    mobAttemptCount: $("#mob-attempt-count"),
    mobAttemptCap: $("#mob-attempt-cap"),
    mobTimer: $("#mob-timer"),
    mobNewCode: $("#mob-new-code"),
    mobRules: $("#mob-rules"),
    mobGiveUp: $("#mob-give-up"),
    companionBar: $("#companion-bar"),
    bannerText: $("#banner-text"),
    cipherSlots: $("#cipher-slots"),
    slotButtons: $$("#cipher-slots .slot"),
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
  // 4. Companion & Rendering Helpers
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

  function setCompanion(text, mood = "curious") {
    els.companionBar.dataset.mood = mood;
    els.bannerText.textContent = text;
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

  function selectMode(mode) {
    state.mode = mode;
    const meta = MODE_META[mode];
    els.modeButtons.forEach((btn) => {
      const isSelected = btn.dataset.mode === mode;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-checked", String(isSelected));
    });
    els.modeSlider.style.transform = `translateX(${meta.index * 100}%)`;
    els.modeDescription.innerHTML = meta.desc;
  }

  function isGuessComplete() {
    return state.slots.every((d) => d !== "");
  }

  function findNextOpenSlot(startFrom) {
    for (let i = startFrom + 1; i < 4; i++) {
      if (state.slots[i] === "") return i;
    }
    for (let i = 0; i < 4; i++) {
      if (state.slots[i] === "") return i;
    }
    return Math.min(3, startFrom + 1);
  }

  function renderSlots(popIndex = -1) {
    els.slotButtons.forEach((slotEl, idx) => {
      const val = state.slots[idx];
      const charEl = slotEl.querySelector(".slot-char");
      charEl.textContent = val;

      slotEl.classList.toggle("filled", Boolean(val));
      slotEl.classList.toggle("active", idx === state.activeSlot && !state.locked);

      slotEl.classList.remove("pop");
      if (idx === popIndex) {
        void slotEl.offsetWidth;
        slotEl.classList.add("pop");
      }
    });

    // Disable digits already placed in another slot (unless active slot already holds it)
    els.keypadButtons.forEach((btn) => {
      const d = btn.dataset.digit;
      const usedElsewhere = state.slots.some((val, i) => val === d && i !== state.activeSlot);
      btn.disabled = state.locked || usedElsewhere;
    });

    els.btnSubmit.disabled = state.locked || !isGuessComplete();
  }

  function renderTimer() {
    if (state.mode === "blitz") {
      const formatted = formatTime(state.blitzRemaining);
      const isUrgent = state.blitzRemaining <= 15;
      els.gameTimer.textContent = formatted;
      els.gameTimer.classList.toggle("urgent", isUrgent);
      els.mobTimer.textContent = formatted;
      els.mobTimer.classList.toggle("urgent", isUrgent);
    } else {
      const formatted = formatTime(state.elapsedSeconds);
      els.gameTimer.textContent = formatted;
      els.gameTimer.classList.remove("urgent");
      els.mobTimer.textContent = formatted;
      els.mobTimer.classList.remove("urgent");
    }
  }

  function renderAttemptHeader() {
    const nextNum = state.attempts.length + 1;
    const countText = String(state.locked ? state.attempts.length : nextNum);
    const isMaster = state.mode === "master";
    els.attemptCount.textContent = countText;
    els.attemptCap.classList.toggle("hidden", !isMaster);
    els.mobAttemptCount.textContent = countText;
    els.mobAttemptCap.classList.toggle("hidden", !isMaster);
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

    const row = document.createElement("button");
    row.type = "button";
    row.className = `attempt-row${isWin ? " is-win" : ""}`;
    row.title = "Click to copy these digits into your slots";

    const digitsHtml = entry.guess
      .split("")
      .map((d) => `<span class="digit-chip">${d}</span>`)
      .join("");

    row.innerHTML = `
      <span class="attempt-num">#${String(index).padStart(2, "0")}</span>
      <div class="attempt-digits">${digitsHtml}</div>
      <div class="attempt-signals">
        <div class="signal-box digits" title="Digits that appear anywhere in the secret">
          <span class="signal-lbl">Digits</span>
          <span class="signal-val">${entry.correctDigits}</span>
          ${makePips(entry.correctDigits, "on-cyan")}
        </div>
        <div class="signal-box positions" title="Digits in the exact right position">
          <span class="signal-lbl">Exact</span>
          <span class="signal-val">${entry.correctPositions}</span>
          ${makePips(entry.correctPositions, "on-emerald")}
        </div>
      </div>
    `;

    row.addEventListener("click", () => {
      if (state.locked) return;
      state.slots = entry.guess.split("");
      state.activeSlot = 3;
      window.soundFX.keyTap(2);
      renderSlots(0);
      showToast(`Copied ${entry.guess} into your slots`, "info");
    });

    els.attemptLog.prepend(row);
  }

  function resetScratchpad() {
    els.noteChips.forEach((chip) => {
      chip.dataset.state = "neutral";
    });
  }

  // =========================================================================
  // 5. Smooth View Transitions & Lifecycle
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
          finishGame(false, "Time's up! The vault locked down.");
        }
      } else {
        renderTimer();
      }
    }, 1000);
  }

  function switchView(target) {
    if (state.view === target || state.transitioning) return;
    state.transitioning = true;

    document.body.classList.toggle("in-game", target === "game");
    els.modalRules.classList.add("hidden");
    els.modalStats.classList.add("hidden");
    if (target === "lobby") {
      stopTimer();
      els.modalEndgame.classList.add("hidden");
    }

    const outgoing = target === "lobby" ? els.viewGame : els.viewLobby;
    const incoming = target === "lobby" ? els.viewLobby : els.viewGame;

    outgoing.classList.remove("is-visible");
    outgoing.classList.add("is-leaving");

    setTimeout(() => {
      outgoing.classList.add("hidden");
      outgoing.classList.remove("is-leaving");

      incoming.classList.remove("hidden");
      incoming.classList.add("is-entering");
      void incoming.offsetWidth;

      incoming.classList.remove("is-entering");
      incoming.classList.add("is-visible");

      state.view = target;
      state.transitioning = false;
    }, 240);
  }

  function startNewMission() {
    state.secret = generateSecret();
    state.slots = ["", "", "", ""];
    state.activeSlot = 0;
    state.attempts = [];
    state.locked = false;
    state.elapsedSeconds = 0;
    state.blitzRemaining = 90;

    els.activeModePill.textContent = MODE_META[state.mode].label;
    setCompanion("Pick 4 unique digits between 1 and 9 — let's see what we find!", "curious");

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
      setCompanion("Heads up — the secret code only uses digits 1 through 9!", "oops");
      showToast("Only digits 1–9 are used (no zero).");
      return;
    }

    const dupIndex = state.slots.findIndex((val, i) => val === digit && i !== state.activeSlot);
    if (dupIndex !== -1) {
      window.soundFX.error();
      shakeSlots();
      setCompanion(`You already used ${digit} in slot ${dupIndex + 1} — every digit must be unique!`, "oops");
      showToast("All 4 digits must be different!");
      return;
    }

    const placedAt = state.activeSlot;
    state.slots[placedAt] = digit;
    window.soundFX.keyTap(placedAt);

    if (!isGuessComplete()) {
      state.activeSlot = findNextOpenSlot(placedAt);
    }
    renderSlots(placedAt);
  }

  function handleBackspace() {
    if (state.locked || state.view !== "game") return;
    if (state.slots[state.activeSlot] !== "") {
      state.slots[state.activeSlot] = "";
    } else if (state.activeSlot > 0) {
      state.activeSlot -= 1;
      state.slots[state.activeSlot] = "";
    } else {
      return;
    }
    window.soundFX.backspace();
    renderSlots();
  }

  function clearDigits() {
    if (state.locked || state.view !== "game") return;
    if (state.slots.every((d) => d === "")) return;
    state.slots = ["", "", "", ""];
    state.activeSlot = 0;
    window.soundFX.backspace();
    renderSlots();
  }

  function submitGuess() {
    if (state.locked || state.view !== "game") return;
    if (!isGuessComplete()) {
      window.soundFX.error();
      shakeSlots();
      setCompanion("Fill in all 4 slots first before checking!", "oops");
      showToast("Enter exactly 4 digits!");
      return;
    }

    const guess = state.slots.join("");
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
        setCompanion("BOOM! Every digit locked in! Great deduction!", "happy");
        finishGame(true);
        return;
      }

      if (state.mode === "master" && state.attempts.length >= 7) {
        finishGame(false, "Out of tries! That 7th attempt just missed.");
        return;
      }

      // Warm, human companion reactions
      if (correctPositions === 3) {
        setCompanion("Whoa, 3 exact spots! You're basically knocking on the door!", "close");
      } else if (correctDigits === 4) {
        setCompanion("You've got ALL 4 digits! Now just rearrange their order!", "close");
      } else if (correctDigits === 0) {
        setCompanion("Zero hits! Actually super helpful — cross those 4 digits out below.", "curious");
      } else if (correctPositions >= 2) {
        setCompanion(`Nice! ${correctDigits} right digit(s) and ${correctPositions} locked in place.`, "happy");
      } else {
        setCompanion(`Clue logged: ${correctDigits} right digit(s), ${correctPositions} exact spot(s). Keep going!`, "curious");
      }

      state.locked = false;
      state.slots = ["", "", "", ""];
      state.activeSlot = 0;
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

    els.endgameBadge.textContent = won ? "HURRAY!" : "SO CLOSE";
    els.endgameBadge.classList.toggle("loss", !won);
    els.endgameTitle.textContent = won ? "You cracked the code!" : "Better luck next round";
    els.endgameSub.textContent = won
      ? `The number is correct — total attempts took: ${totalAttempts}`
      : (customReason || `The secret code was ${state.secret}. Fancy another shot?`);

    els.revealedCode.innerHTML = state.secret
      .split("")
      .map((d) => `<span>${d}</span>`)
      .join("");

    els.endAttempts.textContent = String(totalAttempts);
    els.endTime.textContent = formatTime(state.elapsedSeconds);
    els.endRank.textContent = won ? getAgentRank(totalAttempts) : "Unlucky";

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

    const text = `Code Hunter (${MODE_META[state.mode].label}) — ${state.attempts.length} tries (${formatTime(state.elapsedSeconds)})\n${rows}`;

    const markCopied = () => {
      els.btnShare.textContent = "Copied to Clipboard!";
      setTimeout(() => {
        els.btnShare.textContent = "Copy Shareable Card";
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
  // 6. Event Listeners
  // =========================================================================

  els.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectMode(btn.dataset.mode);
      window.soundFX.keyTap(1);
    });
  });

  els.slotButtons.forEach((slotEl) => {
    slotEl.addEventListener("click", () => {
      if (state.locked) return;
      state.activeSlot = Number(slotEl.dataset.index);
      window.soundFX.keyTap(0);
      renderSlots();
    });
  });

  els.btnStartGame.addEventListener("click", startNewMission);
  els.btnPlayAgain.addEventListener("click", startNewMission);
  els.btnNewCode.addEventListener("click", startNewMission);
  els.mobNewCode.addEventListener("click", startNewMission);
  els.btnBackLobby.addEventListener("click", () => switchView("lobby"));
  els.brandHome.addEventListener("click", () => switchView("lobby"));

  const handleGiveUp = () => {
    if (!state.locked && state.attempts.length > 0) {
      finishGame(false, `Revealed! The secret code was ${state.secret}.`);
    } else {
      switchView("lobby");
    }
  };
  els.btnGiveUp.addEventListener("click", handleGiveUp);
  els.mobGiveUp.addEventListener("click", handleGiveUp);

  els.keypadButtons.forEach((btn) => {
    btn.addEventListener("click", () => inputDigit(btn.dataset.digit));
  });

  els.btnBackspace.addEventListener("click", handleBackspace);
  els.btnClear.addEventListener("click", clearDigits);
  els.btnSubmit.addEventListener("click", submitGuess);
  els.btnShare.addEventListener("click", copySignalCard);

  const noteCycle = ["neutral", "out", "maybe", "locked"];
  els.noteChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const current = chip.dataset.state || "neutral";
      chip.dataset.state = noteCycle[(noteCycle.indexOf(current) + 1) % noteCycle.length];
      window.soundFX.keyTap(0);
    });
  });

  const openModal = (m) => m.classList.remove("hidden");
  const closeModal = (m) => m.classList.add("hidden");

  els.btnRules.addEventListener("click", () => openModal(els.modalRules));
  els.btnLobbyRules.addEventListener("click", () => openModal(els.modalRules));
  els.mobRules.addEventListener("click", () => openModal(els.modalRules));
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

  // Keyboard Navigation & Shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (!els.modalRules.classList.contains("hidden")) {
      if (e.key === "Escape") closeModal(els.modalRules);
      return;
    }
    if (!els.modalStats.classList.contains("hidden")) {
      if (e.key === "Escape") closeModal(els.modalStats);
      return;
    }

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

    if (e.key >= "0" && e.key <= "9") {
      e.preventDefault();
      const btn = els.keypadButtons.find((b) => b.dataset.digit === e.key);
      if (btn) {
        btn.classList.add("pressed");
        setTimeout(() => btn.classList.remove("pressed"), 110);
      }
      inputDigit(e.key);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      state.activeSlot = (state.activeSlot + 3) % 4;
      renderSlots();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      state.activeSlot = (state.activeSlot + 1) % 4;
      renderSlots();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      handleBackspace();
    } else if (e.key === "Escape") {
      e.preventDefault();
      clearDigits();
    } else if (e.key === "Enter") {
      e.preventDefault();
      submitGuess();
    }
  });

  // =========================================================================
  // 7. Gentle Ambient Canvas & Confetti Celebration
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
    const count = Math.min(28, Math.floor(window.innerWidth / 44));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: (Math.random() - 0.5) * 0.24,
      char: String(Math.floor(Math.random() * 9) + 1),
      alpha: 0.05 + Math.random() * 0.09,
      size: 12 + Math.random() * 5,
    }));
  }

  function launchConfetti() {
    const colors = ["#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#ffffff"];
    const cx = fxCanvas.width / 2;
    const cy = fxCanvas.height / 2;
    for (let i = 0; i < 110; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 9.5;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.2,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.24,
        life: 1,
      });
    }
  }

  function animateLoop() {
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    const inkColor = "56, 189, 248";

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -20) p.x = bgCanvas.width + 20;
      if (p.x > bgCanvas.width + 20) p.x = -20;
      if (p.y < -20) p.y = bgCanvas.height + 20;
      if (p.y > bgCanvas.height + 20) p.y = -20;

      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 110 && dist > 1) {
        p.x += (dx / dist) * 0.45;
        p.y += (dy / dist) * 0.45;
      }

      bgCtx.font = `700 ${p.size}px "JetBrains Mono", monospace`;
      bgCtx.fillStyle = `rgba(${inkColor}, ${p.alpha})`;
      bgCtx.fillText(p.char, p.x, p.y);
    }

    if (confetti.length > 0) {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.22;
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
  selectMode(state.mode);
  resizeCanvases();
  initParticles();
  animateLoop();
  updateHudStats();
  updateSoundIcons();
})();
