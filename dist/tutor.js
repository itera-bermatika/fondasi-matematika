(() => {
  const DEFAULT_CONFIG = {
    workerUrl: "https://tutor-fondasi-matematika.tri-utomo.workers.dev",
    chapterTitle: document.querySelector("h1")?.textContent?.trim() || document.title || "Fondasi Matematika",
    chapterContext:
      document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ||
      "Sistem bilangan real, himpunan bilangan, garis bilangan, pertidaksamaan, dan nilai mutlak."
  };

  class MathFoundationTutor {
    constructor(config = {}) {
      this.workerUrl = config.workerUrl || DEFAULT_CONFIG.workerUrl;
      this.chapterTitle = config.chapterTitle || DEFAULT_CONFIG.chapterTitle;
      this.chapterContext = config.chapterContext || DEFAULT_CONFIG.chapterContext;
      this.storageKey = `tutor_history_${window.location.pathname}`;

      this.history = this.loadHistory();
      this.isOpen = false;
      this.isLoading = false;
      this.abortController = null;
      this.loadingTimerIds = [];

      this.initDOM();
      this.bindEvents();
      this.renderSavedHistory();
      this.prewarmWorker();
    }

    initDOM() {
      // Tombol pemicu mengambang (FAB)
      this.toggleBtn = document.createElement("button");
      this.toggleBtn.id = "tutor-toggle-btn";
      this.toggleBtn.type = "button";
      this.toggleBtn.setAttribute("aria-label", "Buka Tutor AI Socratic");
      this.toggleBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>Tutor AI</span>
      `;

      // Panel utama tutor
      this.panel = document.createElement("aside");
      this.panel.id = "tutor-panel";
      this.panel.setAttribute("aria-label", "Panel Tutor AI");
      this.panel.setAttribute("aria-hidden", "true");
      this.panel.innerHTML = `
        <header class="tutor-header">
          <div class="tutor-header-info">
            <h2 class="tutor-title">Tutor Socratic</h2>
            <p class="tutor-subtitle">${this.escapeHtml(this.chapterTitle)}</p>
          </div>
          <div class="tutor-header-actions">
            <button type="button" id="tutor-reset-btn" class="tutor-icon-btn" title="Reset percakapan">Reset</button>
            <button type="button" id="tutor-close-btn" class="tutor-icon-btn" aria-label="Tutup panel">✕</button>
          </div>
        </header>

        <div id="tutor-messages" class="tutor-messages" role="log" aria-live="polite"></div>

        <div class="tutor-quick-actions" aria-label="Bantuan cepat">
          <button type="button" class="tutor-chip" data-prompt="Beri saya petunjuk konsep untuk memulai langkah pertama tanpa langsung memberi jawaban akhir.">Petunjuk Konsep</button>
          <button type="button" class="tutor-chip" data-prompt="Berikan contoh dengan bilangan bulat kecil yang konkret pada garis bilangan agar lebih mudah dibayangkan.">Contoh Angka</button>
          <button type="button" class="tutor-chip" data-prompt="Ajukan satu pertanyaan uji pemahaman terkait definisi atau sifat pada bab ini.">Pertanyaan Uji</button>
        </div>

        <form id="tutor-form" class="tutor-input-area">
          <textarea
            id="tutor-input"
            rows="1"
            placeholder="Tulis pertanyaan atau langkah pembuktian…"
            aria-label="Tulis pesan untuk tutor"
          ></textarea>
          <button type="submit" id="tutor-send-btn" aria-label="Kirim pesan">Kirim</button>
        </form>
      `;

      document.body.appendChild(this.toggleBtn);
      document.body.appendChild(this.panel);

      this.messagesContainer = this.panel.querySelector("#tutor-messages");
      this.formEl = this.panel.querySelector("#tutor-form");
      this.inputEl = this.panel.querySelector("#tutor-input");
      this.sendBtn = this.panel.querySelector("#tutor-send-btn");
      this.resetBtn = this.panel.querySelector("#tutor-reset-btn");
      this.closeBtn = this.panel.querySelector("#tutor-close-btn");
      this.quickBtns = Array.from(this.panel.querySelectorAll(".tutor-chip"));
    }

    bindEvents() {
      this.toggleBtn.addEventListener("click", () => this.togglePanel());
      this.closeBtn.addEventListener("click", () => this.closePanel());
      this.resetBtn.addEventListener("click", () => this.resetConversation());

      this.formEl.addEventListener("submit", (e) => {
        e.preventDefault();
        this.sendMessage(this.inputEl.value);
      });

      this.inputEl.addEventListener("input", () => this.autoResizeInput());

      this.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.sendMessage(this.inputEl.value);
        }
      });

      this.quickBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const prompt = btn.getAttribute("data-prompt");
          if (prompt) this.sendMessage(prompt);
        });
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen) {
          this.closePanel();
        }
      });
    }

    togglePanel() {
      if (this.isOpen) {
        this.closePanel();
      } else {
        this.openPanel();
      }
    }

    openPanel() {
      this.isOpen = true;
      this.panel.classList.add("is-open");
      this.panel.setAttribute("aria-hidden", "false");
      document.body.classList.add("tutor-split-active");
      this.scrollToBottom();
      setTimeout(() => this.inputEl.focus(), 120);
    }

    closePanel() {
      this.isOpen = false;
      this.panel.classList.remove("is-open");
      this.panel.setAttribute("aria-hidden", "true");
      document.body.classList.remove("tutor-split-active");
    }

    autoResizeInput() {
      this.inputEl.style.height = "auto";
      const maxHeight = 120;
      this.inputEl.style.height = `${Math.min(this.inputEl.scrollHeight, maxHeight)}px`;
    }

    prewarmWorker() {
      const warm = () => {
        fetch(this.workerUrl, {
          method: "OPTIONS",
          mode: "cors",
          cache: "no-store"
        }).catch(() => {});
      };

      if ("requestIdleCallback" in window) {
        window.requestIdleCallback(warm, { timeout: 2500 });
      } else {
        setTimeout(warm, 1200);
      }
    }

    loadHistory() {
      try {
        const raw = sessionStorage.getItem(this.storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    saveHistory() {
      try {
        sessionStorage.setItem(this.storageKey, JSON.stringify(this.history.slice(-24)));
      } catch {
        // Abaikan jika kuota storage penuh
      }
    }

    renderSavedHistory() {
      this.messagesContainer.innerHTML = "";
      if (this.history.length === 0) {
        this.renderWelcomeMessage();
        return;
      }

      this.history.forEach((turn) => {
        const text = turn?.parts?.[0]?.text || "";
        const mode = turn?.mode || "question";
        if (text) {
          this.appendMessage(turn.role, text, mode, false);
        }
      });

      this.typesetMath(this.messagesContainer);
      this.scrollToBottom();
    }

    renderWelcomeMessage() {
      this.appendMessage(
        "model",
        "Bagian definisi, teorema, atau latihan pada bab ini mana yang sedang ingin kamu bedah?",
        "question",
        true
      );
    }

    appendMessage(role, text, mode = "question", shouldTypeset = true) {
      const bubble = document.createElement("div");
      const isUser = role === "user";
      const safeMode = ["question", "hint", "review"].includes(mode) ? mode : "question";

      bubble.className = isUser
        ? "tutor-msg tutor-msg-user"
        : `tutor-msg tutor-msg-ai tutor-mode-${safeMode}`;

      bubble.innerHTML = isUser
        ? this.escapeHtml(text).replace(/\n/g, "<br>")
        : this.formatTextWithMathProtection(text);

      this.messagesContainer.appendChild(bubble);
      this.scrollToBottom();

      if (!isUser && shouldTypeset) {
        this.typesetMath(bubble);
      }
    }

    setLoading(loading) {
      this.isLoading = loading;
      this.sendBtn.disabled = loading;
      this.quickBtns.forEach((btn) => (btn.disabled = loading));

      this.loadingTimerIds.forEach((id) => clearTimeout(id));
      this.loadingTimerIds = [];

      const existingIndicator = document.getElementById("tutor-loading-indicator");
      if (existingIndicator) existingIndicator.remove();

      if (loading) {
        const indicator = document.createElement("div");
        indicator.id = "tutor-loading-indicator";
        indicator.className = "tutor-msg tutor-msg-ai tutor-loading";
        indicator.innerHTML = `
          <span class="tutor-dots"><span></span><span></span><span></span></span>
          <span class="tutor-loading-text">Menganalisis pertanyaan…</span>
        `;
        this.messagesContainer.appendChild(indicator);
        this.scrollToBottom();

        const textEl = indicator.querySelector(".tutor-loading-text");
        const stages = [
          { delay: 2000, text: "Menyusun jembatan Socratic…" },
          { delay: 4200, text: "Memverifikasi ketepatan notasi…" },
          { delay: 7000, text: "Hampir selesai, merapikan rumus…" }
        ];

        stages.forEach((stage) => {
          const timerId = setTimeout(() => {
            if (this.isLoading && textEl) {
              textEl.textContent = stage.text;
            }
          }, stage.delay);
          this.loadingTimerIds.push(timerId);
        });
      }
    }

    async sendMessage(userText) {
      const trimmed = (userText || "").trim();
      if (!trimmed || this.isLoading) return;

      this.appendMessage("user", trimmed, "question", false);
      this.inputEl.value = "";
      this.autoResizeInput();

      this.setLoading(true);
      this.abortController = new AbortController();

      try {
        const response = await fetch(this.workerUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: this.abortController.signal,
          body: JSON.stringify({
            chapterTitle: this.chapterTitle,
            chapterContext: this.chapterContext,
            message: trimmed,
            history: this.history.slice(-12)
          })
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Gagal terhubung ke server tutor.");
        }

        const mode = data.mode || "question";
        const reply = data.reply || "Bagian mana yang ingin kita tinjau terlebih dahulu?";

        this.setLoading(false);
        this.appendMessage("model", reply, mode, true);

        this.history.push(
          { role: "user", parts: [{ text: trimmed }] },
          { role: "model", mode, parts: [{ text: reply }] }
        );
        this.saveHistory();
      } catch (err) {
        this.setLoading(false);
        if (err.name === "AbortError") return;
        this.appendMessage(
          "model",
          `Kendala koneksi: ${err.message}. Silakan coba kirim ulang.`,
          "hint",
          false
        );
      } finally {
        this.abortController = null;
      }
    }

    resetConversation() {
      if (this.abortController) {
        this.abortController.abort();
        this.abortController = null;
      }
      this.setLoading(false);
      this.history = [];
      sessionStorage.removeItem(this.storageKey);
      this.messagesContainer.innerHTML = "";
      this.renderWelcomeMessage();
    }

    escapeHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    formatTextWithMathProtection(text) {
      const mathTokens = [];
      const protectedText = String(text).replace(
        /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^\$\n]+?\$|\\\([\s\S]*?\\\))/g,
        (match) => {
          const token = `@@MATH_TOKEN_${mathTokens.length}@@`;
          let normalizedMath = match;
          if (match.startsWith("$$") && match.endsWith("$$")) {
            normalizedMath = "\\[" + match.slice(2, -2) + "\\]";
          } else if (match.startsWith("$") && match.endsWith("$")) {
            normalizedMath = "\\(" + match.slice(1, -1) + "\\)";
          }
          normalizedMath = normalizedMath
            .replace(/</g, " \\lt ")
            .replace(/>/g, " \\gt ");
          mathTokens.push(normalizedMath);
          return token;
        }
      );

      let formatted = protectedText
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      formatted = formatted
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\n/g, "<br>");

      mathTokens.forEach((mathExpr, idx) => {
        formatted = formatted.replace(`@@MATH_TOKEN_${idx}@@`, mathExpr);
      });

      return formatted;
    }

    typesetMath(targetElement) {
      if (!window.MathJax || !targetElement) return;
      const runTypeset = () => {
        if (typeof window.MathJax.typesetPromise === "function") {
          window.MathJax.typesetPromise([targetElement]).catch((err) => {
            console.warn("MathJax typeset warning:", err);
          });
        }
      };

      if (window.MathJax.startup && window.MathJax.startup.promise) {
        window.MathJax.startup.promise.then(runTypeset);
      } else {
        runTypeset();
      }
    }

    scrollToBottom() {
      requestAnimationFrame(() => {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
      });
    }
  }

  function bootstrapTutor() {
    const customConfig = window.MATH_TUTOR_CONFIG || {};
    window.mathFoundationTutor = new MathFoundationTutor(customConfig);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrapTutor);
  } else {
    bootstrapTutor();
  }
})();
