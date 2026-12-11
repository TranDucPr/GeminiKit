/**
 * Module 7: GeminiKit.timer — Đồng hồ đếm ngược & bấm giờ tối giản
 * Cú pháp hỗ trợ:
 *   GeminiKit.timer(15)                              // Đếm ngược 15 phút
 *   GeminiKit.timer("15m", "IELTS Writing Task 1")   // Đếm ngược "15m", "90s", "05:00", "1h30m"
 *   GeminiKit.timer()                                // Bấm giờ đếm xuôi từ 00:00
 *   GeminiKit.timer("Luyện nói Part 2")              // Bấm giờ đếm xuôi kèm tiêu đề
 *   GeminiKit.timer({ duration: "10m", title: "...", task: "...", autoStart: false })
 */
const runTimer = (() => {
  function parseDurationSec(input, unit) {
    if (typeof input === "number" && Number.isFinite(input) && input > 0) {
      return unit === "s" ? Math.round(input) : Math.round(input * 60);
    }
    const raw = String(input || "").trim().toLowerCase();
    if (!raw) return 0;

    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(raw)) {
      const parts = raw.split(":").map(Number);
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    const matches = [...raw.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|g|giờ|m|min|mins|p|phút|s|sec|secs|giây)/g)];
    if (matches.length) {
      let total = 0;
      matches.forEach((m) => {
        const val = Number(m[1]);
        const u = m[2];
        if (u.startsWith("h") || u === "g" || u === "giờ") total += val * 3600;
        else if (u.startsWith("m") || u === "p" || u === "phút") total += val * 60;
        else total += val;
      });
      return Math.round(total);
    }

    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      return unit === "s" ? Math.round(num) : Math.round(num * 60);
    }
    return 0;
  }

  function formatClock(sec, isCountdown) {
    const s = Math.max(0, isCountdown ? Math.ceil(sec) : Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function normalizeInput(input, titleOrOpts, maybeOpts) {
    let cfg = {};
    if (input && typeof input === "object" && !Array.isArray(input)) {
      const extra = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : {};
      cfg = { ...extra, ...input, target: input.target || extra.target };
    } else if (input === undefined || input === null || input === "") {
      const extra = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : {};
      cfg = { ...extra, mode: "stopwatch" };
    } else {
      const opts = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : (maybeOpts || {});
      const parsed = parseDurationSec(input, opts.unit);
      if (parsed > 0) {
        cfg = {
          ...opts,
          duration: input,
          title: typeof titleOrOpts === "string" ? titleOrOpts : opts.title || ""
        };
      } else {
        // Nếu truyền chuỗi không phải thời gian -> hiểu là tiêu đề ở chế độ bấm giờ
        cfg = {
          ...opts,
          mode: "stopwatch",
          title: String(input).trim()
        };
      }
    }

    const totalSec =
      cfg.mode === "stopwatch"
        ? 0
        : cfg.seconds != null
          ? Math.round(Number(cfg.seconds))
          : cfg.minutes != null
            ? Math.round(Number(cfg.minutes) * 60)
            : parseDurationSec(cfg.duration != null ? cfg.duration : cfg.time, cfg.unit);

    const isCountdown = cfg.mode !== "stopwatch" && totalSec > 0;

    return {
      isCountdown,
      totalSec: isCountdown ? totalSec : 0,
      title: String(cfg.title || "").trim(),
      task: String(cfg.task || cfg.prompt || cfg.desc || "").trim(),
      autoStart: Boolean(cfg.autoStart),
      target: cfg.target,
      theme: cfg.theme
    };
  }

  return function timer(input, titleOrOpts, maybeOpts) {
    const cfg = normalizeInput(input, titleOrOpts, maybeOpts);

    GKCore.onReady(() => {
      const mount = GKCore.getMount(cfg);

      const isCountdown = cfg.isCountdown;
      const totalSec = cfg.totalSec;

      let valueSec = isCountdown ? totalSec : 0; // remaining (countdown) hoặc elapsed (stopwatch)
      let status = "idle"; // "idle" | "running" | "paused" | "done"
      let anchorTime = 0;
      let intervalId = null;
      let warnPlayed = false;

      function clearTick() {
        if (intervalId !== null) {
          clearInterval(intervalId);
          intervalId = null;
        }
      }

      GKCore.registerCleanup(clearTick);

      function getCurrentSec() {
        if (status !== "running") return valueSec;
        if (isCountdown) {
          return Math.max(0, (anchorTime - performance.now()) / 1000);
        }
        return Math.max(0, (performance.now() - anchorTime) / 1000);
      }

      function startTick() {
        clearTick();
        if (status === "done") {
          valueSec = isCountdown ? totalSec : 0;
          warnPlayed = false;
        }
        status = "running";
        anchorTime = isCountdown
          ? performance.now() + valueSec * 1000
          : performance.now() - valueSec * 1000;
        render();

        intervalId = setInterval(() => {
          const cur = getCurrentSec();
          valueSec = cur;
          updateClockDom();

          if (isCountdown) {
            if (!warnPlayed && cur > 0 && cur <= Math.min(10, totalSec * 0.2)) {
              warnPlayed = true;
              GKCore.SFX.tap();
            }
            if (cur <= 0) {
              clearTick();
              valueSec = 0;
              status = "done";
              GKCore.SFX.finish();
              render();
            }
          }
        }, 200);
      }

      function pauseTick() {
        if (status !== "running") return;
        valueSec = getCurrentSec();
        clearTick();
        status = "paused";
        GKCore.SFX.tap();
        render();
      }

      function resetTimer() {
        clearTick();
        valueSec = isCountdown ? totalSec : 0;
        status = "idle";
        warnPlayed = false;
        GKCore.SFX.tap();
        render();
      }

      function getProgressPct(cur) {
        if (!isCountdown) return status === "running" ? 100 : cur > 0 ? 100 : 0;
        const elapsed = Math.max(0, totalSec - cur);
        return Math.min(100, Math.round((elapsed / totalSec) * 100));
      }

      function updateClockDom() {
        const cur = getCurrentSec();
        const pct = getProgressPct(cur);
        const isWarn = isCountdown && cur > 0 && cur <= Math.min(30, totalSec * 0.2);
        const isDone = isCountdown && cur <= 0;

        const clockEl = mount.querySelector("#gk-timer-clock");
        if (clockEl) {
          clockEl.textContent = formatClock(cur, isCountdown);
          clockEl.classList.toggle("is-warn", isWarn);
          clockEl.classList.toggle("is-done", isDone);
        }

        const fillEl = mount.querySelector(".gk-fill");
        if (fillEl) fillEl.style.width = `${pct}%`;

        const barEl = mount.querySelector(".gk-bar");
        if (barEl) barEl.setAttribute("aria-valuenow", String(pct));

        const countEl = mount.querySelector(".gk-count");
        if (countEl && isCountdown) countEl.textContent = `${pct}%`;
      }

      function render() {
        const cur = getCurrentSec();
        const pct = getProgressPct(cur);
        const isWarn = isCountdown && cur > 0 && cur <= Math.min(30, totalSec * 0.2);
        const isDone = status === "done" || (isCountdown && cur <= 0);
        const countLabel = isCountdown ? `${pct}%` : "";

        let actionsHtml = "";
        if (status === "idle") {
          actionsHtml = `<button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Bắt đầu</button>`;
        } else if (status === "running") {
          actionsHtml = `
            <button id="gk-t-reset" class="gk-btn gk-btn-neutral" type="button">Đặt lại</button>
            <button id="gk-t-pause" class="gk-btn gk-btn-blue" type="button">Tạm dừng</button>
          `;
        } else if (status === "paused") {
          actionsHtml = `
            <button id="gk-t-reset" class="gk-btn gk-btn-neutral" type="button">Đặt lại</button>
            <button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Tiếp tục</button>
          `;
        } else if (status === "done") {
          actionsHtml = `<button id="gk-t-reset" class="gk-btn gk-btn-green" type="button">Đặt lại</button>`;
        }

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, countLabel)}

            <main class="gk-main">
              <div class="gk-prompt-wrap">
                ${cfg.title ? `<h1 class="gk-timer-title">${GKCore.esc(cfg.title)}</h1>` : ""}
                <div id="gk-timer-clock" class="gk-timer-clock ${isWarn ? "is-warn" : ""} ${isDone ? "is-done" : ""}" aria-live="off">${formatClock(cur, isCountdown)}</div>
                ${cfg.task ? `<p class="gk-timer-task">${GKCore.esc(cfg.task)}</p>` : ""}
              </div>
            </main>

            <footer class="gk-footer">
              <div class="gk-actions">${actionsHtml}</div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);

        const startBtn = mount.querySelector("#gk-t-start");
        const pauseBtn = mount.querySelector("#gk-t-pause");
        const resetBtn = mount.querySelector("#gk-t-reset");

        if (startBtn) startBtn.addEventListener("click", () => { GKCore.SFX.tap(); startTick(); });
        if (pauseBtn) pauseBtn.addEventListener("click", pauseTick);
        if (resetBtn) resetBtn.addEventListener("click", resetTimer);
      }

      GKCore.onKeydown((e) => {
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;

        if (e.code === "Space") {
          e.preventDefault();
          if (status === "running") pauseTick();
          else if (status === "done") resetTimer();
          else {
            GKCore.SFX.tap();
            startTick();
          }
        } else if (e.key === "r" || e.key === "R") {
          e.preventDefault();
          resetTimer();
        }
      });

      if (cfg.autoStart) startTick();
      else render();
    });
  };
})();
