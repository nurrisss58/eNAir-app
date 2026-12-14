/*
 * eNAir — ИИ-ассистент (виджет).
 *
 * Логика ответа живёт на сервере: POST /api/assistant.
 * Если на сервере задан AI_API_KEY — отвечает языковая модель,
 * иначе работает встроенный движок правил. Виджет одинаковый в обоих случаях.
 */
(function () {
  'use strict';

  if (document.getElementById('enair-ai-root')) return;

  // На хостинге API на том же домене; при открытии файлов с диска — локальный Flask.
  const API_BASE = location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';

  const GREETING = 'Hello! I am the eNAir assistant. Ask about a flight and available seats, fares, baggage, miles, payment, or refunds — I will find the answer in the schedule.';
  const DEFAULT_CHIPS = [
    'How much is a flight to London?',
    'Which flights go to Dubai?',
    'What is included in Flex?'
  ];

  const style = document.createElement('style');
  style.textContent = [
    '.enair-ai{position:fixed;right:20px;bottom:20px;z-index:99980;font-family:"Geist",system-ui,sans-serif}',
    '.enair-ai-launcher{display:inline-flex;align-items:center;justify-content:center;gap:0;border:0;border-radius:999px;width:54px;height:54px;padding:0;',
    'background:linear-gradient(110deg,#06b6d4,#8b5cf6);color:#fff;font:600 14px "Geist",sans-serif;cursor:pointer;',
    'box-shadow:0 12px 34px rgba(15,23,42,.28);transition:transform .15s,filter .15s,width .22s ease,padding .22s ease;overflow:hidden}',
    '.enair-ai-icon{width:21px;height:21px;flex:0 0 21px}',
    '.enair-ai-label{display:none;white-space:nowrap}',
    '@media(hover:hover){.enair-ai-launcher:hover{width:auto;gap:9px;padding:0 20px}.enair-ai-launcher:hover .enair-ai-label{display:inline}}',
    '.enair-ai-launcher:focus-visible{width:auto;gap:9px;padding:0 20px}',
    '.enair-ai-launcher:focus-visible .enair-ai-label{display:inline}',
    '.enair-ai-launcher:hover{transform:translateY(-1px);filter:brightness(1.05)}',
    '.enair-ai-launcher:focus-visible{outline:2px solid #0f172a;outline-offset:3px}',
    '.enair-ai-dot{width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.35)}',
    '.enair-ai-panel{position:absolute;right:0;bottom:64px;width:360px;max-width:calc(100vw - 32px);height:min(520px,70vh);',
    'display:flex;flex-direction:column;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;',
    'box-shadow:0 28px 80px rgba(15,23,42,.3)}',
    // display:flex выше перебивает атрибут hidden, поэтому закрываем явно
    '.enair-ai-panel[hidden]{display:none}',
    '.enair-ai-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;',
    'background:linear-gradient(110deg,rgba(6,182,212,.12),rgba(139,92,246,.12));border-bottom:1px solid #e2e8f0}',
    '.enair-ai-title{font:700 15px "Outfit",sans-serif;color:#0f172a}',
    '.enair-ai-sub{display:block;font:400 11px "Geist",sans-serif;color:#64748b;margin-top:2px}',
    '.enair-ai-close{border:0;background:#fff;border-radius:50%;width:30px;height:30px;font-size:18px;line-height:1;color:#334155;cursor:pointer}',
    '.enair-ai-close:hover{background:#f1f5f9}',
    '.enair-ai-log{flex:1 1 auto;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;background:#f8fafc}',
    '.enair-ai-msg{max-width:85%;padding:10px 13px;border-radius:14px;font:400 13px/1.5 "Geist",sans-serif;white-space:pre-wrap;word-break:break-word}',
    '.enair-ai-msg.bot{align-self:flex-start;background:#fff;border:1px solid #e2e8f0;color:#0f172a;border-bottom-left-radius:6px}',
    '.enair-ai-msg.user{align-self:flex-end;background:#0f172a;color:#fff;border-bottom-right-radius:6px}',
    '.enair-ai-msg.pending{color:#64748b;font-style:italic}',
    '.enair-ai-note{align-self:flex-start;max-width:92%;padding:0 4px;font:400 11px "Geist",sans-serif;color:#94a3b8;line-height:1.4}',
    '.enair-ai-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;background:#f8fafc}',
    '.enair-ai-chip{border:1px solid #e2e8f0;background:#fff;border-radius:999px;padding:7px 11px;font:500 11px "Geist",sans-serif;color:#334155;cursor:pointer}',
    '.enair-ai-chip:hover{border-color:#06b6d4;color:#0e7490}',
    '.enair-ai-form{display:flex;gap:8px;padding:12px;border-top:1px solid #e2e8f0;background:#fff}',
    '.enair-ai-input{flex:1 1 auto;min-width:0;border:1px solid #cbd5e1;border-radius:11px;padding:11px 12px;font:400 13px "Geist",sans-serif;color:#0f172a}',
    '.enair-ai-input:focus{outline:2px solid rgba(6,182,212,.3);border-color:#06b6d4}',
    '.enair-ai-send{border:0;border-radius:11px;padding:0 16px;background:#0f172a;color:#fff;font:600 13px "Geist",sans-serif;cursor:pointer}',
    '.enair-ai-send:disabled{opacity:.5;cursor:default}',
    '@media(max-width:480px){.enair-ai{right:12px;bottom:12px}.enair-ai-launcher{width:50px;height:50px}.enair-ai-panel{right:0;left:auto;width:auto;min-width:min(348px,calc(100vw - 24px))}}'
  ].join('');

  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'enair-ai-root';
  root.className = 'enair-ai';

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'enair-ai-launcher';
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'enair-ai-panel');
  launcher.innerHTML = '<svg class="enair-ai-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg><span class="enair-ai-label">Ask the assistant</span>';
  launcher.setAttribute('title', 'Ask the assistant');

  const panel = document.createElement('section');
  panel.className = 'enair-ai-panel';
  panel.id = 'enair-ai-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'eNAir assistant');
  panel.hidden = true;

  const head = document.createElement('div');
  head.className = 'enair-ai-head';
  const titles = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'enair-ai-title';
  title.textContent = 'eNAir assistant';
  const sub = document.createElement('span');
  sub.className = 'enair-ai-sub';
  sub.textContent = 'Flights, fares, baggage, check-in';
  titles.append(title, sub);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'enair-ai-close';
  closeBtn.setAttribute('aria-label', 'Close the assistant');
  closeBtn.textContent = '×';
  head.append(titles, closeBtn);

  const log = document.createElement('div');
  log.className = 'enair-ai-log';
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');

  const chips = document.createElement('div');
  chips.className = 'enair-ai-chips';

  const form = document.createElement('form');
  form.className = 'enair-ai-form';
  const input = document.createElement('input');
  input.className = 'enair-ai-input';
  input.type = 'text';
  input.placeholder = 'Type your question…';
  input.setAttribute('aria-label', 'Question for the assistant');
  input.maxLength = 400;
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'enair-ai-send';
  send.textContent = 'Send';
  form.append(input, send);

  panel.append(head, log, chips, form);
  root.append(panel, launcher);
  document.body.appendChild(root);

  let started = false;
  let busy = false;
  // Последние реплики: по ним ассистент понимает продолжение разговора
  // («а сколько мест?» после вопроса про Москву).
  const history = [];

  function bubble(text, kind) {
    const node = document.createElement('div');
    node.className = 'enair-ai-msg ' + kind;
    const content = String(text || '');
    if (kind === 'bot' && content.includes('**')) {
      const parts = content.split(/(\*\*[^*]+\*\*)/g);
      parts.forEach(part => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2, -2);
          node.appendChild(strong);
        } else if (part) {
          node.appendChild(document.createTextNode(part));
        }
      });
    } else {
      node.textContent = content;
    }
    log.appendChild(node);
    log.scrollTop = log.scrollHeight;
    return node;
  }

  function renderChips(items) {
    chips.replaceChildren();
    (items && items.length ? items : DEFAULT_CHIPS).slice(0, 3).forEach(text => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'enair-ai-chip';
      chip.textContent = text;
      chip.addEventListener('click', () => {
        input.value = text;
        form.requestSubmit();
      });
      chips.appendChild(chip);
    });
  }

  function open() {
    panel.hidden = false;
    launcher.setAttribute('aria-expanded', 'true');
    if (!started) {
      started = true;
      bubble(GREETING, 'bot');
      renderChips(DEFAULT_CHIPS);
    }
    input.focus();
  }

  function close() {
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus();
  }

  launcher.addEventListener('click', () => (panel.hidden ? open() : close()));
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) close();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || busy) return;

    busy = true;
    send.disabled = true;
    input.value = '';
    bubble(message, 'user');
    const pending = bubble('Typing…', 'bot pending');

    try {
      const response = await fetch(API_BASE + '/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: message,
          history: history.slice(-8),
          page: (location.pathname.split('/').pop() || '').slice(0, 60)
        })
      });

      let data = null;
      try {
        data = await response.json();
      } catch (error) {
        data = null;
      }

      pending.remove();

      if (!response.ok || !data || !data.reply) {
        bubble('I could not get an answer. Please try again in a minute.', 'bot');
        return;
      }

      bubble(data.reply, 'bot');
      history.push({ role: 'user', content: message });
      history.push({ role: 'assistant', content: data.reply });
      if (history.length > 16) history.splice(0, history.length - 16);

      // Если модель недоступна — честно показываем, что ответил движок правил.
      if (data.ai_error) {
        const note = document.createElement('div');
        note.className = 'enair-ai-note';
        note.textContent = 'AI mode is unavailable (' + data.ai_error + '); the built-in rules engine is answering.';
        log.appendChild(note);
        log.scrollTop = log.scrollHeight;
      }

      if (Array.isArray(data.suggestions)) renderChips(data.suggestions);
    } catch (error) {
      pending.remove();
      bubble('Could not reach the server. Check your connection and try again.', 'bot');
    } finally {
      busy = false;
      send.disabled = false;
      input.focus();
    }
  });
})();
