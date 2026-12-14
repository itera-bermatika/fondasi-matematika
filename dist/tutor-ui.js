/* One interface for every reading. No API request is sent when the panel opens. */
(() => {
  'use strict';
  function start() {
    const configNode = document.getElementById('foundation-tutor-config');
    const root = document.getElementById('foundation-tutor-root');
    if (!configNode || !root || root.dataset.initialized) return;
    let config;
    try { config = JSON.parse(configNode.textContent); }
    catch { return; }
    if (typeof GuidedMathTutor !== 'function') return;
    root.dataset.initialized = 'true';
    root.innerHTML = `
      <button id="tutor-toggle-btn" class="tutor-fab" type="button" aria-expanded="false" aria-controls="tutor-drawer"><span class="tutor-fab-dot" aria-hidden="true"></span><span>Tanya AI Tutor</span></button>
      <div id="tutor-drawer" class="tutor-drawer is-hidden" role="region" aria-label="Tutor AI Fondasi" aria-hidden="true" inert>
        <div class="tutor-drawer-head"><div><span class="tutor-drawer-title">Tutor Fondasi</span><span id="tutor-topic-title" class="tutor-topic-title"></span><span class="tutor-drawer-sub">Membantu memahami konsep, langkah demi langkah</span></div><div class="tutor-head-actions"><button id="tutor-reset-btn" class="tutor-icon-btn" type="button" title="Mulai ulang diskusi">Reset</button><button id="tutor-close-btn" class="tutor-icon-btn" type="button" aria-label="Tutup panel tutor">✕</button></div></div>
        <div id="tutor-topic-picker" class="tutor-topic-picker" hidden><label for="tutor-topic-select">Bab untuk tutor</label><select id="tutor-topic-select"></select></div>
        <div id="chat-messages" class="tutor-messages" data-no-equation role="log" aria-live="polite"></div>
        <div class="tutor-chips"><button class="tutor-chip" type="button" data-tutor-action="hint">Petunjuk Konsep</button><button class="tutor-chip" type="button" data-tutor-action="example">Contoh Sederhana</button><button class="tutor-chip" type="button" data-tutor-action="practice">Pertanyaan Uji</button><button class="tutor-chip" type="button" data-tutor-action="review">Cek Langkah</button></div>
        <p id="tutor-usage" class="tutor-usage" role="status"></p>
        <p class="tutor-note">Tutor AI bisa keliru. Periksa kembali alasan dan hasilnya.</p>
        <form class="tutor-form"><textarea id="chat-input" maxlength="1900" rows="2" aria-label="Pertanyaan atau langkah untuk Tutor AI" placeholder="Tulis pertanyaan atau langkah pengerjaanmu…"></textarea><button id="tutor-cancel-btn" type="button" hidden>Batalkan</button><button id="chat-send-btn" type="submit">Kirim</button></form>
      </div>`;
    const $ = selector => root.querySelector(selector);
    const input = $('#chat-input'), toggle = $('#tutor-toggle-btn'), drawer = $('#tutor-drawer');
    const select = $('#tutor-topic-select');
    const topics = config.topics || [config.topic];
    let tutor, current, desiredOpen = window.matchMedia('(min-width:1280px)').matches;
    const drafts = new Map();
    function active() {
      if (!config.readingOnly) return true;
      return !document.getElementById('reader')?.hidden;
    }
    function setOpen(open, focus = false) {
      const visible = open && active();
      drawer.classList.toggle('is-hidden', !visible);
      drawer.inert = !visible;
      drawer.setAttribute('aria-hidden', String(!visible));
      toggle.setAttribute('aria-expanded', String(visible));
      document.body.classList.toggle('tutor-open', visible);
      if(visible)document.dispatchEvent(new Event('tutor-usage-refresh'));
      if (focus) (visible ? input : toggle).focus();
    }
    function switchTopic(topic) {
      if (!topic || current?.id === topic.id) return;
      if (tutor) { drafts.set(current.id, input.value); tutor.destroy(); }
      current = topic;
      $('#chat-messages').replaceChildren();
      input.value = drafts.get(topic.id) || '';
      $('#tutor-topic-title').textContent = topic.title;
      root.dataset.topicId = topic.id;
      root.dataset.topicTitle = topic.title;
      select.value = topic.id;
      tutor = new GuidedMathTutor({workerUrl:config.workerUrl, profile:config.profile, chapterTitle:topic.title, chapterContext:topic.context, storageId:topic.storageId});
      tutor.autoResizeInput();
    }
    function topicAtHash() {
      if (!config.topics) return topics[0];
      let id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { return null; }
      const section = document.getElementById(id)?.closest('[data-chapter]');
      return topics.find(t => t.id === 'bab-' + section?.dataset.chapter);
    }
    function route() {
      const topic = topicAtHash();
      if (topic) switchTopic(topic);
      root.hidden = !active();
      setOpen(desiredOpen);
    }
    if (config.topics) {
      $('#tutor-topic-picker').hidden = false;
      for (const topic of topics) { const option=document.createElement('option'); option.value=topic.id; option.textContent=topic.title; select.append(option); }
      select.addEventListener('change', () => switchTopic(topics.find(t => t.id === select.value)));
    }
    switchTopic(topicAtHash() || topics[0]);
    toggle.addEventListener('click', () => { desiredOpen = drawer.classList.contains('is-hidden'); setOpen(desiredOpen, true); });
    $('#tutor-close-btn').addEventListener('click', () => { desiredOpen = false; setOpen(false, true); });
    $('#tutor-reset-btn').addEventListener('click', () => tutor.resetSession());
    root.querySelector('form').addEventListener('submit', event => { event.preventDefault(); tutor.handleSend(); });
    root.querySelectorAll('[data-tutor-action]').forEach(button => button.addEventListener('click', () => {
      const action = button.dataset.tutorAction;
      if (action === 'review') { tutor.requestReview(); return; }
      const prompts = {hint:'Jelaskan satu gagasan utama pada bahasan ini melalui petunjuk yang sederhana.',example:'Berikan satu contoh dengan bilangan atau situasi sederhana, lalu jelaskan alasan setiap langkah.',practice:'Beri satu pertanyaan latihan kecil pada bahasan ini. Tunggu jawaban saya sebelum membahasnya.'};
      const labels = {hint:'Petunjuk Konsep',example:'Contoh Sederhana',practice:'Latihan Bertahap'};
      tutor.handleSend(prompts[action], labels[action]);
    }));
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !drawer.inert) { desiredOpen=false; setOpen(false, true); } });
    window.addEventListener('hashchange', route);
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
