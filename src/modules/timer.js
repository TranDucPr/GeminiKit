/**
 * Module 7: GeminiKit.timer — Đồng hồ đếm ngược cho bài tập & luyện đề
 * Cú pháp hỗ trợ:
 *   GeminiKit.timer(15)                                  // 15 phút
 *   GeminiKit.timer("15m", "IELTS Writing Task 1")       // chuỗi "15m", "90s", "05:00", "1h30m"
 *   GeminiKit.timer({ duration: "10m", title: "...", task: "...", autoStart: false })
 */
const runTimer = (() => {
  function parseDurationSec(input, unit) {
    if (typeof input === "number" && Number.isFinite(input) && input > 0) {
      return unit === "s" ? Math.round(input) : Math.round(input * 60);
    }
    const raw = String(input || "").trim().toLowerCase();
    if (!raw) return 0;

    // Dạng HH:MM:SS hoặc MM:SS
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(raw)) {
      const parts = raw.split(":").map(Number);
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }

    // Dạng 1h30m20s / 15m / 90s / 15p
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

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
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
    } else {
      const opts = typeof titleOrOpts === "object" && titleOrOpts !== null ? titleOrOpts : (maybeOpts || {});
      cfg = {
        ...opts,
        duration: input,
        title: typeof titleOrOpts === "string" ? titleOrOpts : opts.title || ""
      };
    }

    const totalSec =
      cfg.seconds != null
        ? Math.round(Number(cfg.seconds))
        : cfg.minutes != null
          ? Math.round(Number(cfg.minutes) * 60)
          : parseDurationSec(cfg.duration != null ? cfg.duration : cfg.time, cfg.unit);

    return {
      totalSec: totalSec > 0 ? totalSec : 0,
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

      if (!cfg.totalSec) {
        GKCore.renderError(mount, "Thời gian đếm ngược không hợp lệ.");
        return;
      }

      const totalSec = cfg.totalSec;
      let remainingSec = totalSec;
      let status = "idle"; // "idle" | "running" | "paused" | "done"
      let endAt = 0;
      let intervalId = null;
      let warnPlayed = false;

      function clearTick() {
        if (intervalId !== null) {
          clearInterval(intervalId);
          intervalId = null;
        }
      }

      GKCore.registerCleanup(clearTick);

      function getRemaining() {
        if (status !== "running") return remainingSec;
        return Math.max(0, (endAt - performance.now()) / 1000);
      }

      function startTick() {
        clearTick();
        status = "running";
        endAt = performance.now() + remainingSec * 1000;
        render();
        intervalId = setInterval(() => {
          const left = getRemaining();
          remainingSec = left;
          updateClockDom();

          if (!warnPlayed && left > 0 && left <= Math.min(10, totalSec * 0.2)) {
            warnPlayed = true;
            GKCore.SFX.tap();
          }

          if (left <= 0) {
            clearTick();
            remainingSec = 0;
            status = "done";
            GKCore.SFX.finish();
            showReport(true);
          }
        }, 200);
      }

      function pauseTick() {
        if (status !== "running") return;
        remainingSec = getRemaining();
        clearTick();
        status = "paused";
        GKCore.SFX.tap();
        render();
      }

      function resetTimer() {
        clearTick();
        remainingSec = totalSec;
        status = "idle";
        warnPlayed = false;
        GKCore.SFX.tap();
        render();
      }

      function finishEarly() {
        remainingSec = getRemaining();
        clearTick();
        status = "done";
        GKCore.SFX.finish();
        showReport(false);
      }

      function updateClockDom() {
        const left = getRemaining();
        const elapsed = Math.max(0, totalSec - left);
        const pct = Math.min(100, Math.round((elapsed / totalSec) * 100));
        const isWarn = left > 0 && left <= Math.min(30, totalSec * 0.2);

        const clockEl = mount.querySelector("#gk-timer-clock");
        if (clockEl) {
          clockEl.textContent = formatClock(left);
          clockEl.classList.toggle("is-warn", isWarn);
          clockEl.classList.toggle("is-done", left <= 0);
        }

        const fillEl = mount.querySelector(".gk-fill");
        if (fillEl) fillEl.style.width = `${pct}%`;

        const barEl = mount.querySelector(".gk-bar");
        if (barEl) barEl.setAttribute("aria-valuenow", String(pct));

        const countEl = mount.querySelector(".gk-count");
        if (countEl) countEl.textContent = `${pct}%`;
      }

      function render() {
        const left = getRemaining();
        const elapsed = Math.max(0, totalSec - left);
        const pct = Math.min(100, Math.round((elapsed / totalSec) * 100));
        const isWarn = left > 0 && left <= Math.min(30, totalSec * 0.2);

        let actionsHtml = "";
        if (status === "idle") {
          actionsHtml = `<button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Bắt đầu</button>`;
        } else if (status === "running") {
          actionsHtml = `
            <button id="gk-t-pause" class="gk-btn gk-btn-blue" type="button">Tạm dừng</button>
            <button id="gk-t-done" class="gk-btn gk-btn-green" type="button">Xong bài</button>
          `;
        } else if (status === "paused") {
          actionsHtml = `
            <button id="gk-t-reset" class="gk-btn gk-btn-neutral" type="button">Đặt lại</button>
            <button id="gk-t-start" class="gk-btn gk-btn-green" type="button">Tiếp tục</button>
            <button id="gk-t-done" class="gk-btn gk-btn-blue" type="button">Xong bài</button>
          `;
        }

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${pct}%`)}

            <main class="gk-main">
              <div class="gk-prompt-wrap">
                ${cfg.title ? `<h1 class="gk-timer-title">${GKCore.esc(cfg.title)}</h1>` : ""}
                <div id="gk-timer-clock" class="gk-timer-clock ${isWarn ? "is-warn" : ""} ${left <= 0 ? "is-done" : ""}" aria-live="off">${formatClock(left)}</div>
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
        const doneBtn = mount.querySelector("#gk-t-done");

        if (startBtn) startBtn.addEventListener("click", () => { GKCore.SFX.tap(); startTick(); });
        if (pauseBtn) pauseBtn.addEventListener("click", pauseTick);
        if (resetBtn) resetBtn.addEventListener("click", resetTimer);
        if (doneBtn) doneBtn.addEventListener("click", finishEarly);
      }

      function showReport(timedOut) {
        const elapsedSec = Math.max(0.1, Number((totalSec - remainingSec).toFixed(1)));
        const savedSec = Math.max(0, Number(remainingSec.toFixed(1)));
        const statusLabel = timedOut ? "Hết giờ" : savedSec > 0 ? `Sớm ${GKCore.formatSec(savedSec)}` : "Đúng giờ";

        const reportText = [
          `[GeminiKit · Timer]${cfg.title ? ` ${cfg.title} |` : ""} Thực tế: ${GKCore.formatSec(elapsedSec)} / Mục tiêu: ${GKCore.formatSec(totalSec)} (${statusLabel})`,
          cfg.task ? `Đề bài: ${cfg.task}` : ""
        ]
          .filter(Boolean)
          .join("\n");

        GKCore.renderReport(mount, {
          title: timedOut ? "Hết giờ" : "Hoàn thành",
          stats: [
            { value: GKCore.formatSec(elapsedSec), label: "Thời gian làm", cls: "is-green" },
            { value: GKCore.formatSec(totalSec), label: "Mục tiêu", cls: "is-blue" },
            { value: statusLabel, label: "Trạng thái", cls: timedOut ? "is-amber" : "is-green" }
          ],
          rows: [
            {
              ok: !timedOut,
              prompt: cfg.title || "Bài tập bấm giờ",
              subHtml: cfg.task ? GKCore.esc(cfg.task) : `Hoàn thành trong <strong>${GKCore.formatSec(elapsedSec)}</strong>`,
              pill: GKCore.formatSec(elapsedSec)
            }
          ],
          reportText,
          onRetry: () => {
            remainingSec = totalSec;
            status = "idle";
            warnPlayed = false;
            render();
          }
        });
      }

      GKCore.onKeydown((e) => {
        if (status === "done") return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;

        if (e.code === "Space") {
          e.preventDefault();
          if (status === "running") pauseTick();
          else {
            GKCore.SFX.tap();
            startTick();
          }
        } else if ((e.key === "r" || e.key === "R") && status === "paused") {
          e.preventDefault();
          resetTimer();
        }
      });

      if (cfg.autoStart) startTick();
      else render();
    });
  };
})();
