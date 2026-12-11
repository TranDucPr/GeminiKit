/**
 * Module 1: GeminiKit.vocab — Trả bài từ vựng (EN ↔ VI, gõ đáp án, phát âm, chấm thời gian)
 */
const runVocab = (() => {
  function normalizeItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (Array.isArray(item) && item.length >= 2) {
        out.push({
          word: String(item[0]).trim(),
          meaning: String(item[1]).trim(),
          ipa: item[2] ? String(item[2]).trim() : "",
          accept: null
        });
      } else if (item && typeof item === "object") {
        const word = String(item.word || item.en || item.front || "").trim();
        const meaning = String(item.meaning || item.vi || item.back || "").trim();
        if (word && meaning) {
          out.push({
            word,
            meaning,
            ipa: item.ipa || item.phonetic ? String(item.ipa || item.phonetic).trim() : "",
            accept: Array.isArray(item.accept) ? item.accept : null
          });
        }
      }
    });
    return out;
  }

  return function vocab(vocabList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validList = normalizeItems(vocabList);

      if (!validList.length) {
        GKCore.renderError(mount, "Danh sách từ vựng trống hoặc sai định dạng.");
        return;
      }

      const dirMode = opts.dir || "mix"; // "mix" | "en-vi" | "vi-en"
      const shouldShuffle = opts.shuffle !== false;
      const ttsLang = opts.lang || "en-US";
      const loose = opts.loose !== false;

      let activeItems = validList;
      let queue = [];
      let idx = 0;
      let results = [];
      let checked = null;
      let streak = 0;
      let qStart = 0;

      function buildQueue(items) {
        const mapped = items.map((item) => {
          const isEnToVi =
            dirMode === "en-vi" ? true : dirMode === "vi-en" ? false : Math.random() < 0.5;
          return isEnToVi
            ? {
                item,
                dir: "EN → VI",
                prompt: item.word,
                answer: item.meaning,
                accept: item.accept || item.meaning,
                ipa: item.ipa,
                speakText: item.word,
                speakOnPrompt: true
              }
            : {
                item,
                dir: "VI → EN",
                prompt: item.meaning,
                answer: item.word,
                accept: item.accept || item.word,
                ipa: item.ipa,
                speakText: item.word,
                speakOnPrompt: false
              };
        });
        return shouldShuffle ? GKCore.shuffle(mapped) : mapped;
      }

      function start(items) {
        activeItems = items;
        queue = buildQueue(items);
        idx = 0;
        results = [];
        checked = null;
        streak = 0;
        qStart = performance.now();
        renderQuestion();
      }

      function checkAnswer(rawVal) {
        if (checked) return;
        const q = queue[idx];
        const userAns = String(rawVal || "").trim();
        const timeSec = Math.max(0.1, Number(((performance.now() - qStart) / 1000).toFixed(1)));
        const ok = GKCore.matchAnswer(userAns, q.accept, { loose });

        streak = ok ? streak + 1 : 0;
        checked = { ok, userAns, timeSec };
        results.push({
          item: q.item,
          prompt: q.prompt,
          answer: q.answer,
          userAns,
          ok,
          timeSec
        });

        if (ok) GKCore.SFX.correct();
        else GKCore.SFX.wrong();

        renderQuestion();
      }

      function nextQuestion() {
        GKCore.SFX.tap();
        GKCore.TTS.stop();
        idx++;
        checked = null;
        if (idx >= queue.length) {
          GKCore.SFX.finish();
          showReport();
        } else {
          qStart = performance.now();
          renderQuestion();
        }
      }

      function renderQuestion() {
        const q = queue[idx];
        const total = queue.length;
        const doneCount = checked ? idx + 1 : idx;
        const pct = Math.round((doneCount / total) * 100);

        const inputCls = checked
          ? checked.ok
            ? "gk-input is-ok"
            : "gk-input is-err"
          : "gk-input";
        const btnCls = !checked
          ? "gk-btn gk-btn-green"
          : checked.ok
            ? "gk-btn gk-btn-green"
            : "gk-btn gk-btn-red";
        const btnText = !checked ? "Kiểm tra" : idx === total - 1 ? "Kết quả" : "Tiếp tục";
        const streakHtml = streak >= 2 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";

        const promptTts = q.speakOnPrompt ? GKCore.ttsButtonsHtml(q.speakText, ttsLang) : "";
        const fbTts =
          checked && !q.speakOnPrompt && GKCore.TTS.supported()
            ? `<button type="button" class="gk-icon-btn is-blue" data-gk-speak="${GKCore.esc(q.speakText)}" data-gk-lang="${GKCore.esc(ttsLang)}" aria-label="Nghe phát âm đáp án">${GKCore.ICONS.speak}</button>`
            : "";

        const fbHtml = checked
          ? `
            <div class="gk-fb ${checked.ok ? "is-ok" : "is-err"}" role="status">
              <div class="gk-fb-body">
                <div class="gk-fb-title">${checked.ok ? "Chính xác!" : "Chưa đúng"}</div>
                ${checked.ok ? "" : `<div class="gk-fb-ans">${GKCore.esc(q.answer)}</div>`}
              </div>
              <div class="gk-fb-right">
                ${fbTts}
                <span class="gk-time-pill">${GKCore.formatSec(checked.timeSec)}</span>
              </div>
            </div>
          `
          : "";

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${idx + 1}/${total}`, streakHtml)}

            <main class="gk-main">
              <div class="gk-prompt-wrap">
                <span class="gk-badge">${GKCore.esc(q.dir)}</span>
                <h1 class="gk-prompt"${q.speakOnPrompt ? ` lang="en"` : ""}>${GKCore.esc(q.prompt)}</h1>
                ${q.speakOnPrompt && q.ipa ? `<div class="gk-fc-ipa">${GKCore.esc(q.ipa)}</div>` : ""}
                ${promptTts}
              </div>

              <div class="gk-input-wrap">
                <label for="gk-vocab-input" class="gk-visually-hidden">Nhập đáp án của bạn</label>
                <input
                  id="gk-vocab-input"
                  class="${inputCls}"
                  type="text"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  placeholder="Gõ đáp án..."
                  value="${checked ? GKCore.esc(checked.userAns) : ""}"
                  ${checked ? "disabled" : ""}
                />
                <button id="gk-clear" class="gk-clear" type="button" aria-label="Xóa chữ đang gõ">×</button>
              </div>
            </main>

            <footer class="gk-footer">
              ${fbHtml}
              <div class="gk-actions">
                <button id="gk-primary" class="${btnCls}" type="button" ${!checked ? "disabled" : ""}>
                  ${btnText}
                </button>
              </div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        GKCore.bindTtsButtons(mount);

        const input = mount.querySelector("#gk-vocab-input");
        const clearBtn = mount.querySelector("#gk-clear");
        const primaryBtn = mount.querySelector("#gk-primary");

        if (!checked) {
          const syncInput = () => {
            const hasText = input.value.trim().length > 0;
            clearBtn.style.display = input.value.length > 0 ? "flex" : "none";
            primaryBtn.disabled = !hasText;
          };
          syncInput();
          input.focus();

          input.addEventListener("input", syncInput);
          clearBtn.addEventListener("click", () => {
            GKCore.SFX.tap();
            input.value = "";
            syncInput();
            input.focus();
          });
          primaryBtn.addEventListener("click", () => checkAnswer(input.value));
        } else {
          primaryBtn.addEventListener("click", nextQuestion);
          primaryBtn.focus();
        }
      }

      function showReport() {
        const total = results.length;
        const okCount = results.filter((r) => r.ok).length;
        const acc = Math.round((okCount / total) * 100);
        const totalSec = results.reduce((sum, r) => sum + r.timeSec, 0);
        const avgSec = totalSec / total;
        const wrongItems = results.filter((r) => !r.ok).map((r) => r.item);

        const reportText = [
          `[GeminiKit · Vocab] ${okCount}/${total} (${acc}%) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/câu`,
          ...results.map((r) =>
            r.ok
              ? `✓ ${r.prompt} → ${r.userAns} (${GKCore.formatSec(r.timeSec)})`
              : `✗ ${r.prompt} → ${r.userAns || "(trống)"} | Đáp án: ${r.answer} (${GKCore.formatSec(r.timeSec)})`
          )
        ].join("\n");

        GKCore.renderReport(mount, {
          title: `${total}/${total}`,
          stats: [
            { value: `${acc}%`, label: `${okCount}/${total} đúng`, cls: "is-green" },
            { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" },
            { value: GKCore.formatSec(avgSec), label: "TB / câu" }
          ],
          rows: results.map((r) => ({
            ok: r.ok,
            prompt: r.prompt,
            subHtml: `<strong>${GKCore.esc(r.userAns || "—")}</strong>${r.ok ? "" : ` · Đáp án: <strong>${GKCore.esc(r.answer)}</strong>`}`,
            pill: GKCore.formatSec(r.timeSec)
          })),
          reportText,
          onRetry: () => start(validList),
          onRetryWrong: wrongItems.length ? () => start(wrongItems) : null,
          retryWrongLabel: `Ôn ${wrongItems.length} từ sai`
        });
      }

      GKCore.onKeydown((e) => {
        if (e.key !== "Enter" || idx >= queue.length) return;
        if (GKCore.isImeEnter(e)) return;
        if (!checked) {
          const input = mount.querySelector("#gk-vocab-input");
          if (input && input.value.trim().length > 0) {
            e.preventDefault();
            checkAnswer(input.value);
          }
        } else {
          e.preventDefault();
          nextQuestion();
        }
      });

      start(activeItems);
    });
  };
})();
