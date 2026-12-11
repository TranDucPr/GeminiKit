/**
 * Module 2: GeminiKit.flashcard — Thẻ ghi nhớ lật 3D, tự đánh giá Nhớ/Chưa nhớ, phát âm TTS
 */
const runFlashcard = (() => {
  function normalizeCards(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
      if (Array.isArray(item) && item.length >= 2) {
        out.push({
          front: String(item[0]).trim(),
          back: String(item[1]).trim(),
          ipa: item[2] ? String(item[2]).trim() : "",
          example: item[3] ? String(item[3]).trim() : "",
          tag: item[4] ? String(item[4]).trim() : ""
        });
      } else if (item && typeof item === "object") {
        const front = String(item.front || item.word || item.q || item.term || "").trim();
        const back = String(item.back || item.meaning || item.a || item.definition || "").trim();
        if (front && back) {
          out.push({
            front,
            back,
            ipa: item.ipa || item.phonetic ? String(item.ipa || item.phonetic).trim() : "",
            example: item.example ? String(item.example).trim() : "",
            tag: item.tag ? String(item.tag).trim() : ""
          });
        }
      }
    });
    return out;
  }

  return function flashcard(cardList, opts = {}) {
    GKCore.onReady(() => {
      const mount = GKCore.getMount(opts);
      const allCards = normalizeCards(cardList);

      if (!allCards.length) {
        GKCore.renderError(mount, "Danh sách flashcard trống hoặc sai định dạng.");
        return;
      }

      const shouldShuffle = Boolean(opts.shuffle);
      const ttsLang = opts.lang || "en-US";
      const autoSpeak = Boolean(opts.autoSpeak);

      let deck = [];
      let idx = 0;
      let flipped = false;
      let results = [];
      let cardStart = 0;

      function start(cards) {
        deck = shouldShuffle ? GKCore.shuffle(cards) : cards.slice();
        idx = 0;
        flipped = false;
        results = [];
        cardStart = performance.now();
        renderCard();
      }

      function toggleFlip() {
        GKCore.SFX.flip();
        flipped = !flipped;
        const cardBtn = mount.querySelector("#gk-fc-card");
        const actions = mount.querySelector("#gk-fc-actions");
        if (cardBtn) {
          cardBtn.classList.toggle("is-flipped", flipped);
          cardBtn.setAttribute("aria-pressed", String(flipped));
        }
        if (actions) {
          renderFooterActions();
        }
      }

      function grade(knew) {
        const card = deck[idx];
        const timeSec = Math.max(0.1, Number(((performance.now() - cardStart) / 1000).toFixed(1)));
        results.push({ card, knew, timeSec });
        if (knew) GKCore.SFX.correct();
        else GKCore.SFX.wrong();

        GKCore.TTS.stop();
        idx++;
        flipped = false;

        if (idx >= deck.length) {
          GKCore.SFX.finish();
          showReport();
        } else {
          cardStart = performance.now();
          renderCard();
        }
      }

      function renderFooterActions() {
        const actions = mount.querySelector("#gk-fc-actions");
        if (!actions) return;

        if (!flipped) {
          actions.innerHTML = `
            <button id="gk-fc-flip-btn" class="gk-btn gk-btn-blue" type="button">
              Lật thẻ <span style="opacity:0.75;font-size:12px;">(Space)</span>
            </button>
          `;
          actions.querySelector("#gk-fc-flip-btn").addEventListener("click", toggleFlip);
        } else {
          actions.innerHTML = `
            <button id="gk-fc-miss" class="gk-btn gk-btn-red" type="button">Chưa nhớ (1)</button>
            <button id="gk-fc-know" class="gk-btn gk-btn-green" type="button">Đã nhớ (2)</button>
          `;
          actions.querySelector("#gk-fc-miss").addEventListener("click", () => grade(false));
          actions.querySelector("#gk-fc-know").addEventListener("click", () => grade(true));
        }
      }

      function renderCard() {
        const card = deck[idx];
        const total = deck.length;
        const pct = Math.round((idx / total) * 100);
        const frontIsEn = GKCore.looksEnglish(card.front);
        const speakTarget = frontIsEn ? card.front : GKCore.looksEnglish(card.back) ? card.back : card.front;

        mount.innerHTML = `
          <div class="gk-card">
            ${GKCore.topBarHtml(pct, `${idx + 1}/${total}`)}

            <main class="gk-main">
              <div class="gk-fc-stage">
                <button
                  id="gk-fc-card"
                  type="button"
                  class="gk-fc-card ${flipped ? "is-flipped" : ""}"
                  aria-pressed="${flipped}"
                  aria-label="Lật thẻ flashcard"
                >
                  <span class="gk-fc-face gk-fc-front">
                    <span class="gk-badge">${GKCore.esc(card.tag || "MẶT TRƯỚC")}</span>
                    <span class="gk-prompt"${frontIsEn ? ` lang="en"` : ""}>${GKCore.esc(card.front)}</span>
                    ${card.ipa ? `<span class="gk-fc-ipa">${GKCore.esc(card.ipa)}</span>` : ""}
                    <span class="gk-fc-hint">${GKCore.ICONS.flip} Chạm để lật thẻ</span>
                  </span>

                  <span class="gk-fc-face gk-fc-back">
                    <span class="gk-badge is-green">MẶT SAU</span>
                    <span class="gk-prompt">${GKCore.esc(card.back)}</span>
                    ${card.example ? `<span class="gk-fc-example">${GKCore.esc(card.example)}</span>` : ""}
                    <span class="gk-fc-hint">${GKCore.ICONS.flip} Chạm để xem lại mặt trước</span>
                  </span>
                </button>
              </div>

              ${
                GKCore.TTS.supported()
                  ? `<div class="gk-fc-controls">${GKCore.ttsButtonsHtml(speakTarget, ttsLang)}</div>`
                  : ""
              }
            </main>

            <footer class="gk-footer">
              <div id="gk-fc-actions" class="gk-actions"></div>
            </footer>
          </div>
        `;

        GKCore.bindTopBar(mount);
        GKCore.bindTtsButtons(mount);

        mount.querySelector("#gk-fc-card").addEventListener("click", toggleFlip);
        renderFooterActions();

        if (autoSpeak && speakTarget) {
          GKCore.TTS.speak(speakTarget, { lang: ttsLang });
        }
      }

      function showReport() {
        const total = results.length;
        const knowCount = results.filter((r) => r.knew).length;
        const rate = Math.round((knowCount / total) * 100);
        const totalSec = results.reduce((sum, r) => sum + r.timeSec, 0);
        const missedCards = results.filter((r) => !r.knew).map((r) => r.card);

        const reportText = [
          `[GeminiKit · Flashcard] Đã nhớ: ${knowCount}/${total} (${rate}%) | Tổng: ${GKCore.formatSec(totalSec)}`,
          ...results.map((r) =>
            r.knew
              ? `✓ ${r.card.front} — ${r.card.back}`
              : `✗ [Cần ôn] ${r.card.front} — ${r.card.back}`
          )
        ].join("\n");

        GKCore.renderReport(mount, {
          title: `${total}/${total}`,
          stats: [
            { value: `${rate}%`, label: `${knowCount}/${total} đã nhớ`, cls: "is-green" },
            { value: `${missedCards.length}`, label: "Cần ôn lại", cls: missedCards.length ? "is-amber" : "is-green" },
            { value: GKCore.formatSec(totalSec), label: "Tổng giờ", cls: "is-blue" }
          ],
          rows: results.map((r) => ({
            ok: r.knew,
            prompt: r.card.front,
            subHtml: `<strong>${GKCore.esc(r.card.back)}</strong>${r.card.ipa ? ` · ${GKCore.esc(r.card.ipa)}` : ""}`,
            pill: r.knew ? "Đã nhớ" : "Cần ôn"
          })),
          reportText,
          onRetry: () => start(allCards),
          onRetryWrong: missedCards.length ? () => start(missedCards) : null,
          retryWrongLabel: `Ôn ${missedCards.length} thẻ quên`,
          retryLabel: "Học lại hết"
        });
      }

      GKCore.onKeydown((e) => {
        if (idx >= deck.length) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;

        if (e.code === "Space" || e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          toggleFlip();
        } else if (e.key === "s" || e.key === "S") {
          const card = deck[idx];
          const text = GKCore.looksEnglish(card.front) ? card.front : card.back;
          GKCore.TTS.speak(text, { lang: ttsLang });
        } else if (flipped && (e.key === "1" || e.key === "ArrowLeft")) {
          e.preventDefault();
          grade(false);
        } else if (flipped && (e.key === "2" || e.key === "ArrowRight" || e.key === "Enter")) {
          e.preventDefault();
          grade(true);
        }
      });

      start(allCards);
    });
  };
})();
