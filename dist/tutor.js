class GuidedMathTutor {
  constructor(config) {
    this.workerUrl = config.workerUrl || "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
    this.chapterTitle = config.chapterTitle || document.title;
    this.chapterContext = config.chapterContext || "";
    this.chatContainer = document.getElementById(config.chatContainerId || "chat-messages");
    this.inputElement = document.getElementById(config.inputId || "chat-input");
    this.sendBtn = document.getElementById(config.sendBtnId || "chat-send-btn");
    this.subtitleElement = document.querySelector(".tutor-drawer-sub");

    const pageSlug = window.location.pathname.split("/").pop() || "index";
    this.storageKey = `fondasi-tutor-history-${pageSlug}`;

    this.history = this.loadHistory();
    this.init();
  }

  init() {
    if (this.inputElement) {
      this.inputElement.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.handleSend();
        }
      });
      this.inputElement.addEventListener("input", () => this.autoResizeInput());
    }

    if (this.history.length > 0) {
      this.restoreConversation();
    } else {
      this.renderWelcomeMessage();
    }
  }

  autoResizeInput() {
    if (!this.inputElement) return;
    this.inputElement.style.height = "auto";
    this.inputElement.style.height = Math.min(this.inputElement.scrollHeight, 132) + "px";
  }

  loadHistory() {
    try {
      const saved = sessionStorage.getItem(this.storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  }

  saveHistory() {
    try {
      sessionStorage.setItem(this.storageKey, JSON.stringify(this.history));
    } catch (e) {}
  }

  updateHeaderStatus(mode) {
    if (!this.subtitleElement) return;
    const statusMap = {
      question: "Menguji pemahaman dengan pertanyaan pemandu",
      hint: "Memberikan petunjuk konsep & jembatan logika",
      review: "Mengevaluasi langkah & ketepatan definisi"
    };
    this.subtitleElement.textContent = statusMap[mode] || "Memandu langkahmu tanpa memberi jawaban langsung";
  }

  restoreConversation() {
    if (!this.chatContainer) return;
    this.chatContainer.innerHTML = "";
    this.renderWelcomeMessage(false);

    let lastAiMode = "question";
    this.history.forEach((turn) => {
      const sender = turn.role === "user" ? "user" : "ai";
      const text = turn.parts && turn.parts[0] ? turn.parts[0].text : "";
      const mode = turn.mode || "question";
      if (text) {
        this.appendMessage(sender, text, false, turn.intent || null, mode);
        if (sender === "ai") lastAiMode = mode;
      }
    });

    this.updateHeaderStatus(lastAiMode);
    this.typesetMath(this.chatContainer);
  }

  renderWelcomeMessage(shouldTypeset = true) {
    const welcomeText = `Topik: **${this.chapterTitle}**. Tulis konsep yang ingin diuji atau langkah pembuktian/soal yang sedang kamu kerjakan.`;
    this.appendMessage("ai", welcomeText, shouldTypeset, null, "question");
  }

  async handleSend(prefilledText = null, intentLabel = null) {
    const visibleText = (prefilledText !== null ? prefilledText : this.inputElement.value).trim();
    if (!visibleText) return;

    if (prefilledText === null && this.inputElement) {
      this.inputElement.value = "";
      this.autoResizeInput();
    }

    const payloadMessage = intentLabel ? `[Fokus: ${intentLabel}] ${visibleText}` : visibleText;

    this.appendMessage("user", visibleText, true, intentLabel);
    this.setLoading(true);

    try {
      const response = await fetch(this.workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterTitle: this.chapterTitle,
          chapterContext: this.chapterContext,
          history: this.history,
          message: payloadMessage
        })
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(data.error || "Gagal terhubung ke server tutor.");
      }

      const aiMode = data.mode || "question";
      const aiReply = data.reply || "";

      this.appendMessage("ai", aiReply, true, null, aiMode);
      this.updateHeaderStatus(aiMode);

      this.history.push({ role: "user", parts: [{ text: visibleText }], intent: intentLabel });
      this.history.push({ role: "model", parts: [{ text: aiReply }], mode: aiMode });
      this.saveHistory();
    } catch (err) {
      this.appendMessage("error", `Gagal terhubung (${err.message}). Kirim ulang pesanmu.`, false);
    } finally {
      this.setLoading(false);
    }
  }

  appendMessage(sender, rawText, shouldTypeset = true, userIntent = null, aiMode = "question") {
    if (!this.chatContainer) return;

    const msgDiv = document.createElement("div");
    msgDiv.className = `tutor-msg tutor-msg-${sender}`;

    const bubble = document.createElement("div");
    bubble.className = "tutor-bubble";

    if (sender === "ai") {
      bubble.classList.add(`tutor-mode-${aiMode}`);
      const roleTitles = {
        question: "Pertanyaan pemandu",
        hint: "Petunjuk konsep",
        review: "Evaluasi langkah"
      };
      bubble.setAttribute("title", roleTitles[aiMode] || "Panduan tutor");
    } else if (sender === "user" && userIntent) {
      const intentTag = document.createElement("span");
      intentTag.className = "tutor-user-tag";
      intentTag.textContent = userIntent;
      bubble.appendChild(intentTag);
    }

    const contentSpan = document.createElement("div");
    contentSpan.className = "tutor-bubble-body";
    contentSpan.innerHTML = this.formatTextWithMathProtection(rawText);
    bubble.appendChild(contentSpan);

    msgDiv.appendChild(bubble);
    this.chatContainer.appendChild(msgDiv);
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;

    if (shouldTypeset) {
      this.typesetMath(bubble);
    }
  }

  formatTextWithMathProtection(text) {
    const mathTokens = [];
    const protectedText = text.replace(
      /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^\$\n]+?\$|\\\([\s\S]*?\\\))/g,
      (match) => {
        const token = `@@MATH_TOKEN_${mathTokens.length}@@`;
        let normalizedMath = match;
        if (match.startsWith("$$") && match.endsWith("$$")) {
          normalizedMath = "\\[" + match.slice(2, -2) + "\\]";
        } else if (match.startsWith("$") && match.endsWith("$")) {
          normalizedMath = "\\(" + match.slice(1, -1) + "\\)";
        }
        // Cegah browser menganggap '<' atau '>' di dalam rumus sebagai tag HTML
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
    if (!window.MathJax) return;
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

  typesetMath(targetElement) {
    if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
      window.MathJax.typesetPromise([targetElement]).catch((err) => {
        console.warn("MathJax typeset warning:", err);
      });
    }
  }

  setLoading(isLoading) {
    if (this.sendBtn) {
      this.sendBtn.disabled = isLoading;
      this.sendBtn.textContent = isLoading ? "…" : "Kirim";
    }
    if (this.inputElement) {
      this.inputElement.disabled = isLoading;
    }

    const existingLoader = document.getElementById("tutor-typing-indicator");
    if (isLoading && !existingLoader && this.chatContainer) {
      const loader = document.createElement("div");
      loader.id = "tutor-typing-indicator";
      loader.className = "tutor-msg tutor-msg-ai";
      loader.innerHTML = `<div class="tutor-bubble tutor-typing">Menyusun langkah…</div>`;
      this.chatContainer.appendChild(loader);
      this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
    } else if (!isLoading && existingLoader) {
      existingLoader.remove();
      if (this.inputElement) this.inputElement.focus();
    }
  }

  resetSession() {
    this.history = [];
    try {
      sessionStorage.removeItem(this.storageKey);
    } catch (e) {}
    if (this.chatContainer) {
      this.chatContainer.innerHTML = "";
    }
    this.updateHeaderStatus("question");
    this.renderWelcomeMessage(true);
  }
}
