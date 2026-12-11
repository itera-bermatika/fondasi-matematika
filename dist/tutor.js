// Konfigurasi Endpoint Cloudflare Worker Produksi
const WORKER_ENDPOINT = "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
const MAX_HISTORY_MESSAGES = 10; // Membatasi riwayat agar hemat token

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

    // Pesan pembuka otomatis dari Tutor
    this.appendMessage(
      "ai",
      `Halo! Saya Asisten Guided Learning untuk bab **${this.chapterTitle}**. Bagian definisi, aksioma, atau latihan mana yang sedang Anda kerjakan? Tuliskan ide awal atau langkah yang sudah Anda coba.`
    );
  }

  async handleSend(customPrompt = null) {
    const text = customPrompt || this.inputField.value.trim();
    if (!text) return;

    if (!customPrompt) this.inputField.value = "";
    this.appendMessage("user", text);

    // Tambahkan konteks bab pada pesan pertama mahasiswa agar AI fokus pada materi halaman
    const enrichedText =
      this.history.length === 0
        ? `[Konteks Materi Halaman: ${this.chapterTitle} - ${this.chapterContext}]\n\nPertanyaan/Langkah Mahasiswa: ${text}`
        : text;

    this.history.push({
      role: "user",
      parts: [{ text: enrichedText }],
    });

    // Potong riwayat agar maksimal 10 pesan terakhir yang dikirim ke Worker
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
        "Maaf, saya belum dapat memproses respons. Coba tuliskan ulang pertanyaan Anda.";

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
        "Terjadi kendala koneksi ke server tutor. Pastikan halaman diakses melalui `https://itera-bermatika.github.io` dan coba lagi beberapa saat."
      );
    } finally {
      this.setInputDisabled(false);
    }
  }

  // Dipanggil dari tombol "Tanyakan Soal Ini ke Tutor" pada kotak latihan
  askAboutProblem(problemText) {
    const prompt = `Saya ingin mengerjakan soal ini: "${problemText}". Tolong pandu saya mulai dari langkah pertama atau konsep apa yang harus saya perhatikan terlebih dahulu (jangan berikan jawabannya langsung).`;
    this.handleSend(prompt);
  }

  resetSession() {
    this.history = [];
    this.chatContainer.innerHTML = "";
    this.appendMessage(
      "ai",
      `Diskusi telah di-reset untuk bab **${this.chapterTitle}**. Silakan ajukan soal atau konsep yang ingin dibahas.`
    );
  }

  appendMessage(sender, markdownText) {
    const wrapper = document.createElement("div");
    wrapper.className = sender === "user" ? "msg-user" : "msg-ai";

    // Render Markdown dasar + KaTeX jika tersedia di halaman
    let htmlContent = markdownText
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");

    wrapper.innerHTML = htmlContent;
    this.chatContainer.appendChild(wrapper);

    if (window.renderMathInElement) {
      renderMathInElement(wrapper, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
        ],
      });
    }

    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
  }

  appendLoading() {
    const id = "loading-" + Date.now();
    const div = document.createElement("div");
    div.id = id;
    div.className = "msg-ai msg-loading";
    div.textContent = "Asisten sedang menyusun pertanyaan panduan...";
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
