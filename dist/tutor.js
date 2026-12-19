class GuidedMathTutor {
  constructor(config = {}) {
    this.workerUrl = config.workerUrl || "https://tutor-fondasi-matematika.tri-utomo.workers.dev";
    this.profile = config.profile || "foundation";
    this.timeoutMs = config.timeoutMs || 30000;
    this.requestSerial = 0;
    this.mathQueue = Promise.resolve();
    this.disposed = false;
    this.chapterTitle = config.chapterTitle || document.title;
    this.chapterContext = config.chapterContext || "";
    this.chatContainer = document.getElementById(config.chatContainerId || "chat-messages");
    this.inputElement = document.getElementById(config.inputId || "chat-input");
    this.sendBtn = document.getElementById(config.sendBtnId || "chat-send-btn");
    this.subtitleElement = document.querySelector(".tutor-drawer-sub");

    const pageSlug = window.location.pathname.split("/").pop() || "index";
    this.storageKey = `fondasi-tutor-history-${config.storageId || pageSlug}`;

    this.clientId = GuidedMathTutor.getClientId();
    this.usage = GuidedMathTutor.cachedUsage();
    this.usageReadSerial = 0;
    this.history = this.loadHistory();
    this.isLoading = false;
    this.abortController = null;
    this.loadingTimerIds = [];

    this.init();
  }

  init() {
    if (this.inputElement) {
      this.onKeydown = (e) => {
        if (e.isComposing) return;
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          this.handleSend();
        }
      };
      this.onInput = () => this.autoResizeInput();
      this.inputElement.addEventListener("keydown", this.onKeydown);
      this.inputElement.addEventListener("input", this.onInput);
    }

    if (this.history.length > 0) {
      this.restoreConversation();
    } else {
      this.renderWelcomeMessage();
    }

    if (this.chatContainer) this.chatContainer.setAttribute('data-no-equation', '');
    this.onMathReady = () => this.typesetMath(this.chatContainer);
    this.onCancel = () => this.cancelRequest();
    document.addEventListener('fondasi-mathjax-ready', this.onMathReady);
    document.getElementById('tutor-cancel-btn')?.addEventListener('click', this.onCancel);
    this.onUsageRefresh = () => this.refreshUsage();
    this.onUsageStorage = e => {if(e.key==='itera-tutor-usage'){this.usage=GuidedMathTutor.cachedUsage();this.renderUsage();}};
    document.addEventListener('tutor-usage-refresh',this.onUsageRefresh);
    window.addEventListener?.('storage',this.onUsageStorage);
    this.renderUsage();
  }

  static getClientId() {
    if(this.clientId)return this.clientId;
    try {const stored=localStorage.getItem('itera-tutor-browser-id');if(/^[0-9a-f-]{36}$/i.test(stored||'')){this.clientId=stored;return stored;}}catch{}
    this.clientId=crypto.randomUUID();
    try {localStorage.setItem('itera-tutor-browser-id',this.clientId);}catch{}
    return this.clientId;
  }
  static cachedUsage() {
    try {const value=JSON.parse(localStorage.getItem('itera-tutor-usage'));return value&&Date.parse(value.resetAt)>Date.now()?value:null;}catch{return null;}
  }
  applyUsage(value) {
    if(!value||!Number.isInteger(value.limit)||value.limit<1||value.limit>200||!Number.isInteger(value.remaining)||value.remaining<0||value.remaining>value.limit||!Number.isFinite(Date.parse(value.resetAt)))return;
    this.usage={...value,cooldownUntil:Date.now()+Math.max(0,Math.min(15,Number(value.cooldownSeconds)||0))*1000};
    try {localStorage.setItem('itera-tutor-usage',JSON.stringify(this.usage));}catch{}
    this.renderUsage();
  }
  renderUsage() {
    const element=document.getElementById('tutor-usage');if(!element)return;
    const u=this.usage&&Date.parse(this.usage.resetAt)>Date.now()?this.usage:null;
    element.textContent=u?`Jatah gabungan browser: ${u.remaining}/${u.limit} tersisa · reset 00.00 WIB.`:'Jatah harian berlaku bersama pada ketiga bacaan · reset 00.00 WIB.';
  }
  async refreshUsage() {
    if(this.disposed||this.isLoading)return;
    const serial=++this.usageReadSerial;this.usageController?.abort();const controller=new AbortController();this.usageController=controller;
    const timer=setTimeout(()=>controller.abort(),5000);
    try {
      const response=await fetch(this.workerUrl,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({action:'usage',profile:this.profile,clientId:this.clientId})});
      const data=await response.json();if(!this.disposed&&serial===this.usageReadSerial&&response.ok)this.applyUsage(data.usage);
    }catch{}finally{clearTimeout(timer);}
  }

  autoResizeInput() {
    if (!this.inputElement) return;
    this.inputElement.style.height = "auto";
    this.inputElement.style.height = Math.min(this.inputElement.scrollHeight, 132) + "px";
  }

  loadHistory() {
    try {
      const saved = sessionStorage.getItem(this.storageKey);
      return GuidedMathTutor.cleanHistory(saved ? JSON.parse(saved) : []);
    } catch (e) {
      return [];
    }
  }

  saveHistory() {
    try {
      this.history = GuidedMathTutor.cleanHistory(this.history);
      sessionStorage.setItem(this.storageKey, JSON.stringify(this.history));
    } catch (e) {}
  }

  updateHeaderStatus(mode) {
    if (!this.subtitleElement) return;
    const statusMap = {
      question: "Membantu memahami satu langkah berikutnya",
      hint: "Menjelaskan konsep melalui contoh sederhana",
      review: "Memeriksa langkah dan alasanmu"
    };
    this.subtitleElement.textContent = statusMap[mode] || "Membantu memahami konsep, langkah demi langkah";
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
    const welcomeText = `Topik: **${this.chapterTitle}**. Tulis pertanyaanmu, atau sertakan soal dan langkah yang ingin kamu periksa. Kita mulai dari contoh sederhana.`;
    this.appendMessage("ai", welcomeText, shouldTypeset, null, "question");
  }

  static cleanHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const pairs = [];
    for (let i = 0; i + 1 < raw.length; i++) {
      const u = raw[i], m = raw[i + 1];
      if (u?.role !== 'user' || m?.role !== 'model') continue;
      const a = u.parts?.[0]?.text, b = m.parts?.[0]?.text;
      if (typeof a !== 'string' || typeof b !== 'string' || !a.trim() || !b.trim() || a.length > 2000 || b.length > 6000) continue;
      pairs.push([{role:'user',parts:[{text:a}],intent:typeof u.intent==='string'?u.intent.slice(0,80):null},{role:'model',parts:[{text:b}],mode:['question','hint','review'].includes(m.mode)?m.mode:'question'}]); i++;
    }
    const selected = []; let size = 0;
    for (const pair of pairs.slice(-4).reverse()) {
      const length = pair[0].parts[0].text.length + pair[1].parts[0].text.length;
      if (size + length > 12000) break;
      selected.unshift(...pair); size += length;
    }
    return selected;
  }

  requestReview() {
    if (this.disposed || this.isLoading) return;
    if (this.inputElement?.value.trim()) return this.handleSend(null, 'Evaluasi Jawaban');
    this.appendMessage('ai', 'Tuliskan soal dan langkah atau jawabanmu di kotak pesan. Saya belum melihat isian latihanmu, jadi kita periksa bagian yang kamu kirim.', true, null, 'hint');
    this.inputElement?.focus();
  }

  cancelRequest() {
    if (!this.isLoading) return;
    this.requestSerial++;
    this.abortController?.abort(); this.abortController = null;
    this.setLoading(false);
    this.appendMessage('error', 'Permintaan dibatalkan. Kamu dapat mengirim pertanyaan kembali.', false);
  }

  async handleSend(prefilledText = null, intentLabel = null, retry = false) {
    if (this.disposed || this.isLoading) return;
    const visibleText = String(prefilledText ?? this.inputElement?.value ?? '').trim();
    if (!visibleText) return;
    const usage=this.usage&&Date.parse(this.usage.resetAt)>Date.now()?this.usage:null;
    if(usage?.remaining===0){this.appendMessage('error','Jatah pertanyaan browser ini sudah habis. Jatah diperbarui pukul 00.00 WIB.',false);return;}
    if(usage?.cooldownUntil>Date.now()){this.appendMessage('error',`Tunggu ${Math.ceil((usage.cooldownUntil-Date.now())/1000)} detik sebelum mengirim pertanyaan berikutnya.`,false);return;}
    this.usageReadSerial=(this.usageReadSerial||0)+1;this.usageController?.abort();
    this.clientId ||= GuidedMathTutor.getClientId();
    const payloadMessage = intentLabel ? `[Fokus: ${intentLabel}] ${visibleText}` : visibleText;
    if (payloadMessage.length > 2000) {
      this.appendMessage('error', 'Pesan terlalu panjang. Ringkas menjadi paling banyak 1.900 karakter agar soal dan langkahmu terkirim utuh.', false);
      return;
    }
    if (prefilledText === null && this.inputElement) { this.inputElement.value = ''; this.autoResizeInput(); }
    if (!retry) this.appendMessage('user', visibleText, true, intentLabel);
    this.setLoading(true);
    const id = ++this.requestSerial, controller = new AbortController();
    this.abortController = controller;
    const start = performance.now(); let timedOut = false;
    const deadline = setTimeout(() => { timedOut = true; controller.abort(); }, this.timeoutMs);
    try {
      const response = await fetch(this.workerUrl, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
        body:JSON.stringify({clientId:this.clientId,profile:this.profile,chapterTitle:this.chapterTitle,chapterContext:this.chapterContext,history:GuidedMathTutor.cleanHistory(this.history),message:payloadMessage})
      });
      if (id !== this.requestSerial) return;
      let data;
      try { data = await response.json(); } catch { throw new Error('Server belum memberikan jawaban yang dapat dibaca. Silakan coba lagi.'); }
      if (id !== this.requestSerial) return;
      this.applyUsage(data?.usage);
      if (!response.ok || data?.error) throw new Error(typeof data?.error==='string'?data.error:'Layanan tutor belum dapat menjawab. Silakan coba lagi.');
      if (!['question','hint','review'].includes(data?.mode) || typeof data?.reply!=='string' || !data.reply.trim() || data.reply.length>6000) throw new Error('Jawaban belum lengkap atau formatnya belum sesuai. Silakan coba lagi.');
      const elapsed = performance.now() - start;
      this.lastMetrics = {elapsedMs:elapsed,serverTiming:response.headers.get('Server-Timing'),model:response.headers.get('X-Tutor-Model')};
      this.setLoading(false);
      this.appendMessage('ai', data.reply, true, null, data.mode);
      this.chatContainer?.lastElementChild?.setAttribute('data-response-ms', String(Math.round(elapsed)));
      this.chatContainer?.lastElementChild?.setAttribute('data-server-timing', this.lastMetrics.serverTiming || '');
      this.chatContainer?.lastElementChild?.setAttribute('data-tutor-model', this.lastMetrics.model || '');
      this.updateHeaderStatus(data.mode);
      this.history.push({role:'user',parts:[{text:payloadMessage}],intent:intentLabel},{role:'model',parts:[{text:data.reply}],mode:data.mode});
      this.history = GuidedMathTutor.cleanHistory(this.history); this.saveHistory();
    } catch (err) {
      if (id !== this.requestSerial) return;
      this.setLoading(false);
      const message = timedOut ? 'Tutor melewati batas waktu. Silakan coba lagi.' : err.name==='AbortError' ? 'Permintaan dibatalkan.' : err.message;
      this.appendMessage('error', message, false);
      const retryButton = document.createElement('button'); retryButton.type = 'button'; retryButton.className = 'tutor-retry'; retryButton.textContent = 'Coba lagi';
      retryButton.addEventListener('click', () => { if (!this.isLoading) { retryButton.remove(); this.handleSend(visibleText,intentLabel,true); } });
      this.chatContainer?.lastElementChild?.append(retryButton);
    } finally {
      clearTimeout(deadline);
      if (id === this.requestSerial) { this.setLoading(false); this.abortController = null; }
    }
  }

  appendMessage(sender, rawText, shouldTypeset = true, userIntent = null, aiMode = "question") {
    if (!this.chatContainer) return;

    const msgDiv = document.createElement("div");
    msgDiv.setAttribute("data-no-equation", "");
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

  static normalizeMath(tex) {
    // JSON may decode an unescaped TeX \b or \f as a control character.
    // Recover only recognizable commands, never infer a missing exponent.
    return String(tex)
      .replace(/\u0008(igcap|igcup|eta|ar|oldsymbol)/g, (_, tail) => '\\b' + tail + ' ')
      .replace(/\u000c(rac)(?=\s*\{)/g, () => '\\frac')
      .replace(/\\\\(?=(?:mathbb|mathcal|mathrm|mathbf|frac|sqrt|bigcap|bigcup|cap|cup|in|subseteq|forall|exists|times|neq|leq|geq)\b)/g, '\\')
      .replace(/\\(bigcap|bigcup|cap|cup)(?=[A-Z])/g, (_, command) => '\\' + command + ' ');
  }

  formatTextWithMathProtection(text) {
    const escape = text => String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const mathTokens = [];
    // Accept math accidentally enclosed in Markdown code spans. Keep actual
    // code/prose as code, and retain the exact mathematical meaning supplied.
    const input = String(text).replace(/`([^`\n]+)`/g, (match, value) => {
      const tex = GuidedMathTutor.normalizeMath(value);
      const math = /^[A-Za-z]$/.test(tex.trim()) ||
        (/^[A-Za-z0-9\\{}_^+\-−=<>≤≥∈∩∪(),.\s]+$/.test(tex) &&
         (/[0-9_^+−=<>≤≥∈∩∪]/.test(tex) || /\\(?:bigcap|bigcup|cap|cup|frac|mathbb|in|subseteq)\b/.test(tex)));
      return math ? '\\(' + tex + '\\)' : match;
    });
    const protectedText = input.replace(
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
        const display = normalizedMath.startsWith('\\[');
        const tex = GuidedMathTutor.normalizeMath(normalizedMath.slice(2,-2));
        mathTokens.push(`<span class="tutor-equation" data-tutor-tex="${escape(tex)}" data-display="${display}">${escape(normalizedMath)}</span>`);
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
      formatted = formatted.replaceAll(`@@MATH_TOKEN_${idx}@@`, () => mathExpr);
    });

    return formatted;
  }

  typesetMath(targetElement) {
    if (!targetElement) return this.mathQueue;
    this.mathQueue = this.mathQueue.catch(() => {}).then(async () => {
      if (window.MathJax?.startup?.promise) await window.MathJax.startup.promise;
      if (this.disposed || !window.MathJax?.tex2svgPromise || !targetElement.isConnected) return;
      for (const node of targetElement.querySelectorAll('[data-tutor-tex]:not([data-rendered])')) {
        if (!node.isConnected) continue;
        try {
          const output = await window.MathJax.tex2svgPromise(node.dataset.tutorTex, {display:node.dataset.display==='true'});
          if (!node.isConnected) continue;
          if (output.querySelector('[data-mjx-error]')) { node.title='Notasi belum dapat ditampilkan; baca bentuk teksnya.'; continue; }
          node.replaceChildren(output); node.dataset.rendered = 'true';
        } catch { node.title='Notasi belum dapat ditampilkan; baca bentuk teksnya.'; }
      }
      if (this.chatContainer) this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
    });
    return this.mathQueue;
  }

  setLoading(isLoading) {
    this.isLoading = isLoading;
    document.querySelectorAll('.tutor-chip,.tutor-quick-btn').forEach(button => { button.disabled = isLoading; });
    const cancel = document.getElementById('tutor-cancel-btn'); if (cancel) cancel.hidden = !isLoading;
    this.chatContainer?.setAttribute('aria-busy', String(isLoading));

    this.loadingTimerIds.forEach((id) => clearTimeout(id));
    this.loadingTimerIds = [];

    if (this.sendBtn) {
      this.sendBtn.disabled = isLoading;
      this.sendBtn.textContent = isLoading ? "…" : "Kirim";
    }
    if (this.inputElement) {
      this.inputElement.disabled = isLoading;
    }

    const existingLoader = document.getElementById("tutor-typing-indicator");
    if (existingLoader) {
      existingLoader.remove();
    }

    if (isLoading && this.chatContainer) {
      const loader = document.createElement("div");
      loader.id = "tutor-typing-indicator";
      loader.className = "tutor-msg tutor-msg-ai";
      loader.innerHTML = `<div class="tutor-bubble tutor-typing">Menunggu jawaban tutor…</div>`;
      this.chatContainer.appendChild(loader);
      this.chatContainer.scrollTop = this.chatContainer.scrollHeight;

      const bubbleEl = loader.querySelector(".tutor-typing");
      const began = performance.now();
      const tick = () => {
        if (!this.isLoading || !loader.isConnected) return;
        bubbleEl.textContent = `Menunggu jawaban tutor… ${Math.floor((performance.now()-began)/1000)} detik`;
        this.loadingTimerIds.push(setTimeout(tick, 1000));
      };
      this.loadingTimerIds.push(setTimeout(tick, 1000));
    } else if (!isLoading && this.inputElement && !this.disposed) {
      this.inputElement.focus();
    }
  }

  resetSession() {
    this.requestSerial++;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.setLoading(false);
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

  destroy() {
    this.disposed = true;
    this.usageReadSerial++;this.usageController?.abort();
    document.removeEventListener('tutor-usage-refresh',this.onUsageRefresh);
    window.removeEventListener?.('storage',this.onUsageStorage);
    this.requestSerial++;
    this.abortController?.abort();
    this.abortController = null;
    this.setLoading(false);
    if (this.onKeydown) this.inputElement?.removeEventListener('keydown', this.onKeydown);
    if (this.onInput) this.inputElement?.removeEventListener('input', this.onInput);
    if (this.onMathReady) document.removeEventListener('fondasi-mathjax-ready', this.onMathReady);
    if (this.onCancel) document.getElementById('tutor-cancel-btn')?.removeEventListener('click', this.onCancel);
  }
}

if (typeof module !== "undefined" && module.exports) module.exports = GuidedMathTutor;
