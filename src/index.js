/**
 * GeminiKit Entrypoint — Xuất API công khai + Pack đa mini-app + Alias EngKit
 */
const MODULES = {
  vocab: runVocab,
  flashcard: runFlashcard,
  scramble: runScramble,
  match: runMatch,
  quiz: runQuiz,
  fill: runFill,
  timer: runTimer,
  checklist: runChecklist,
  shortAnswer: runShortAnswer,
  "short-answer": runShortAnswer
};

function runPack(steps, opts = {}) {
  GKCore.onReady(() => {
    const outer = GKCore.getMount(opts);

    if (!Array.isArray(steps) || !steps.length) {
      GKCore.renderError(outer, "Danh sách bài học trong pack trống.");
      return;
    }

    const validSteps = steps.filter((s) => s && typeof MODULES[s.type] === "function");
    if (!validSteps.length) {
      GKCore.renderError(outer, "Không tìm thấy mini-app hợp lệ trong pack.");
      return;
    }

    let current = 0;

    outer.innerHTML = `
      <div class="gk-pack-shell">
        <nav class="gk-pack-nav" aria-label="Chuyển đổi bài tập">
          ${validSteps
            .map(
              (s, i) => `
                <button
                  type="button"
                  class="gk-pack-tab ${i === 0 ? "is-active" : ""}"
                  data-pack-idx="${i}"
                  aria-current="${i === 0 ? "page" : "false"}"
                >${GKCore.esc(s.label || `${i + 1}. ${s.type}`)}</button>
              `
            )
            .join("")}
        </nav>
        <div class="gk-pack-stage">
          <div id="gk-pack-mount" style="width:100%;"></div>
        </div>
      </div>
    `;

    const stageMount = outer.querySelector("#gk-pack-mount");
    const tabBtns = outer.querySelectorAll("[data-pack-idx]");

    function openTab(i) {
      current = i;
      tabBtns.forEach((btn, idx) => {
        const active = idx === current;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-current", active ? "page" : "false");
      });
      const step = validSteps[current];
      MODULES[step.type](step.data, { ...(step.opts || {}), target: stageMount });
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        GKCore.SFX.tap();
        openTab(Number(btn.getAttribute("data-pack-idx")));
      });
    });

    openTab(0);
  });
}

const GeminiKit = {
  version: "1.0.0",
  vocab: runVocab,
  flashcard: runFlashcard,
  scramble: runScramble,
  match: runMatch,
  quiz: runQuiz,
  fill: runFill,
  timer: runTimer,
  checklist: runChecklist,
  shortAnswer: runShortAnswer,
  "short-answer": runShortAnswer,
  pack: runPack,
  config: GKCore.setConfig,
  setTheme: (mode) => GKCore.Theme.set(mode),
  setMuted: (muted) => GKCore.SFX.setMuted(muted),
  speak: (text, opts) => GKCore.TTS.speak(text, opts)
};

global.GeminiKit = GeminiKit;
global.EngKit = GeminiKit;
