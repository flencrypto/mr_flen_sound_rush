(function () {
  "use strict";

  const LOCAL_LEADERBOARD_KEY = "mr_flen_sound_rush_leaderboard_v1";
  const WAIT_FOR_SDK_MS = 1800;
  const INIT_TIMEOUT_MS = 3000;

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function safeJsonParse(value, fallback) {
    try { return JSON.parse(value); }
    catch (_) { return fallback; }
  }

  function getLocalScores() {
    return safeJsonParse(localStorage.getItem(LOCAL_LEADERBOARD_KEY), []);
  }

  function saveLocalScore(score, data) {
    const scores = getLocalScores();
    scores.push({ score, data, date: new Date().toISOString() });
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(scores.slice(0, 10)));
    return scores.slice(0, 10);
  }

  function makeFallbackFBInstant() {
    const playerId = localStorage.getItem("sound_rush_player_id") || `local_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("sound_rush_player_id", playerId);

    return {
      initializeAsync: () => Promise.resolve(),
      startGameAsync: () => Promise.resolve(),
      setLoadingProgress: progress => console.info(`[FBInstant local] loading ${Math.round(progress)}%`),
      getLocale: () => navigator.language || "en_US",
      getPlatform: () => "LOCAL",
      getSDKVersion: () => "local-fallback",
      getEntryPointData: () => safeJsonParse(sessionStorage.getItem("sound_rush_entry_data"), null),
      player: {
        getID: () => playerId,
        getName: () => "Local Runner",
        getPhoto: () => ""
      },
      context: {
        getID: () => "local_context",
        getType: () => "SOLO"
      },
      shareAsync: payload => {
        console.info("[FBInstant local] shareAsync", payload);
        if (navigator.share) {
          return navigator.share({ title: "Mr.FLEN: Sound Rush", text: payload.text }).catch(() => undefined);
        }
        if (navigator.clipboard && payload.text) {
          return navigator.clipboard.writeText(payload.text).catch(() => undefined);
        }
        return Promise.resolve();
      },
      updateAsync: payload => {
        console.info("[FBInstant local] updateAsync", payload);
        return Promise.resolve();
      },
      getLeaderboardAsync: name => Promise.resolve({
        name,
        setScoreAsync: (score, extraData) => {
          saveLocalScore(score, extraData);
          return Promise.resolve();
        },
        getEntriesAsync: () => Promise.resolve(getLocalScores().map((entry, index) => ({
          getRank: () => index + 1,
          getScore: () => entry.score,
          getExtraData: () => entry.data,
          getTimestamp: () => new Date(entry.date).getTime(),
          getPlayer: () => ({ getName: () => index === 0 ? "Local Runner" : "Ghost Runner" })
        })))
      }),
      canCreateShortcutAsync: () => Promise.resolve(false),
      createShortcutAsync: () => Promise.resolve(false)
    };
  }

  async function resolveSDK() {
    if (window.FBInstant && typeof window.FBInstant.initializeAsync === "function") {
      return { fb: window.FBInstant, mode: "facebook" };
    }

    await delay(WAIT_FOR_SDK_MS);

    if (window.FBInstant && typeof window.FBInstant.initializeAsync === "function") {
      return { fb: window.FBInstant, mode: "facebook" };
    }

    window.FBInstant = makeFallbackFBInstant();
    return { fb: window.FBInstant, mode: "local" };
  }

  const bridge = {
    fb: null,
    mode: "pending",
    initialized: false,
    started: false,

    async initialize(onProgress) {
      const sdk = await resolveSDK();
      this.fb = sdk.fb;
      this.mode = sdk.mode;

      // Race initializeAsync against a timeout. Outside a real Facebook iframe
      // the real SDK hangs indefinitely — fall back to local mode if it doesn't
      // settle within INIT_TIMEOUT_MS.
      try {
        await Promise.race([
          this.fb.initializeAsync(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("FBInstant.initializeAsync timed out")), INIT_TIMEOUT_MS)
          )
        ]);
      } catch (err) {
        console.warn("[SoundRushFB] initializeAsync failed or timed out; switching to local mode.", err);
        this.fb = makeFallbackFBInstant();
        this.mode = "local";
        window.FBInstant = this.fb;
        await this.fb.initializeAsync();
      }

      this.initialized = true;
      this.setLoadingProgress(18);
      if (onProgress) onProgress(18);
      return this;
    },

    setLoadingProgress(progress) {
      const value = Math.max(0, Math.min(100, Number(progress) || 0));
      if (this.fb && typeof this.fb.setLoadingProgress === "function") {
        try { this.fb.setLoadingProgress(value); }
        catch (err) { console.warn("FBInstant.setLoadingProgress failed", err); }
      }
    },

    async startGame() {
      if (!this.fb) await this.initialize();
      if (!this.started && typeof this.fb.startGameAsync === "function") {
        await this.fb.startGameAsync();
        this.started = true;
      }
    },

    getPlayer() {
      const player = this.fb && this.fb.player;
      return {
        id: player && typeof player.getID === "function" ? player.getID() : "local_player",
        name: player && typeof player.getName === "function" ? player.getName() : "Runner",
        photo: player && typeof player.getPhoto === "function" ? player.getPhoto() : ""
      };
    },

    getContext() {
      const context = this.fb && this.fb.context;
      return {
        id: context && typeof context.getID === "function" ? context.getID() : "local_context",
        type: context && typeof context.getType === "function" ? context.getType() : "SOLO"
      };
    },

    getEntryPointData() {
      if (!this.fb) return null;
      try {
        if (typeof this.fb.getEntryPointData === "function") return this.fb.getEntryPointData();
      } catch (err) {
        console.warn("FBInstant.getEntryPointData failed", err);
      }
      return null;
    },

    async shareChallenge(payload) {
      if (!this.fb || typeof this.fb.shareAsync !== "function") return false;
      await this.fb.shareAsync(payload);
      return true;
    },

    async update(payload) {
      if (!this.fb || typeof this.fb.updateAsync !== "function") return false;
      await this.fb.updateAsync(payload);
      return true;
    },

    async submitScore(score, extraData) {
      const safeScore = Math.max(0, Math.round(Number(score) || 0));
      if (!this.fb || typeof this.fb.getLeaderboardAsync !== "function") {
        saveLocalScore(safeScore, extraData);
        return getLocalScores();
      }
      try {
        const leaderboard = await this.fb.getLeaderboardAsync("mr_flen_sound_rush_global");
        await leaderboard.setScoreAsync(safeScore, JSON.stringify(extraData || {}));
        return this.getLeaderboardEntries();
      } catch (err) {
        console.warn("Leaderboard submit failed; using local storage", err);
        return saveLocalScore(safeScore, extraData);
      }
    },

    async getLeaderboardEntries() {
      if (!this.fb || typeof this.fb.getLeaderboardAsync !== "function") return getLocalScores();
      try {
        const leaderboard = await this.fb.getLeaderboardAsync("mr_flen_sound_rush_global");
        const entries = await leaderboard.getEntriesAsync(10, 0);
        return entries.map(entry => ({
          rank: typeof entry.getRank === "function" ? entry.getRank() : undefined,
          score: typeof entry.getScore === "function" ? entry.getScore() : 0,
          playerName: entry.getPlayer && entry.getPlayer() && entry.getPlayer().getName ? entry.getPlayer().getName() : "Runner",
          data: typeof entry.getExtraData === "function" ? entry.getExtraData() : ""
        }));
      } catch (err) {
        console.warn("Leaderboard fetch failed; using local storage", err);
        return getLocalScores();
      }
    },

    async tryShortcut() {
      if (!this.fb || typeof this.fb.canCreateShortcutAsync !== "function") return false;
      try {
        const canCreate = await this.fb.canCreateShortcutAsync();
        if (canCreate && typeof this.fb.createShortcutAsync === "function") {
          await this.fb.createShortcutAsync();
          return true;
        }
      } catch (err) {
        console.warn("Shortcut prompt failed", err);
      }
      return false;
    }
  };

  window.SoundRushFB = bridge;
}());
