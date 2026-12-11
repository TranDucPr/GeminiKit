/**
 * Module 4: GeminiKit.match — Nối cặp từ – nghĩa kiểu Duolingo Match
 */
const runMatch = (() => {
  function normalizePairs(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item, idx) => {
      if (Array.isArray(item) && item.length >= 2) {
        out.push({
          id: idx,
          left: String(item[0]).trim(),
          right: String(item[1]).trim()
        });
      } else if (item && typeof item === "object") {
        const left = String(item.left || item.word || item.front || item.en || "").trim();
        const right = String(item.right || item.meaning || item.back || item.vi || "").trim();
        if (left && right) out.push({ id: idx, left, right });
      }
    });
    return out;
  }

  function splitBatches(items, batchSize) {
    const size = Math.max(2, Number(batchSize) || 5);
    const batches = [];
    for (let i = 0; i < items.length; i += size) {
      batches.push(items.slice(i, i + size));
    }
    // Tránh đợt cuối chỉ còn đúng 1 cặp lẻ nếu đợt trước đủ lớn
    if (batches.length >= 2 && batches[batches.length - 1].length === 1 && batches[batches.length - 2].length >= 3) {
      const moved = batches[batches.length - 2].pop();
      batches[batches.length - 1].unshift(moved);
    }
    return batches;
  }

  return function match(pairList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const validPairs = normalizePairs(pairList);

      if (validPairs.length < 2) {
        GKCore.renderError(mount, "Cần ít nhất 2 cặp từ để chơi nối cặp.");
        return;
      }

      const batchSize = Math.max(2, Number(opts.batchSize) || 5);
      const speakOnTap = Boolean(opts.speak);
      const ttsLang = opts.lang || "en-US";

      let activePairs = [];
      let batches = [];
      let batchIdx = 0;
      let leftCols = [];
      let rightCols = [];
      let matchedIds = new Set();
      let selected = { left: null, right: null };
      let wrongPair = null;
      let wrongTimer = null;
      let nextRoundTimer = null;
      let totalMatched = 0;
      let mistakes = 0;
      let pairMistakes = new Map();
      let streak = 0;
      let gameStart = 0;

      GKCore.registerCleanup(() => {
        clearTimeout(wrongTimer);
        clearTimeout(nextRoundTimer);
      });

      function setupBatch() {
        const current = batches[batchIdx];
        leftCols = GKCore.shuffle(current);
        rightCols = GKCore.shuffle(current);
        matchedIds = new Set();
        selected = { left: null, right: null };
        wrongPair = null;
        renderBoard();
      }

      function start(pairs) {
        clearTimeout(wrongTimer);
        clearTimeout(nextRoundTimer);
        activePairs = GKCore.shuffle(pairs);
        batches = splitBatches(activePairs, batchSize);
        batchIdx = 0;
        totalMatched = 0;
        mistakes = 0;
        streak = 0;
        pairMistakes = new Map(activePairs.map((p) => [p.id, 0]));
        gameStart = performance.now();
        setupBatch();
      }

      function selectTile(side, id) {
        if (matchedIds.has(id)) return;
        if (wrongPair) {
          clearTimeout(wrongTimer);
          wrongPair = null;
        }

        if (selected[side] === id) {
          GKCore.SFX.tap();
          selected[side] = null;
          renderBoard();
          return;
        }

        selected[side] = id;

        if (speakOnTap && side === "left") {
          const item = leftCols.find((p) => p.id === id);
          if (item && GKCore.looksEnglish(item.left)) {
            GKCore.TTS.speak(item.left, { lang: ttsLang });
          }
        }

        if (selected.left === null || selected.right === null) {
          GKCore.SFX.tap();
          renderBoard();
          return;
        }

        const lId = selected.left;
        const rId = selected.right;

        if (lId === rId) {
          GKCore.SFX.correct();
          matchedIds.add(lId);
          totalMatched++;
          streak++;
          selected = { left: null, right: null };
          renderBoard();

          if (matchedIds.size === batches[batchIdx].length) {
            nextRoundTimer = setTimeout(() => {
              batchIdx++;
              if (batchIdx >= batches.length) {
                GKCore.SFX.finish();
                showReport();
              } else {
                setupBatch();
              }
            }, 380);
          }
        } else {
          GKCore.SFX.wrong();
          mistakes++;
          streak = 0;
          pairMistakes.set(lId, (pairMistakes.get(lId) || 0) + 1);
          pairMistakes.set(rId, (pairMistakes.get(rId) || 0) + 1);
          wrongPair = { left: lId, right: rId };
          selected = { left: null, right: null };
          renderBoard();

          wrongTimer = setTimeout(() => {
            wrongPair = null;
            renderBoard();
          }, 420);
        }
      }

      function tileClass(side, id) {
        if (matchedIds.has(id)) return "gk-tile is-matched";
        if (wrongPair && wrongPair[side] === id) return "gk-tile is-wrong";
        if (selected[side] === id) return "gk-tile is-selected";
        return "gk-tile";
      }

      function renderBoard() {
        const total = activePairs.length;
        const pct = Math.round((totalMatched / total) * 100);
        const streakHtml = streak >= 3 ? `<span class="gk-streak">🔥 ${streak}</span>` : "";
        const roundText = batches.length > 1 ? ` · Đợt ${batchIdx + 1}/${batches.length}` : "";

        const leftHtml = leftCols
          .map(
            (p) => `
              <button
                type="button"
                class="${tileClass("left", p.id)}"
                data-side="left"
                data-id="${p.id}"
                aria-pressed="${selected.left === p.id}"
                ${matchedIds.has(p.id) ? "disabled" : ""}
              >${GKCore.esc(p.left)}</button>
            `
          )
          .join("");

        const rightHtml = rightCols
          .map(
            (p) => `
              <button
                type="button"
                class="${tileClass("right", p.id)}"
                data-side="right"
                data-id="${p.id}"
                aria-pressed="${selected.right === p.id}"
                ${matchedIds.has(p.id) ? "disabled" : ""}
              >${GKCore.esc(p.right)}</button>
            `
          )
          .join("");

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${totalMatched}/${total}`, streakHtml)}

            <main class="gk-main">
              <div style="text-align:center;">
                <span class="gk-badge is-amber">NỐI CẶP TƯƠNG ỨNG${GKCore.esc(roundText)}</span>
              </div>

              <div class="gk-match-grid">
                <div class="gk-match-col" role="group" aria-label="Cột trái">${leftHtml}</div>
                <div class="gk-match-col" role="group" aria-label="Cột phải">${rightHtml}</div>
              </div>
            </main>

            <footer class="gk-footer">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;color:var(--gk-muted);">
                <span>Chạm 1 ô bên trái và 1 ô bên phải để nối</span>
                <span>Lỗi: <strong style="color:${mistakes ? "var(--gk-red-text)" : "var(--gk-text)"}">${mistakes}</strong></span>
              </div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        mount.querySelectorAll(".gk-tile").forEach((btn) => {
          btn.addEventListener("click", () => {
            selectTile(btn.getAttribute("data-side"), Number(btn.getAttribute("data-id")));
          });
        });
      }

      function showReport() {
        const total = activePairs.length;
        const totalSec = Math.max(0.1, Number(((performance.now() - gameStart) / 1000).toFixed(1)));
        const avgSec = totalSec / total;
        const attempts = total + mistakes;
        const acc = Math.round((total / attempts) * 100);
        const trickyPairs = activePairs.filter((p) => (pairMistakes.get(p.id) || 0) > 0);

        const reportText = [
          `[GeminiKit · Match] ${total} cặp | Chính xác: ${acc}% (${mistakes} lỗi) | Tổng: ${GKCore.formatSec(totalSec)} | TB: ${GKCore.formatSec(avgSec)}/cặp`,
          ...activePairs.map((p) => {
            const err = pairMistakes.get(p.id) || 0;
            return err ? `✗ ${p.left} ↔ ${p.right} (nhầm ${err} lần)` : `✓ ${p.left} ↔ ${p.right}`;
          })
        ].join("\n");

        GKCore.renderReport(mount, {
          title: `${total}/${total}`,
          stats: [
            { value: `${acc}%`, label: `${mistakes} lỗi nhầm`, cls: "is-green" },
            { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" },
            { value: GKCore.formatSec(avgSec), label: "TB / cặp" }
          ],
          rows: activePairs.map((p) => {
            const err = pairMistakes.get(p.id) || 0;
            return {
              ok: err === 0,
              prompt: p.left,
              subHtml: `<strong>${GKCore.esc(p.right)}</strong>`,
              pill: err === 0 ? "Chuẩn" : `Nhầm ${err}`
            };
          }),
          reportText,
          onRetry: () => start(validPairs),
          onRetryWrong: trickyPairs.length >= 2 ? () => start(trickyPairs) : null,
          retryWrongLabel: `Ôn ${trickyPairs.length} cặp nhầm`
        });
      }

      start(validPairs);
    });
  };
})();
