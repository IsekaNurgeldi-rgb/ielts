/* BANDROOM client script. No third-party code or analytics. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function api(method, url, body) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-br': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); });
  }
  window.BR = { api: api };

  // Logout: clear any local drafts first.
  $$('form[action="/logout"]').forEach(function (f) {
    f.addEventListener('submit', function () { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('br_') === 0) localStorage.removeItem(k); }); });
  });
  $$('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { if (!confirm(f.getAttribute('data-confirm'))) e.preventDefault(); });
  });

  // Generic JSON forms.
  $$('form[data-api]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button[type=submit],button:not([type])', f); if (btn) btn.disabled = true;
      var data = {};
      $$('input,select,textarea', f).forEach(function (el) {
        if (!el.name) return;
        if (el.type === 'checkbox') data[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) data[el.name] = el.value; }
        else if (el.value !== '') data[el.name] = el.value;
      });
      var msg = $('[data-msg]', f);
      api('POST', f.getAttribute('data-api'), data).then(function (j) {
        if (btn) btn.disabled = false;
        if (j.ok) {
          if (f.getAttribute('data-redirect')) { location.href = f.getAttribute('data-redirect').replace(':id', j.id || ''); return; }
          if (msg) { msg.className = 'notice'; msg.textContent = j.message || 'Готово.'; }
          if (f.hasAttribute('data-reset')) f.reset();
        } else if (msg) { msg.className = 'alert'; msg.textContent = j.error || 'Ошибка. Попробуйте ещё раз.'; }
      }).catch(function () { if (btn) btn.disabled = false; if (msg) { msg.className = 'alert'; msg.textContent = 'Нет соединения. Попробуйте ещё раз.'; } });
    });
  });

  // ---------- Activation: token lives in the URL fragment; nothing happens on page load. ----------
  var act = $('#activate');
  if (act) {
    var m = /(?:^|[#&])t=([A-Za-z0-9_-]{20,})/.exec(location.hash);
    var token = m ? m[1] : sessionStorage.getItem('br_act');
    if (m) { sessionStorage.setItem('br_act', m[1]); history.replaceState(null, '', location.pathname); }
    var st = $('#act-state');
    if (!token) { st.textContent = 'Ссылка неполная. Откройте ссылку из сообщения целиком или запросите восстановление доступа.'; st.className = 'alert'; }
    else api('POST', '/api/activate/inspect', { token: token }).then(function (j) {
      var map = { VALID: '', USED: 'Эта ссылка уже использована.', EXPIRED: 'Срок действия ссылки истёк.', INVALID: 'Ссылка недействительна.' };
      if (j.state !== 'VALID') { st.textContent = map[j.state] || 'Ошибка.'; st.className = 'alert'; sessionStorage.removeItem('br_act'); return; }
      st.textContent = ''; $('#act-form').hidden = false;
    });
    var af = $('#act-form');
    if (af) af.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('button', af); b.disabled = true;
      api('POST', '/api/activate', { token: token, contact: $('#act-contact').value }).then(function (j) {
        if (j.ok) { sessionStorage.removeItem('br_act'); location.replace('/dashboard'); }
        else { b.disabled = false; st.textContent = j.error; st.className = 'alert'; }
      });
    });
  }

  // ---------- Exam engine with resilient autosave ----------
  var ex = $('#exam');
  if (ex) examEngine(ex.getAttribute('data-attempt'));

  function examEngine(id) {
    var KEY = 'br_draft_' + id, SEQ = 'br_seq_' + id;
    var state = { version: 0, server: {}, offset: 0, deadline: 0, saving: false, done: false, backoff: 1000 };
    var pending = JSON.parse(localStorage.getItem(KEY) || '{}');
    var statusEl = $('#save-status'), timerEl = $('#timer');
    function setStatus(s, cls) { statusEl.textContent = s; statusEl.className = 'pill ' + (cls || ''); }
    function nextSeq() { var n = Math.max(Number(localStorage.getItem(SEQ) || 0) + 1, Date.now()); localStorage.setItem(SEQ, String(n)); return n; }
    function persist() { localStorage.setItem(KEY, JSON.stringify(pending)); }

    api('GET', '/api/attempts/' + id).then(function (j) {
      if (j.__status !== 200) { ex.innerHTML = '<p class="alert">' + esc(j.error || 'Ошибка загрузки') + '</p>'; return; }
      if (j.status !== 'IN_PROGRESS') { location.replace('/results/' + id); return; }
      state.version = j.version; state.server = j.answers; state.offset = j.serverNow - Date.now(); state.deadline = j.deadlineAt;
      render(j.exam);
      tick(); setInterval(tick, 1000);
      if (Object.keys(pending).length) flush(); else setStatus('Saved', 'ok');
    }).catch(function () { setStatus('Offline', 'bad'); ex.innerHTML = '<p class="alert">Нет соединения. Обновите страницу, когда интернет восстановится — ответы сохранены.</p>'; });

    function value(qid) { return pending[qid] ? pending[qid].v : (state.server[qid] ? state.server[qid].v : ''); }
    function render(exam) {
      var h = '';
      exam.sections.forEach(function (s) {
        h += '<section class="card" aria-labelledby="h-' + s.id + '"><h2 id="h-' + s.id + '">' + esc(s.title) + '</h2><p class="muted">' + esc(s.instructions) + '</p>';
        if (s.script) h += '<p><button type="button" class="secondary" id="play">▶ Прослушать (один раз)</button> <span class="muted" id="play-note"></span></p>';
        if (s.passage) h += '<div class="card passage" tabindex="0">' + esc(s.passage) + '</div>';
        (s.questions || []).forEach(function (q) {
          h += '<div class="q"><label for="a-' + q.id + '">' + esc(q.id + '. ' + q.prompt) + '</label>';
          if (q.options) { h += '<div class="opts" role="radiogroup">'; q.options.forEach(function (o) { var v = /^[A-D]\. /.test(o) ? o[0] : o; h += '<label><input type="radio" name="' + q.id + '" value="' + esc(v) + '"' + (value(q.id) === v ? ' checked' : '') + '> ' + esc(o) + '</label>'; }); h += '</div>'; }
          else h += '<input id="a-' + q.id + '" name="' + q.id + '" autocomplete="off" value="' + esc(value(q.id)) + '">';
          h += '</div>';
        });
        (s.tasks || []).forEach(function (t) {
          h += '<div class="q"><label for="a-' + t.id + '">' + esc(t.id) + '</label><p class="pre">' + esc(t.prompt) + '</p><textarea id="a-' + t.id + '" name="' + t.id + '">' + esc(value(t.id)) + '</textarea><p class="muted"><span data-wc="' + t.id + '">0</span> слов' + (t.minWords ? ' (минимум ' + t.minWords + ')' : '') + '</p></div>';
        });
        h += '</section>';
        if (s.script) state.script = s.script;
      });
      h += '<div class="card"><button type="button" id="submit">Завершить и отправить</button> <span class="muted">После отправки ответы изменить нельзя.</span></div>';
      ex.innerHTML = h;
      $$('input,textarea', ex).forEach(function (el) {
        var ev = el.type === 'radio' ? 'change' : 'input';
        el.addEventListener(ev, function () { pending[el.name] = { v: el.value, seq: nextSeq() }; persist(); wc(el); schedule(); });
        wc(el);
      });
      var play = $('#play');
      if (play) {
        var playedKey = 'br_played_' + id;
        if (localStorage.getItem(playedKey)) { play.disabled = true; $('#play-note').textContent = 'Запись уже прослушана.'; }
        play.addEventListener('click', function () {
          if (!('speechSynthesis' in window)) { $('#play-note').textContent = 'Ваш браузер не поддерживает озвучку. Обратитесь в поддержку.'; return; }
          play.disabled = true; localStorage.setItem(playedKey, '1');
          var u = new SpeechSynthesisUtterance(state.script); u.lang = 'en-GB'; u.rate = 0.95; speechSynthesis.speak(u);
          $('#play-note').textContent = 'Идёт воспроизведение…';
          u.onend = function () { $('#play-note').textContent = 'Воспроизведение завершено.'; };
        });
      }
      $('#submit').addEventListener('click', submitAttempt);
    }
    function wc(el) { var o = $('[data-wc="' + el.name + '"]'); if (o) o.textContent = (el.value.trim().match(/\S+/g) || []).length; }
    var timer = null;
    function schedule() { setStatus('Saving…'); clearTimeout(timer); timer = setTimeout(flush, 800); }
    function flush() {
      if (state.saving || state.done) return;
      var keys = Object.keys(pending); if (!keys.length) { setStatus('Saved', 'ok'); return Promise.resolve(); }
      if (!navigator.onLine) { setStatus('Offline — ответы сохранены на устройстве', 'bad'); return; }
      state.saving = true; setStatus('Saving…');
      var sent = {}; keys.forEach(function (k) { sent[k] = pending[k]; });
      return api('PUT', '/api/attempts/' + id + '/answers', sent).then(function (j) {
        state.saving = false;
        if (j.__status === 200) {
          state.version = j.version; state.server = j.answers; state.backoff = 1000;
          keys.forEach(function (k) { if (pending[k] && pending[k].seq <= sent[k].seq) delete pending[k]; });
          persist();
          if (Object.keys(pending).length) schedule(); else setStatus('Saved', 'ok');
        } else if (j.__status === 410 || j.__status === 409 && j.code === 'NOT_IN_PROGRESS') { cleanup(); location.replace('/results/' + id); }
        else if (j.__status === 409) { setStatus('Conflict detected — синхронизация…', 'bad'); setTimeout(flush, 500); }
        else if (j.__status === 401) { setStatus('Сессия завершена', 'bad'); ex.insertAdjacentHTML('afterbegin', '<p class="alert">Сессия завершена (вход выполнен в другом браузере или доступ отозван). Ответы сохранены на устройстве и на сервере до последнего успешного сохранения. <a href="/recover">Восстановить доступ</a></p>'); state.done = true; }
        else retry();
      }).catch(function () { state.saving = false; retry(); });
    }
    function retry() { setStatus('Reconnecting…', 'bad'); state.backoff = Math.min(state.backoff * 2, 30000); setTimeout(flush, state.backoff); }
    window.addEventListener('online', function () { setStatus('Reconnecting…'); flush(); });
    window.addEventListener('offline', function () { setStatus('Offline — ответы сохранены на устройстве', 'bad'); });
    function tick() {
      var left = state.deadline - (Date.now() + state.offset);
      if (left <= 0) { timerEl.textContent = 'Время вышло'; if (!state.done) submitAttempt(true); return; }
      var m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      timerEl.textContent = 'Осталось ' + m + ':' + (s < 10 ? '0' : '') + s;
    }
    function submitAttempt(auto) {
      if (state.submitting || state.done) return;
      if (auto !== true && !confirm('Отправить ответы? После отправки изменить их нельзя.')) return;
      state.submitting = true; var b = $('#submit'); if (b) b.disabled = true; setStatus('Отправка…');
      clearTimeout(timer);
      var waitIdle = function (n) { return state.saving && n > 0 ? new Promise(function (r) { setTimeout(r, 200); }).then(function () { return waitIdle(n - 1); }) : Promise.resolve(); };
      waitIdle(50).then(function () { return Object.keys(pending).length ? flush() : null; })
        .then(function () { return api('POST', '/api/attempts/' + id + '/submit'); })
        .then(function (j) {
          if (j.__status === 200 || j.__status === 409) { state.done = true; cleanup(); location.replace('/results/' + id); }
          else { state.submitting = false; if (b) b.disabled = false; setStatus(j.error || 'Ошибка отправки — повторите', 'bad'); }
        }).catch(function () { state.submitting = false; if (b) b.disabled = false; setStatus('Offline — повторите отправку при подключении', 'bad'); });
    }
    function cleanup() { localStorage.removeItem(KEY); localStorage.removeItem(SEQ); localStorage.removeItem('br_played_' + id); }
  }

  // ---------- Lesson practice ----------
  $$('form[data-item]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var el = $('input:checked', f) || $('input[type=text]', f); if (!el || !el.value) return;
      api('POST', f.getAttribute('data-item'), { answer: el.value }).then(function (j) {
        var o = $('[data-msg]', f);
        if (j.error) { o.className = 'alert'; o.textContent = j.error; return; }
        o.className = j.correct ? 'notice' : 'alert';
        o.textContent = (j.correct ? '✓ Верно. ' : '✗ Неверно. Правильный ответ: ' + j.answer + '. ') + j.explain;
      });
    });
  });
  $$('[data-hint]').forEach(function (b) { b.addEventListener('click', function () { b.nextElementSibling.hidden = false; b.hidden = true; }); });
  var cq = $('form[data-check]');
  if (cq) cq.addEventListener('submit', function (e) {
    e.preventDefault();
    var answers = {}; $$('input:checked,input[type=text]', cq).forEach(function (i) { answers[i.name] = i.value; });
    var b = $('button', cq); b.disabled = true;
    api('POST', cq.getAttribute('data-check'), { answers: answers }).then(function (j) {
      b.disabled = false; var o = $('[data-msg]', cq);
      if (j.error) { o.className = 'alert'; o.textContent = j.error; return; }
      o.className = j.passed ? 'notice' : 'alert';
      o.innerHTML = '<strong>' + Math.round(j.score * 100) + '% — ' + (j.passed ? 'урок пройден' : 'нужно ≥ 70%, повторите теорию и попробуйте снова') + '</strong><ul>' +
        j.items.map(function (i) { return '<li>' + (i.correct ? '✓' : '✗ (' + esc(i.answer) + ')') + ' ' + esc(i.explain) + '</li>'; }).join('') + '</ul><p>' + esc(j.next) + '</p>';
    });
  });

  // ---------- AI tutor ----------
  var tf = $('#tutor-form');
  if (tf) tf.addEventListener('submit', function (e) {
    e.preventDefault();
    var ta = $('textarea', tf), b = $('button', tf), log = $('#chat');
    var text = ta.value.trim(); if (!text) return;
    b.disabled = true;
    log.insertAdjacentHTML('beforeend', '<div class="msg user">' + esc(text) + '</div>');
    api('POST', '/api/tutor', { message: text }).then(function (j) {
      b.disabled = false;
      if (j.reply) { ta.value = ''; log.insertAdjacentHTML('beforeend', '<div class="msg assistant">' + esc(j.reply) + '</div>'); }
      else log.insertAdjacentHTML('beforeend', '<div class="alert">' + esc(j.error || 'Ошибка') + '</div>');
      log.scrollTop = log.scrollHeight;
    }).catch(function () { b.disabled = false; log.insertAdjacentHTML('beforeend', '<div class="alert">Нет соединения.</div>'); });
  });

  // Local-time rendering of UTC timestamps.
  $$('time[data-ts]').forEach(function (t) { var d = new Date(Number(t.getAttribute('data-ts'))); t.textContent = d.toLocaleString(); t.setAttribute('datetime', d.toISOString()); });
})();
