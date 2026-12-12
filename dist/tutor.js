class GuidedMathTutor {
  constructor(config) {
    this.workerUrl = config.workerUrl || "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
    this.chapterTitle = config.chapterTitle || document.title;
    this.chapterContext = config.chapterContext || "";
    this.chatContainer = document.getElementById(config.chatContainerId || "chat-messages");
    this.inputElement = document.getElementById(config.inputId || "chat-input");
    this.sendBtn = document.getElementById(config.sendBtnId || "chat-send-btn");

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
    this.inputElement.style.height = Math.min(this.inputElement.scrollHeight, 140) + "px";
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

  restoreConversation() {
    if (!this.chatContainer) return;
    this.chatContainer.innerHTML = "";
    this.renderWelcomeMessage(false);
    this.history.forEach((turn) => {
      const sender = turn.role === "user" ? "user" : "ai";
      const text = turn.parts && turn.parts[0] ? turn.parts[0].text : "";
      if (text) {
        this.appendMessage(sender, text, false);
      }
    });
    this.typesetMath(this.chatContainer);
  }

  renderWelcomeMessage(shouldTypeset = true) {
    const welcomeText = `[PERTANYAAN] Halo! Saya asisten belajar untuk materi **${this.chapterTitle}**. Bagian mana yang sedang kamu pelajari, atau langkah soal mana yang ingin kita uji bersama?`;
    this.appendMessage("ai", welcomeText, shouldTypeset);
  }

  async handleSend(prefilledText = null, intentMode = null) {
    const visibleText = (prefilledText !== null ? prefilledText : this.inputElement.value).trim();
    if (!visibleText) return;

    if (prefilledText === null && this.inputElement) {
      this.inputElement.value = "";
      this.autoResizeInput();
    }

    // Sisipkan arahan format tag pembeda untuk Worker tanpa memenuhi gelembung chat mahasiswa
    const modeInstruction = intentMode
      ? `[Mode Mahasiswa: ${intentMode}] `
      : "";
    const promptForWorker = `${modeInstruction}${visibleText}\n\n(Catatan format untuk tutor: Awali jawabanmu dengan salah satu tag persis ini: [PERTANYAAN] jika memandu lewat pertanyaan Socratic, [PETUNJUK] jika memberi jembatan konsep/analogi, atau [EVALUASI] jika memeriksa langkah/jawaban mahasiswa.)`;

    this.appendMessage("user", visibleText, true, intentMode);
    this.setLoading(true);

    try {
      const response = await fetch(this.workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterTitle: this.chapterTitle,
          chapterContext: this.chapterContext,
          history: this.history,
          message: promptForWorker
        })
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(data.error || "Terjadi kendala saat menghubungi server tutor.");
      }

      this.appendMessage("ai", data.reply, true);

      // Simpan teks asli ke riwayat agar tampilan tetap bersih saat di-restore
      this.history.push({ role: "user", parts: [{ text: visibleText }] });
      this.history.push({ role: "model", parts: [{ text: data.reply }] });
      this.saveHistory();
    } catch (err) {
      this.appendMessage("error", `Maaf, koneksi terputus: ${err.message}. Silakan coba kirim ulang.`, false);
    } finally {
      this.setLoading(false);
    }
  }

  /**
   * Mendeteksi tag peran di awal pesan AI ([PERTANYAAN], [PETUNJUK], [EVALUASI])
   * serta menyertakan heuristik otomatis jika tag tidak ditulis eksplisit.
   */
  extractTutorRole(rawText) {
    const tagMatch = rawText.match(/^\s*\[(PERTANYAAN|PETUNJUK|EVALUASI)\]\s*/i);
    if (tagMatch) {
      const tag = tagMatch[1].toUpperCase();
      const cleanText = rawText.slice(tagMatch[0].length);
      const map = {
        PERTANYAAN: { type: "question", label: "Pertanyaan Pemandu" },
        PETUNJUK: { type: "hint", label: "Petunjuk Konsep" },
        EVALUASI: { type: "review", label: "Evaluasi Langkah" }
      };
      return { ...map[tag], text: cleanText };
    }

    // Fallback ringan jika model menjawab tanpa tag eksplisit
    if (/\?\s*$/.test(rawText.trim())) {
      return { type: "question", label: "Pertanyaan Pemandu", text: rawText };
    }
    return { type: "hint", label: "Panduan Belajar", text: rawText };
  }

  appendMessage(sender, rawText, shouldTypeset = true, userIntent = null) {
    if (!this.chatContainer) return;

    const msgDiv = document.createElement("div");
    msgDiv.className = `tutor-msg tutor-msg-${sender}`;

    const bubble = document.createElement("div");
    bubble.className = "tutor-bubble";

    if (sender === "ai") {
      const parsed = this.extractTutorRole(rawText);
      bubble.classList.add(`tutor-role-${parsed.type}`);

      const badge = document.createElement("span");
      badge.className = `tutor-role-tag tutor-tag-${parsed.type}`;
      badge.textContent = parsed.label;
      bubble.appendChild(badge);

      const contentSpan = document.createElement("div");
      contentSpan.className = "tutor-bubble-body";
      contentSpan.innerHTML = this.formatTextWithMathProtection(parsed.text);
      bubble.appendChild(contentSpan);
    } else if (sender === "user") {
      if (userIntent) {
        const uBadge = document.createElement("span");
        uBadge.className = "tutor-user-tag";
        uBadge.textContent = userIntent;
        bubble.appendChild(uBadge);
      }
      const contentSpan = document.createElement("div");
      contentSpan.className = "tutor-bubble-body";
      contentSpan.innerHTML = this.formatTextWithMathProtection(rawText);
      bubble.appendChild(contentSpan);
    } else {
      bubble.innerHTML = this.formatTextWithMathProtection(rawText);
    }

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
        mathTokens.push(match);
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
    if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
      window.MathJax.typesetPromise([targetElement]).catch((err) => {
        console.warn("MathJax typeset warning:", err);
      });
    }
  }

  setLoading(isLoading) {
    if (this.sendBtn) {
      this.sendBtn.disabled = isLoading;
      this.sendBtn.textContent = isLoading ? "Memikirkan…" : "Kirim";
    }
    if (this.inputElement) {
      this.inputElement.disabled = isLoading;
    }

    const existingLoader = document.getElementById("tutor-typing-indicator");
    if (isLoading && !existingLoader && this.chatContainer) {
      const loader = document.createElement("div");
      loader.id = "tutor-typing-indicator";
      loader.className = "tutor-msg tutor-msg-ai";
      loader.innerHTML = `<div class="tutor-bubble tutor-typing">Menyusun panduan…</div>`;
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
    this.renderWelcomeMessage(true);
  }
}
