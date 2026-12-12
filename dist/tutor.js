class GuidedMathTutor {
  constructor(config) {
    this.workerUrl = config.workerUrl || "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
    this.chapterTitle = config.chapterTitle || document.title;
    this.chapterContext = config.chapterContext || "";
    this.chatContainer = document.getElementById(config.chatContainerId || "chat-messages");
    this.inputElement = document.getElementById(config.inputId || "chat-input");
    this.sendBtn = document.getElementById(config.sendBtnId || "chat-send-btn");

    // Kunci unik per halaman/bab di sessionStorage agar riwayat aman saat refresh
    const pageSlug = window.location.pathname.split("/").pop() || "index";
    this.storageKey = `fondasi-tutor-history-${pageSlug}`;

    this.history = this.loadHistory();
    this.init();
  }

  init() {
    if (this.inputElement) {
      // Kirim pesan dengan Enter, baris baru dengan Shift+Enter
      this.inputElement.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.handleSend();
        }
      });

      // Penyesuaian tinggi textarea otomatis saat mengetik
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
    const maxHeight = 140; // batas maksimal tinggi sekitar 5-6 baris
    this.inputElement.style.height = Math.min(this.inputElement.scrollHeight, maxHeight) + "px";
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
    } catch (e) {
      // Abaikan jika mode privat browser memblokir sessionStorage
    }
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
    const welcomeText = `Halo! Saya asisten belajar untuk materi **${this.chapterTitle}**. Bagian mana yang sedang kamu pelajari, atau ada langkah soal yang ingin kita diskusikan bersama?`;
    this.appendMessage("ai", welcomeText, shouldTypeset);
  }

  async handleSend(prefilledText = null) {
    const text = (prefilledText !== null ? prefilledText : this.inputElement.value).trim();
    if (!text) return;

    if (prefilledText === null && this.inputElement) {
      this.inputElement.value = "";
      this.autoResizeInput();
    }

    this.appendMessage("user", text, true);
    this.setLoading(true);

    try {
      const response = await fetch(this.workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterTitle: this.chapterTitle,
          chapterContext: this.chapterContext,
          history: this.history,
          message: text
        })
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(data.error || "Terjadi kendala saat menghubungi server tutor.");
      }

      this.appendMessage("ai", data.reply, true);

      // Simpan giliran percakapan ke riwayat & sessionStorage
      this.history.push({ role: "user", parts: [{ text }] });
      this.history.push({ role: "model", parts: [{ text: data.reply }] });
      this.saveHistory();
    } catch (err) {
      this.appendMessage("error", `Maaf, koneksi terputus: ${err.message}. Silakan coba kirim ulang.`, false);
    } finally {
      this.setLoading(false);
    }
  }

  appendMessage(sender, rawText, shouldTypeset = true) {
    if (!this.chatContainer) return;

    const msgDiv = document.createElement("div");
    msgDiv.className = `tutor-msg tutor-msg-${sender}`;

    const bubble = document.createElement("div");
    bubble.className = "tutor-bubble";
    bubble.innerHTML = this.formatTextWithMathProtection(rawText);

    msgDiv.appendChild(bubble);
    this.chatContainer.appendChild(msgDiv);
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;

    if (shouldTypeset) {
      this.typesetMath(bubble);
    }
  }

  /**
   * Melindungi ekspresi LaTeX ($$...$$, $...$, \[...\], \(...\)) sebelum memformat
   * Markdown dasar agar simbol seperti * atau _ di dalam rumus tidak rusak.
   */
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

    // Escape HTML dasar pada teks non-matematika
    let formatted = protectedText
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Format Markdown ringan (bold, italic, inline code, baris baru)
    formatted = formatted
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br>");

    // Kembalikan ekspresi matematika asli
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
      loader.innerHTML = `<div class="tutor-bubble tutor-typing">Menyusun pertanyaan pemandu…</div>`;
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
