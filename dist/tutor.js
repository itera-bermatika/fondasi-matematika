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

    const enrichedText =
      this.history.length === 0
        ? `[Konteks Bacaan: ${this.chapterTitle} — ${this.chapterContext}]\n\nPertanyaan/Langkah Mahasiswa: ${text}`
        : text;

    this.history.push({
      role: "user",
      parts: [{ text: enrichedText }],
    });

    const trimmedHistory = this.history.slice(-MAX_HISTORY_MESSAGES);
    const loadingId = this.appendLoading();
    this.setInputDisabled(true);

    try {
      const response = await fetch(WORKER_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: trimmedHistory }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const reply =
        data.candidates?.[0]?.content?.parts?.[0]?.text ||
        "Maaf, respons belum dapat diproses. Coba tuliskan ulang pertanyaanmu.";

      this.removeLoading(loadingId);
      this.appendMessage("ai", reply);

      this.history.push({
        role: "model",
        parts: [{ text: reply }],
      });
    } catch (error) {
      this.removeLoading(loadingId);
      this.appendMessage(
        "ai",
        "Gagal terhubung ke server tutor. Pastikan halaman dibuka melalui `https://itera-bermatika.github.io` dan coba lagi."
      );
    } finally {
      this.setInputDisabled(false);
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

  appendMessage(sender, markdownText) {
    const wrapper = document.createElement("div");
    wrapper.className = sender === "user" ? "msg-user" : "msg-ai";

    const htmlContent = markdownText
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");

    wrapper.innerHTML = htmlContent;
    this.chatContainer.appendChild(wrapper);

    // Render rumus matematika menggunakan MathJax bawaan halaman
    if (window.MathJax && window.MathJax.typesetPromise) {
      window.MathJax.typesetPromise([wrapper]).catch(() => {});
    }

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
