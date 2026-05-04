(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const TRACKS = Array.isArray(window.SOUND_RUSH_TRACKS) ? window.SOUND_RUSH_TRACKS : [];

  const ui = {
    loadingPanel: $("loadingPanel"),
    loadingFill: $("loadingFill"),
    loadingText: $("loadingText"),
    menuPanel: $("menuPanel"),
    trackList: $("trackList"),
    startButton: $("startButton"),
    dailyButton: $("dailyButton"),
    howButton: $("howButton"),
    howPanel: $("howPanel"),
    gamePanel: $("gamePanel"),
    resultPanel: $("resultPanel"),
    scoreText: $("scoreText"),
    comboText: $("comboText"),
    healthText: $("healthText"),
    finalScore: $("finalScore"),
    finalCombo: $("finalCombo"),
    finalTrack: $("finalTrack"),
    resultTitle: $("resultTitle"),
    resultMode: $("resultMode"),
    resultCopy: $("resultCopy"),
    retryButton: $("retryButton"),
    shareButton: $("shareButton"),
    menuButton: $("menuButton"),
    pauseButton: $("pauseButton"),
    leftButton: $("leftButton"),
    rightButton: $("rightButton"),
    localScores: $("localScores"),
    toast: $("toast"),
    canvas: $("gameCanvas"),
    errorPanel: $("errorPanel"),
    errorMessage: $("errorMessage")
  };

  const ctx = ui.canvas.getContext("2d");
  const W = ui.canvas.width;
  const H = ui.canvas.height;
  const LANES = [W * 0.25, W * 0.5, W * 0.75];
  const PLAYER_Y = H * 0.78;
  const SPAWN_Y = -80;
  const OBJECT_SPEED = 760;
  const SPAWN_LEAD = (PLAYER_Y - SPAWN_Y) / OBJECT_SPEED;

  const app = {
    state: "boot",
    selectedTrack: TRACKS[0] || null,
    pendingChallenge: null,
    lastRun: null,
    trackSeed: "free_run",
    beatmap: [],
    spawnIndex: 0,
    objects: [],
    particles: [],
    lane: 1,
    playerX: LANES[1],
    targetX: LANES[1],
    score: 0,
    combo: 0,
    maxCombo: 0,
    health: 3,
    startAt: 0,
    pauseAt: 0,
    pauseMs: 0,
    elapsed: 0,
    shake: 0,
    lastNow: 0,
    player: { name: "Runner" },
    audio: null,
    mode: "track_run"
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.audioElement = null;
      this.interval = null;
      this.nextPulseTime = 0;
      this.beatLength = 0.5;
      this.beatCount = 0;
      this.track = null;
      this.mode = "silent";
    }

    async play(track) {
      this.stop();
      this.track = track;
      this.beatLength = 60 / Math.max(60, track.bpm || 124);

      if (track.audioFile) {
        try {
          await this.playAudioFile(track);
          this.mode = "file";
          return;
        } catch (err) {
          console.warn("Audio file could not play; falling back to synth pulse", err);
        }
      }

      await this.playSynth(track);
    }

    async playAudioFile(track) {
      return new Promise((resolve, reject) => {
        const audio = new Audio(track.audioFile);
        audio.preload = "auto";
        audio.volume = 0.86;
        audio.loop = false;
        audio.onerror = () => reject(new Error(`Could not load ${track.audioFile}`));
        this.audioElement = audio;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise.then(resolve).catch(reject);
        } else {
          resolve();
        }
      });
    }

    async playSynth(track) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        this.mode = "silent";
        return;
      }

      this.ctx = this.ctx || new AudioContext();
      await this.ctx.resume();
      this.beatLength = 60 / Math.max(60, track.bpm || 124);
      this.beatCount = 0;
      this.nextPulseTime = this.ctx.currentTime + 0.04;
      this.mode = "synth";
      this.interval = window.setInterval(() => this.schedulePulse(), 24);
      this.schedulePulse();
    }

    schedulePulse() {
      if (!this.ctx) return;
      const lookAhead = 0.16;
      while (this.nextPulseTime < this.ctx.currentTime + lookAhead) {
        const beat = this.beatCount;
        this.kick(this.nextPulseTime);
        if (beat % 2 === 1) this.hat(this.nextPulseTime + this.beatLength * 0.5);
        if (beat % 4 === 0) this.bass(this.nextPulseTime + this.beatLength * 0.02, 46 + ((beat / 4) % 4) * 7);
        if (beat % 16 === 15) this.riser(this.nextPulseTime);
        this.nextPulseTime += this.beatLength;
        this.beatCount += 1;
      }
    }

    tone(time, frequency, duration, type, volume, destination) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, time);
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain);
      gain.connect(destination || this.ctx.destination);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    }

    kick(time) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(118, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(0.34, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.18);
    }

    bass(time, root) {
      this.tone(time, root, 0.22, "sawtooth", 0.13);
      this.tone(time + 0.03, root * 0.5, 0.18, "triangle", 0.11);
    }

    hat(time) {
      this.tone(time, 8800, 0.035, "square", 0.025);
    }

    riser(time) {
      this.tone(time, 330, 0.18, "triangle", 0.08);
      this.tone(time + 0.06, 495, 0.18, "triangle", 0.065);
    }

    pause() {
      if (this.audioElement) this.audioElement.pause();
      if (this.interval) window.clearInterval(this.interval);
      this.interval = null;
      if (this.ctx && this.ctx.state === "running") this.ctx.suspend().catch(() => undefined);
    }

    resume() {
      if (this.audioElement) this.audioElement.play().catch(() => undefined);
      if (this.ctx) this.ctx.resume().catch(() => undefined);
      if (this.mode === "synth" && !this.interval) {
        this.nextPulseTime = this.ctx.currentTime + 0.04;
        this.interval = window.setInterval(() => this.schedulePulse(), 24);
      }
    }

    stop() {
      if (this.audioElement) {
        this.audioElement.pause();
        this.audioElement.currentTime = 0;
      }
      this.audioElement = null;
      if (this.interval) window.clearInterval(this.interval);
      this.interval = null;
    }
  }

  // ── Track unlock helpers ─────────────────────────────────────────────────
  const UNLOCK_KEY = "mr_flen_sound_rush_unlocks_v1";

  function getUnlockState() {
    try { return JSON.parse(localStorage.getItem(UNLOCK_KEY)) || {}; }
    catch (_) { return {}; }
  }

  function saveUnlockState(state) {
    localStorage.setItem(UNLOCK_KEY, JSON.stringify(state));
  }

  function isTrackUnlocked(track) {
    if (!track.unlockRule || track.unlockRule === "default") return true;
    const state = getUnlockState();
    if (state[track.id]) return true;
    if (track.unlockRule.startsWith("score_")) {
      const threshold = parseInt(track.unlockRule.slice(6), 10);
      return (state.__bestScore || 0) >= threshold;
    }
    return false;
  }

  function checkAndGrantUnlocks(score) {
    const state = getUnlockState();
    const prev = state.__bestScore || 0;
    if (score > prev) state.__bestScore = score;
    TRACKS.forEach(track => {
      if (state[track.id]) return;
      if (track.unlockRule && track.unlockRule.startsWith("score_")) {
        const threshold = parseInt(track.unlockRule.slice(6), 10);
        if ((state.__bestScore || 0) >= threshold) {
          state[track.id] = true;
          showToast(`🎵 ${track.title} unlocked!`);
        }
      }
    });
    saveUnlockState(state);
  }

  function unlockFriendChallengeTrack(trackId) {
    const state = getUnlockState();
    if (!state[trackId]) {
      state[trackId] = true;
      saveUnlockState(state);
    }
  }
  // ─────────────────────────────────────────────────────────────────────────

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hashString(value) {
    let h = 2166136261;
    const input = String(value);
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    return function rng() {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function formatNumber(value) {
    return Math.round(value).toLocaleString("en-GB");
  }

  function updateLoading(progress) {
    const p = clamp(progress, 0, 100);
    ui.loadingFill.style.width = `${p}%`;
    ui.loadingText.textContent = `${Math.round(p)}%`;
    if (window.SoundRushFB) window.SoundRushFB.setLoadingProgress(p);
  }

  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("show");
    window.clearTimeout(showToast.timeout);
    showToast.timeout = window.setTimeout(() => ui.toast.classList.remove("show"), 2600);
  }

  function showPanel(panelName) {
    ui.loadingPanel.classList.toggle("hidden", panelName !== "loading");
    ui.menuPanel.classList.toggle("hidden", panelName !== "menu");
    ui.gamePanel.classList.toggle("hidden", panelName !== "game");
    ui.resultPanel.classList.toggle("hidden", panelName !== "result");
    ui.errorPanel.classList.toggle("hidden", panelName !== "error");
  }

  function showError(message) {
    console.error("[SoundRush]" , message);
    ui.errorMessage.textContent = message || "The game failed to start. Please close and reopen.";
    app.state = "error";
    showPanel("error");
  }

  function difficultyStars(track) {
    const level = clamp(track.difficulty || 1, 1, 5);
    return "●".repeat(level) + "○".repeat(5 - level);
  }

  function unlockHint(track) {
    if (track.unlockRule === "friend_challenge") return "Accept a friend challenge to unlock";
    if (track.unlockRule && track.unlockRule.startsWith("score_")) {
      return `Score ${Number(track.unlockRule.slice(6)).toLocaleString("en-GB")} to unlock`;
    }
    return "";
  }

  function renderTracks() {
    ui.trackList.innerHTML = "";
    TRACKS.forEach(track => {
      const unlocked = isTrackUnlocked(track);
      const isSelected = app.selectedTrack && app.selectedTrack.id === track.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "track-card" + (unlocked ? "" : " track-card--locked");
      card.setAttribute("aria-selected", isSelected && unlocked ? "true" : "false");
      card.disabled = !unlocked;
      const hint = unlocked ? "" : `<span class="track-lock-hint">${escapeHtml(unlockHint(track))}</span>`;
      card.innerHTML = `
        <span class="track-orb" aria-hidden="true"></span>
        <span>
          <span class="track-title">${escapeHtml(track.title)}</span><br>
          <span class="track-meta">${track.bpm} BPM · ${track.duration}s · ${track.mood.map(escapeHtml).join(" / ")}</span>
          ${hint}
        </span>
        <span class="difficulty" aria-label="Difficulty ${track.difficulty} of 5">${unlocked ? difficultyStars(track) : "🔒"}</span>
      `;
      if (unlocked) card.addEventListener("click", () => selectTrack(track.id));
      ui.trackList.appendChild(card);
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function selectTrack(trackId) {
    const track = TRACKS.find(item => item.id === trackId) || TRACKS[0];
    app.selectedTrack = track;
    renderTracks();
  }

  function todaySeed() {
    return new Date().toISOString().slice(0, 10);
  }

  function chooseDailyTrack() {
    const seed = todaySeed();
    const index = hashString(seed) % TRACKS.length;
    return TRACKS[index];
  }

  function makeBeatmap(track, seedValue) {
    const rng = mulberry32(hashString(`${track.id}:${seedValue}`));
    const beat = 60 / Math.max(60, track.bpm || 124);
    const difficulty = clamp(track.difficulty || 2, 1, 5);
    const events = [];
    let beatIndex = 0;

    for (let t = 1.15; t < track.duration - 0.35; t += beat) {
      beatIndex += 1;
      const roll = rng();
      const lane = Math.floor(rng() * 3);

      if (beatIndex % 16 === 0) {
        const openLane = Math.floor(rng() * 3);
        for (let l = 0; l < 3; l += 1) {
          if (l !== openLane) events.push({ t, lane: l, type: "wall", size: "drop" });
        }
        events.push({ t: t + beat * 0.5, lane: openLane, type: "shard", size: "bonus" });
      } else if (beatIndex % 8 === 0) {
        events.push({ t, lane, type: "wall", size: "strong" });
        const shardLane = (lane + 1 + Math.floor(rng() * 2)) % 3;
        events.push({ t: t + beat * 0.5, lane: shardLane, type: "shard", size: "normal" });
      } else {
        if (roll < 0.23 + difficulty * 0.055) {
          events.push({ t, lane, type: "wall", size: roll < 0.11 ? "strong" : "normal" });
        }
        if (roll > 0.54 - difficulty * 0.025) {
          events.push({ t: t + beat * 0.5, lane: Math.floor(rng() * 3), type: "shard", size: "normal" });
        }
        if (difficulty >= 4 && roll > 0.93) {
          const lane2 = (lane + 1 + Math.floor(rng() * 2)) % 3;
          events.push({ t: t + beat * 0.25, lane: lane2, type: "wall", size: "normal" });
        }
      }
    }

    return events.sort((a, b) => a.t - b.t);
  }

  async function startRun(track, seedValue, mode) {
    if (!track) return;
    await window.SoundRushFB.startGame();

    app.pendingChallenge = null;
    app.state = "running";
    app.selectedTrack = track;
    app.trackSeed = seedValue || `run_${Date.now()}`;
    app.mode = mode || "track_run";
    app.beatmap = makeBeatmap(track, app.trackSeed);
    app.spawnIndex = 0;
    app.objects = [];
    app.particles = [];
    app.lane = 1;
    app.playerX = LANES[1];
    app.targetX = LANES[1];
    app.score = 0;
    app.combo = 0;
    app.maxCombo = 0;
    app.health = 3;
    app.elapsed = 0;
    app.pauseMs = 0;
    app.pauseAt = 0;
    app.shake = 0;
    app.startAt = performance.now();
    app.lastNow = app.startAt;
    ui.pauseButton.textContent = "Pause";
    ui.howPanel.classList.add("hidden");
    updateHud();
    showPanel("game");

    app.audio = app.audio || new SoundEngine();
    app.audio.play(track).catch(err => console.warn("Audio start failed", err));
    requestAnimationFrame(gameLoop);
  }

  function updateHud() {
    ui.scoreText.textContent = formatNumber(app.score);
    ui.comboText.textContent = String(app.combo);
    ui.healthText.textContent = "♥".repeat(app.health) + "♡".repeat(Math.max(0, 3 - app.health));
  }

  function gameLoop(now) {
    if (app.state !== "running" && app.state !== "paused") return;
    const dt = Math.min(0.045, (now - app.lastNow) / 1000 || 0.016);
    app.lastNow = now;

    if (app.state === "running") {
      app.elapsed = (now - app.startAt - app.pauseMs) / 1000;
      update(dt);
    }
    draw();
    requestAnimationFrame(gameLoop);
  }

  function update(dt) {
    const track = app.selectedTrack;
    const elapsed = app.elapsed;
    const spawnTime = elapsed + SPAWN_LEAD;

    while (app.spawnIndex < app.beatmap.length && app.beatmap[app.spawnIndex].t <= spawnTime) {
      const event = app.beatmap[app.spawnIndex];
      app.objects.push({
        id: `${app.spawnIndex}_${event.type}_${event.lane}`,
        type: event.type,
        lane: event.lane,
        size: event.size,
        hitTime: event.t,
        spawnAt: event.t - SPAWN_LEAD,
        y: SPAWN_Y,
        scored: false,
        handled: false,
        pulse: 0
      });
      app.spawnIndex += 1;
    }

    app.playerX = lerp(app.playerX, app.targetX, 1 - Math.pow(0.0001, dt));

    for (const obj of app.objects) {
      obj.y = SPAWN_Y + OBJECT_SPEED * (elapsed - obj.spawnAt);
      obj.pulse += dt;

      const closeToPlayer = Math.abs(obj.y - PLAYER_Y) < 54;
      if (!obj.handled && closeToPlayer && obj.lane === app.lane) {
        if (obj.type === "wall") hitWall(obj);
        if (obj.type === "shard") collectShard(obj);
      }

      if (!obj.handled && obj.type === "wall" && obj.y > PLAYER_Y + 58) {
        obj.scored = true;
        obj.handled = true;
        app.score += 5 + Math.floor(app.combo * 0.3);
      }

      if (!obj.handled && obj.type === "shard" && obj.y > PLAYER_Y + 80) {
        obj.handled = true;
        app.combo = Math.max(0, app.combo - 1);
      }
    }

    if (app.state !== "running") return;

    app.objects = app.objects.filter(obj => obj.y < H + 150 && !(obj.handled && obj.y > PLAYER_Y + 90));

    for (const particle of app.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
      particle.spin += particle.spinSpeed * dt;
    }
    app.particles = app.particles.filter(p => p.life > 0);
    app.shake = Math.max(0, app.shake - dt * 38);

    app.score += dt * (2 + app.combo * 0.12);
    updateHud();

    if (elapsed >= track.duration) finishRun("complete");
  }

  function hitWall(obj) {
    obj.handled = true;
    app.health -= 1;
    app.combo = 0;
    app.score = Math.max(0, app.score - 80);
    app.shake = 16;
    burst(LANES[obj.lane], PLAYER_Y, "danger", 18);
    if (navigator.vibrate) navigator.vibrate(60);
    if (app.health <= 0) finishRun("crash");
  }

  function collectShard(obj) {
    obj.handled = true;
    app.combo += 1;
    app.maxCombo = Math.max(app.maxCombo, app.combo);
    const bonus = obj.size === "bonus" ? 75 : 25;
    app.score += bonus + app.combo * 4;
    burst(LANES[obj.lane], PLAYER_Y, "shard", obj.size === "bonus" ? 18 : 10);
  }

  function burst(x, y, kind, count) {
    const baseColor = kind === "danger" ? "#ff4d63" : "#39f5ff";
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 320;
      app.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3 + Math.random() * 8,
        color: baseColor,
        life: 0.35 + Math.random() * 0.45,
        spin: 0,
        spinSpeed: -8 + Math.random() * 16
      });
    }
  }

  async function finishRun(reason) {
    if (app.state !== "running") return;
    app.state = "result";
    if (app.audio) app.audio.stop();

    const finalScore = Math.max(0, Math.round(app.score));
    app.lastRun = {
      score: finalScore,
      maxCombo: app.maxCombo,
      trackId: app.selectedTrack.id,
      trackTitle: app.selectedTrack.title,
      seed: app.trackSeed,
      mode: app.mode,
      reason,
      duration: Math.round(app.elapsed)
    };

    ui.finalScore.textContent = formatNumber(finalScore);
    ui.finalCombo.textContent = String(app.maxCombo);
    ui.finalTrack.textContent = app.selectedTrack.title;
    ui.resultMode.textContent = reason === "complete" ? "Run complete" : "Bass tunnel collapse";
    ui.resultTitle.textContent = reason === "complete" ? "The drop survived you." : "The bass got you.";
    ui.resultCopy.textContent = `Challenge a friend to beat ${formatNumber(finalScore)} on ${app.selectedTrack.title}.`;
    showPanel("result");

    const scores = await window.SoundRushFB.submitScore(finalScore, app.lastRun);
    renderScores(scores);
    checkAndGrantUnlocks(finalScore);

    if (finalScore > 900 && reason === "complete") {
      window.SoundRushFB.tryShortcut().then(created => {
        if (created) showToast("Pinned to shortcuts. Sound Rush is now one tap away.");
      });
    }
  }

  function renderScores(scores) {
    const rows = Array.isArray(scores) ? scores.slice(0, 5) : [];
    if (!rows.length) {
      ui.localScores.innerHTML = "";
      return;
    }
    const items = rows.map((entry, index) => {
      const score = typeof entry.score === "number" ? entry.score : Number(entry.getScore ? entry.getScore() : 0);
      const label = entry.playerName || `Run ${index + 1}`;
      return `<li><strong>${escapeHtml(label)}</strong> — ${formatNumber(score)}</li>`;
    }).join("");
    ui.localScores.innerHTML = `<strong>Top runs</strong><ol>${items}</ol>`;
  }

  function moveLane(delta) {
    if (app.state !== "running") return;
    app.lane = clamp(app.lane + delta, 0, 2);
    app.targetX = LANES[app.lane];
  }

  function togglePause() {
    if (app.state === "running") {
      app.state = "paused";
      app.pauseAt = performance.now();
      if (app.audio) app.audio.pause();
      ui.pauseButton.textContent = "Resume";
      draw();
      return;
    }
    if (app.state === "paused") {
      const now = performance.now();
      app.pauseMs += now - app.pauseAt;
      app.lastNow = now;
      app.state = "running";
      if (app.audio) app.audio.resume();
      ui.pauseButton.textContent = "Pause";
      requestAnimationFrame(gameLoop);
    }
  }

  function draw() {
    ctx.save();
    if (app.shake > 0) {
      ctx.translate((Math.random() - 0.5) * app.shake, (Math.random() - 0.5) * app.shake);
    }
    drawBackground();
    drawObjects();
    drawParticles();
    drawPlayer();
    drawProgress();
    if (app.state === "paused") drawPaused();
    ctx.restore();
  }

  function drawBackground() {
    const elapsed = app.elapsed || 0;
    const beat = 60 / Math.max(60, app.selectedTrack.bpm || 124);
    const beatPhase = (elapsed % beat) / beat;
    const pulse = 0.5 + Math.sin(beatPhase * Math.PI * 2) * 0.5;

    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, "#090716");
    gradient.addColorStop(0.52, "#110926");
    gradient.addColorStop(1, "#03020a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.16 + pulse * 0.06;
    ctx.strokeStyle = "#39f5ff";
    ctx.lineWidth = 3;
    const vanishingX = W / 2;
    const vanishingY = H * 0.11;
    for (const x of [W * 0.08, W * 0.25, W * 0.5, W * 0.75, W * 0.92]) {
      ctx.beginPath();
      ctx.moveTo(vanishingX, vanishingY);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    const scroll = (elapsed * OBJECT_SPEED * 0.35) % 95;
    for (let y = vanishingY + scroll; y < H; y += 95) {
      const width = (y - vanishingY) / (H - vanishingY) * W;
      ctx.beginPath();
      ctx.moveTo(W / 2 - width / 2, y);
      ctx.lineTo(W / 2 + width / 2, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.07 + pulse * 0.08;
    ctx.strokeStyle = "#ff3dbf";
    ctx.lineWidth = 8;
    for (let i = 0; i < 4; i += 1) {
      const r = 150 + i * 120 + pulse * 22;
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.24, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.font = "800 28px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillText(app.selectedTrack.title, 34, 150);
    ctx.font = "700 18px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillText(`${app.selectedTrack.bpm} BPM · ${app.selectedTrack.artist}`, 34, 180);
    ctx.restore();
  }

  function drawObjects() {
    for (const obj of app.objects) {
      if (obj.handled && obj.type !== "wall") continue;
      const x = LANES[obj.lane];
      if (obj.type === "wall") drawWall(x, obj.y, obj.size);
      if (obj.type === "shard" && !obj.handled) drawShard(x, obj.y, obj.size);
    }
  }

  function drawWall(x, y, size) {
    const width = size === "drop" ? 132 : size === "strong" ? 116 : 96;
    const height = size === "drop" ? 48 : 38;
    roundedRect(x - width / 2, y - height / 2, width, height, 16, "#ff4d63", "rgba(255,77,99,0.4)");
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - width * 0.28, y);
    ctx.lineTo(x - width * 0.08, y - height * 0.2);
    ctx.lineTo(x + width * 0.1, y + height * 0.18);
    ctx.lineTo(x + width * 0.32, y - height * 0.12);
    ctx.stroke();
    ctx.restore();
  }

  function drawShard(x, y, size) {
    const radius = size === "bonus" ? 28 : 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((app.elapsed * 3) % (Math.PI * 2));
    ctx.shadowColor = "#39f5ff";
    ctx.shadowBlur = 20;
    ctx.fillStyle = size === "bonus" ? "#ffe469" : "#39f5ff";
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.85, 0);
    ctx.lineTo(0, radius);
    ctx.lineTo(-radius * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer() {
    const x = app.playerX;
    const y = PLAYER_Y;
    ctx.save();
    ctx.shadowColor = "#39f5ff";
    ctx.shadowBlur = 28;
    const gradient = ctx.createRadialGradient(x - 12, y - 14, 4, x, y, 54);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.2, "#39f5ff");
    gradient.addColorStop(1, "#ff3dbf");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x, y - 48);
    ctx.lineTo(x + 38, y + 34);
    ctx.lineTo(x, y + 18);
    ctx.lineTo(x - 38, y + 34);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#080713";
    ctx.font = "900 24px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("MF", x, y + 4);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of app.particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.globalAlpha = clamp(p.life / 0.7, 0, 1);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.fillRect(-p.radius / 2, -p.radius / 2, p.radius, p.radius);
      ctx.restore();
    }
  }

  function drawProgress() {
    const track = app.selectedTrack;
    const progress = clamp(app.elapsed / Math.max(1, track.duration), 0, 1);
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    ctx.fillRect(34, 104, W - 68, 8);
    const grad = ctx.createLinearGradient(34, 0, W - 34, 0);
    grad.addColorStop(0, "#39f5ff");
    grad.addColorStop(0.55, "#ff3dbf");
    grad.addColorStop(1, "#ffe469");
    ctx.fillStyle = grad;
    ctx.fillRect(34, 104, (W - 68) * progress, 8);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f9f5ff";
    ctx.font = "900 70px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Paused", W / 2, H / 2);
    ctx.font = "600 24px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText("Tap Resume to jump back into the drop", W / 2, H / 2 + 48);
    ctx.restore();
  }

  function roundedRect(x, y, w, h, r, fill, stroke) {
    ctx.save();
    ctx.shadowColor = stroke || fill;
    ctx.shadowBlur = 20;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    if (stroke) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  function makeShareImage() {
    const offscreen = document.createElement("canvas");
    offscreen.width = 1200;
    offscreen.height = 630;
    const c = offscreen.getContext("2d");
    const grad = c.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, "#080713");
    grad.addColorStop(0.45, "#17103b");
    grad.addColorStop(1, "#24051f");
    c.fillStyle = grad;
    c.fillRect(0, 0, 1200, 630);

    c.strokeStyle = "rgba(57,245,255,0.2)";
    c.lineWidth = 5;
    for (let i = 0; i < 12; i += 1) {
      c.beginPath();
      c.arc(600, 315, 70 + i * 54, 0, Math.PI * 2);
      c.stroke();
    }

    c.fillStyle = "#39f5ff";
    c.font = "900 56px Inter, system-ui, sans-serif";
    c.fillText("Mr.FLEN: Sound Rush", 78, 105);
    c.fillStyle = "#f9f5ff";
    c.font = "900 96px Inter, system-ui, sans-serif";
    c.fillText(formatNumber(app.lastRun.score), 78, 270);
    c.fillStyle = "#ffe469";
    c.font = "800 42px Inter, system-ui, sans-serif";
    c.fillText(`${app.lastRun.trackTitle} · ${app.lastRun.maxCombo} combo`, 78, 340);
    c.fillStyle = "rgba(255,255,255,0.72)";
    c.font = "700 36px Inter, system-ui, sans-serif";
    c.fillText("Beat my drop.", 78, 440);

    c.save();
    c.translate(985, 315);
    c.shadowColor = "#ff3dbf";
    c.shadowBlur = 35;
    c.fillStyle = "#39f5ff";
    c.beginPath();
    c.moveTo(0, -115);
    c.lineTo(92, 76);
    c.lineTo(0, 34);
    c.lineTo(-92, 76);
    c.closePath();
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "#080713";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 62px Inter, system-ui, sans-serif";
    c.fillText("MF", 0, 8);
    c.restore();

    return offscreen.toDataURL("image/png");
  }

  async function shareLastRun() {
    if (!app.lastRun) return;
    const image = makeShareImage();
    const data = {
      game: "mr_flen_sound_rush",
      trackId: app.lastRun.trackId,
      seed: app.lastRun.seed,
      scoreToBeat: app.lastRun.score,
      comboToBeat: app.lastRun.maxCombo,
      mode: "drop_duel"
    };
    const text = `I hit ${formatNumber(app.lastRun.score)} on Mr.FLEN: ${app.lastRun.trackTitle}. Beat my drop.`;

    await window.SoundRushFB.shareChallenge({
      intent: "CHALLENGE",
      image,
      text,
      data
    });
    showToast("Challenge created. In Facebook, this opens the native share flow.");
  }

  function bindControls() {
    window.addEventListener("keydown", event => {
      if (["ArrowLeft", "a", "A"].includes(event.key)) moveLane(-1);
      if (["ArrowRight", "d", "D"].includes(event.key)) moveLane(1);
      if (event.key === " " || event.key === "Escape") togglePause();
    });

    let touchStartX = null;
    ui.canvas.addEventListener("pointerdown", event => {
      touchStartX = event.clientX;
    });
    ui.canvas.addEventListener("pointerup", event => {
      if (touchStartX === null) return;
      const delta = event.clientX - touchStartX;
      if (Math.abs(delta) > 24) moveLane(delta > 0 ? 1 : -1);
      else moveLane(event.clientX > window.innerWidth / 2 ? 1 : -1);
      touchStartX = null;
    });

    ui.leftButton.addEventListener("click", () => moveLane(-1));
    ui.rightButton.addEventListener("click", () => moveLane(1));
    ui.pauseButton.addEventListener("click", togglePause);
    ui.howButton.addEventListener("click", () => ui.howPanel.classList.toggle("hidden"));
    ui.startButton.addEventListener("click", () => {
      if (!app.selectedTrack || !isTrackUnlocked(app.selectedTrack)) return;
      const hasPending = app.pendingChallenge && app.pendingChallenge.trackId === app.selectedTrack.id;
      const seed = hasPending ? app.pendingChallenge.seed : `free_${Date.now()}`;
      startRun(app.selectedTrack, seed, hasPending ? "friend_challenge" : "track_run");
    });
    ui.dailyButton.addEventListener("click", () => {
      const track = chooseDailyTrack();
      selectTrack(track.id);
      startRun(track, `daily_${todaySeed()}`, "daily_sound");
    });
    ui.retryButton.addEventListener("click", () => {
      if (!app.lastRun) return;
      const track = TRACKS.find(item => item.id === app.lastRun.trackId) || app.selectedTrack;
      startRun(track, app.lastRun.seed, app.lastRun.mode);
    });
    ui.shareButton.addEventListener("click", shareLastRun);
    ui.menuButton.addEventListener("click", () => {
      app.state = "menu";
      showPanel("menu");
      renderTracks();
    });
  }

  async function bootstrap() {
    updateLoading(4);
    bindControls();
    renderTracks();
    updateLoading(12);

    try {
      await window.SoundRushFB.initialize(updateLoading);
      app.player = window.SoundRushFB.getPlayer();
      updateLoading(38);
      await preloadTinyAssets();
      updateLoading(82);
      await window.SoundRushFB.startGame();
      updateLoading(100);
    } catch (err) {
      console.warn("Instant Games init failed; continuing in local mode", err);
      updateLoading(100);
    }

    const entry = window.SoundRushFB.getEntryPointData();
    if (entry && entry.trackId) {
      const track = TRACKS.find(item => item.id === entry.trackId);
      if (track) {
        // Accepting a friend challenge unlocks the track for the recipient.
        if (track.unlockRule === "friend_challenge") unlockFriendChallengeTrack(track.id);
        app.pendingChallenge = entry;
        selectTrack(track.id);
        showToast(`Friend challenge loaded: beat ${formatNumber(entry.scoreToBeat || 0)} on ${track.title}.`);
      }
    }

    window.setTimeout(() => {
      app.state = "menu";
      showPanel("menu");
      renderTracks();
    }, 220);
  }

  function preloadTinyAssets() {
    // Await font loading so canvas text renders with Inter, not a fallback font.
    // Also provides a minimum visible loading delay.
    const fontReady = document.fonts && document.fonts.ready
      ? document.fonts.ready
      : Promise.resolve();
    const minDelay = new Promise(resolve => window.setTimeout(resolve, 260));
    return Promise.all([fontReady, minDelay]);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && app.state === "running") togglePause();
  });

  if (!TRACKS.length) {
    ui.loadingText.textContent = "No tracks configured.";
    console.error("No SOUND_RUSH_TRACKS found.");
    return;
  }

  bootstrap().catch(err => showError("Game failed to start. Please reload."));
}());
