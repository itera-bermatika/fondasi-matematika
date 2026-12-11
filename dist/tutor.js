const WORKER_ENDPOINT = "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
const MAX_HISTORY_MESSAGES = 10;

class GuidedMathTutor {
  constructor(options) {
    this.chapterTitle = options.chapterTitle || "Fondasi Matematika";
    this.chapterContext = options.chapterContext || "";
    this.chatContainer = document.getElementById(options.chatContainerId);
    this.inputField = document.getElementById(options.inputId);
    this.sendBtn = document.getElementById(options.sendBtnId);
    this.history = [];

    this.init();
  }

  init() {
    if (this.sendBtn && this.inputField) {
      this.sendBtn.addEventListener("click", () => this.handleSend());
      this.inputField.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.handleSend();
        }
      });
    }

    this.appendMessage(
      "ai",
      `Halo! Saya asisten belajar untuk bab **${this.chapterTitle}**. Bagian mana yang sedang kamu coba, atau tulis dugaan/langkahmu agar kita bahas bersama.`
    );
  }

  async handleSend(customPrompt = null) {
    const text = customPrompt || this.inputField.value.trim();
    if (!text) return;

    if (!customPrompt) this.inputField.value = "";
    this.appendMessage("user", text);

    const recentHistory = this.history.slice(-MAX_HISTORY_MESSAGES);
    const loadingId = this.appendLoading();
    this.setInputDisabled(true);

    try {
      const response = await fetch(WORKER_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterTitle: this.chapterTitle,
          chapterContext: this.chapterContext,
          history: recentHistory,
          message: text
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }

      const reply = data.reply || "Maaf, respons belum dapat diproses. Coba tuliskan ulang pertanyaanmu.";

      this.removeLoading(loadingId);
      this.appendMessage("ai", reply);

      this.history.push({ role: "user", text });
      this.history.push({ role: "model", text: reply });
    } catch (error) {
      this.removeLoading(loadingId);
      this.appendMessage(
        "ai",
        `Gagal terhubung ke server tutor (${error.message}). Pastikan halaman dibuka melalui https://itera-bermatika.github.io dan coba lagi.`
      );
    } finally {
      this.setInputDisabled(false);
      if (this.inputField) this.inputField.focus();
    }
  }

  askAboutProblem(problemText) {
    const prompt = `Saya sedang mengerjakan latihan ini: "${problemText}". Tolong pandu saya mulai dari langkah pertama atau bayangan garis bilangannya (jangan beri jawaban akhirnya langsung).`;
    this.handleSend(prompt);
  }

  resetSession() {
    this.history = [];
    this.chatContainer.innerHTML = "";
    this.appendMessage(
      "ai",
      `Diskusi di-reset untuk bab **${this.chapterTitle}**. Silakan tulis pertanyaan atau langkah pengerjaanmu.`
    );
  }

  formatSafeMarkdown(rawText) {
    // 1. Amankan blok matematika ($$...$$ dan $...$) sementara agar tidak rusak oleh <br> atau regex markdown
    const mathBlocks = [];
    const protectedText = rawText.replace(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g, (match) => {
      mathBlocks.push(match);
      return `@@MATH_${mathBlocks.length - 1}@@`;
    });

    // 2. Sanitasi karakter HTML pada teks biasa
    const escaped = protectedText
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // 3. Format Markdown dasar untuk teks narasi
    let formatted = escaped
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br>");

    // 4. Kembalikan blok matematika ke posisi semula
    formatted = formatted.replace(/@@MATH_(\d+)@@/g, (_, index) => mathBlocks[Number(index)]);

    return formatted;
  }

  renderMath(targetElement) {
    const doTypeset = () => {
      if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
        window.MathJax.typesetPromise([targetElement]).catch(() => {});
      }
    };

    if (document.documentElement.dataset.mathjaxVersion) {
      doTypeset();
    } else {
      document.addEventListener("fondasi-mathjax-ready", doTypeset, { once: true });
    }
  }

  appendMessage(sender, markdownText) {
    const wrapper = document.createElement("div");
    wrapper.className = sender === "user" ? "msg-user" : "msg-ai";
    wrapper.innerHTML = this.formatSafeMarkdown(markdownText);

    this.chatContainer.appendChild(wrapper);
    this.renderMath(wrapper);

    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
  }

  appendLoading() {
    const id = "loading-" + Date.now();
    const div = document.createElement("div");
    div.id = id;
    div.className = "msg-ai msg-loading";
    div.textContent = "Asisten sedang menyiapkan pertanyaan panduan…";
    this.chatContainer.appendChild(div);
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
    return id;
  }

  removeLoading(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  setInputDisabled(disabled) {
    if (this.inputField) this.inputField.disabled = disabled;
    if (this.sendBtn) this.sendBtn.disabled = disabled;
  }
}
