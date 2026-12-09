/* Fikir Takip — kişisel fikir, proje ve görev takibi (çevrimdışı PWA) */
(() => {
  'use strict';

  /* ================= Sabitler ================= */
  const APP_VERSION = '1.0.0';
  const STORE_KEY = 'fikirTakip.notes.v1';
  const SEED_KEY = 'fikirTakip.seeded.v1';
  const BACKUP_KEY = 'fikirTakip.lastBackup';

  const CATEGORIES = [
    { id: 'gorev',   name: 'Görev',              short: 'Görev',      icon: '✅', color: '#60A5FA' },
    { id: 'icerik',  name: 'İçerik Fikri',       short: 'İçerik',     icon: '🎬', color: '#F472B6' },
    { id: 'proje',   name: 'Proje',              short: 'Proje',      icon: '🚀', color: '#A78BFA' },
    { id: 'is',      name: 'İş / Girişim Fikri', short: 'İş/Girişim', icon: '💼', color: '#FBBF24' },
    { id: 'ogrenme', name: 'Öğrenme / Araştırma', short: 'Öğrenme',   icon: '📚', color: '#2DD4BF' },
    { id: 'taslak',  name: 'Hızlı Taslak',       short: 'Taslak',     icon: '⚡', color: '#FB923C' },
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  const STAGES = [
    { name: 'Fikir', pct: 20 },
    { name: 'Planlama', pct: 40 },
    { name: 'Yapılıyor', pct: 70 },
    { name: 'Son Kontrol', pct: 90 },
    { name: 'Tamamlandı', pct: 100 },
  ];
  const LAST = STAGES.length - 1;

  const MOTTOS = [
    'Küçük adımlar, büyük işler.',
    'Bugün bir notu bir aşama ilerletmek yeter.',
    'Fikir değerlidir; hareket onu gerçeğe çevirir.',
    'Bir şeye odaklan, şimdi başla.',
    'Mükemmel değil, tamamlanmış olsun.',
    'Dünkü fikir, bugünkü plan, yarınki sonuç.',
    'Her ilerleme sayılır.',
  ];

  const ICON = {
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M10.5 9v6l4.5-3z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };

  const CONFETTI_COLORS = ['#818CF8', '#60A5FA', '#34D399', '#F472B6', '#FBBF24', '#2DD4BF', '#F1F5F9'];

  /* ================= Yardımcılar ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const norm = s => String(s).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const vibrate = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* yok say */ } };

  const pad = n => String(n).padStart(2, '0');
  const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => isoLocal(new Date());
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoLocal(d); };
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const fmtDate = s => parseISO(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  const fmtDateLong = s => parseISO(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const daysUntil = s => Math.round((parseISO(s) - parseISO(todayISO())) / 86400000);

  function dueInfo(n) {
    if (!n.end) return null;
    if (n.stage === LAST) return { text: fmtDate(n.end), cls: '' };
    const d = daysUntil(n.end);
    if (d < 0) return { text: `${-d} gün gecikti`, cls: 'late' };
    if (d === 0) return { text: 'Bugün', cls: 'soon' };
    if (d === 1) return { text: 'Yarın', cls: 'soon' };
    if (d <= 7) return { text: `${d} gün kaldı`, cls: '' };
    return { text: fmtDate(n.end), cls: '' };
  }

  /* ================= Durum & depolama ================= */
  const state = {
    notes: [],
    q: '',
    cat: null,
    stage: null,
    currentId: null,
    editingId: null,
    formCat: 'gorev',
    formStage: 0,
  };
  const shownPct = new Map(); // kartlarda çubuğu son gösterilen değerden animasyonla doldurmak için
  let firstRender = true;

  const storageGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const storageSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

  function sanitize(n) {
    if (!n || typeof n !== 'object') return null;
    const title = String(n.title ?? '').trim().slice(0, 300);
    if (!title) return null;
    const now = Date.now();
    const stage = Math.min(LAST, Math.max(0, parseInt(n.stage, 10) || 0));
    return {
      id: typeof n.id === 'string' && n.id ? n.id.slice(0, 64) : uid(),
      title,
      detail: String(n.detail ?? '').slice(0, 20000),
      category: CAT[n.category] ? n.category : 'taslak',
      stage,
      start: DATE_RE.test(n.start) ? n.start : '',
      end: DATE_RE.test(n.end) ? n.end : '',
      createdAt: Number(n.createdAt) || now,
      updatedAt: Number(n.updatedAt) || now,
      completedAt: stage === LAST ? (Number(n.completedAt) || now) : null,
      sample: n.sample === true,
    };
  }

  function sampleNotes() {
    const now = Date.now();
    return [
      {
        id: uid(), sample: true, category: 'gorev', stage: 1,
        title: 'Haftalık market alışverişini planla',
        detail: 'Liste: sebze, meyve, kahve, deterjan.\nCumartesi sabah erken git, kalabalığa kalma.',
        start: '', end: addDays(2),
        createdAt: now - 3000, updatedAt: now - 3000, completedAt: null,
      },
      {
        id: uid(), sample: true, category: 'icerik', stage: 0,
        title: '“Sabah rutinim” kısa video serisi',
        detail: '3 bölümlük dikey video: uyanış, kahvaltı, odaklanma.\nDoğal ışıkta çek, altyazı ekle, 30 saniyeyi geçmesin.',
        start: '', end: '',
        createdAt: now - 2000, updatedAt: now - 2000, completedAt: null,
      },
      {
        id: uid(), sample: true, category: 'proje', stage: 3,
        title: 'Kişisel fikir takip uygulaması',
        detail: 'S25 Ultra için koyu temalı PWA: sesli not, aşama takibi ve yedekleme.\nSon adım: ana ekrana ekle ve test et. (İpucu: “Tamamla” butonuna dokunup kutlamayı gör!)',
        start: addDays(-5), end: addDays(3),
        createdAt: now - 1000, updatedAt: now - 1000, completedAt: null,
      },
    ];
  }

  function load() {
    const raw = storageGet(STORE_KEY);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.notes = Array.isArray(arr) ? arr.map(sanitize).filter(Boolean) : [];
      } catch {
        storageSet(STORE_KEY + '.bozuk', raw); // bozuk veriyi kaybetmemek için kenara al
        state.notes = [];
      }
    } else if (!storageGet(SEED_KEY)) {
      state.notes = sampleNotes();
      storageSet(SEED_KEY, '1');
      save();
    }
  }

  function save() {
    if (!storageSet(STORE_KEY, JSON.stringify(state.notes))) {
      toast('Kaydedilemedi: tarayıcı hafızasına erişilemiyor.');
    }
  }

  const getNote = id => state.notes.find(n => n.id === id);

  /* ================= Liste & özet ================= */
  function filtered() {
    const q = norm(state.q.trim());
    return state.notes
      .filter(n =>
        (state.cat === null || n.category === state.cat) &&
        (state.stage === null || n.stage === state.stage) &&
        (!q || norm(n.title + ' ' + n.detail).includes(q)))
      .sort((a, b) => {
        const da = a.stage === LAST, db = b.stage === LAST;
        if (da !== db) return da ? 1 : -1;
        if (!da) {
          if (a.end && b.end && a.end !== b.end) return a.end < b.end ? -1 : 1;
          if (a.end && !b.end) return -1;
          if (!a.end && b.end) return 1;
        }
        return b.updatedAt - a.updatedAt;
      });
  }

  function cardHTML(n, i) {
    const c = CAT[n.category];
    const st = STAGES[n.stage];
    const due = dueInfo(n);
    const from = shownPct.has(n.id) ? shownPct.get(n.id) : 0;
    const done = n.stage === LAST;
    const sub = n.detail.trim().split('\n')[0];
    return `<article class="card${done ? ' done' : ''}" data-id="${esc(n.id)}" style="--c:${c.color};--i:${Math.min(i, 10)}" tabindex="0" role="button" aria-label="${esc(n.title)}, ${st.name}">
      <div class="card-top">
        <span class="tag">${c.icon} ${c.name}</span>
        ${due ? `<span class="due ${due.cls}">${ICON.cal}${esc(due.text)}</span>` : ''}
      </div>
      <h3 class="card-title">${esc(n.title)}</h3>
      ${sub ? `<p class="card-sub">${esc(sub)}</p>` : ''}
      <div class="card-foot">
        <div class="bar"><div class="bar-fill" style="width:${from}%" data-to="${st.pct}"></div></div>
        <span class="pct">${done ? '✓ ' : ''}${st.name} · %${st.pct}</span>
      </div>
    </article>`;
  }

  function renderList() {
    const list = $('#list');
    const items = filtered();
    const empty = $('#empty');

    if (!items.length) {
      const hasNotes = state.notes.length > 0;
      empty.hidden = false;
      $('#emptyTitle').textContent = hasNotes ? 'Eşleşen not yok' : 'Henüz not yok';
      $('#emptyText').textContent = hasNotes
        ? 'Aramayı ya da filtreleri değiştirmeyi dene.'
        : 'Sağ alttaki + butonuna dokun ve ilk fikrini yakala.';
      $('#emptyReset').hidden = !hasNotes;
    } else {
      empty.hidden = true;
    }

    list.innerHTML = items.map(cardHTML).join('');
    list.classList.toggle('intro', firstRender && !reducedMotion);
    firstRender = false;
    items.forEach(n => shownPct.set(n.id, STAGES[n.stage].pct));

    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('.bar-fill', list).forEach(el => { el.style.width = el.dataset.to + '%'; });
    }));
  }

  function countTo(el, to, fmt = v => String(v), instant = false) {
    const from = Number(el.dataset.v || 0);
    el.dataset.v = to;
    cancelAnimationFrame(el._raf);
    if (instant || reducedMotion || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = 650;
    const step = t => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  function renderSummary() {
    const total = state.notes.length;
    const done = state.notes.filter(n => n.stage === LAST).length;
    const active = total - done;
    const avg = total ? Math.round(state.notes.reduce((s, n) => s + STAGES[n.stage].pct, 0) / total) : 0;
    const today = todayISO();
    const late = state.notes.filter(n => n.stage < LAST && n.end && n.end < today).length;

    countTo($('#statActive'), active);
    countTo($('#statDone'), done);
    countTo($('#statAvg'), avg, v => '%' + v);
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#overallFill').style.width = avg + '%'; }));

    let motto;
    if (!total) motto = 'İlk fikrini eklemek için + butonuna dokun.';
    else if (!active) motto = 'Hepsi tamam! Yeni bir fikre ne dersin? ✨';
    else if (late) motto = `${late} notun tarihi geçti — küçük bir adım yeter.`;
    else motto = MOTTOS[new Date().getDate() % MOTTOS.length];
    $('#motto').textContent = motto;
  }

  function renderHeader() {
    const h = new Date().getHours();
    $('#hello').textContent = h >= 5 && h < 12 ? 'Günaydın ☀️' : h >= 12 && h < 18 ? 'İyi günler' : h >= 18 && h < 23 ? 'İyi akşamlar' : 'İyi geceler 🌙';
    $('#today').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function chipHTML(kind, val, label, active, color) {
    return `<button type="button" class="chip${active ? ' active' : ''}" data-kind="${kind}" data-val="${val}"${color ? ` style="--c:${color}"` : ''} aria-pressed="${active}">${label}</button>`;
  }

  function renderChips() {
    $('#catChips').innerHTML =
      chipHTML('cat', '', 'Tümü', state.cat === null) +
      CATEGORIES.map(c => chipHTML('cat', c.id, `${c.icon} ${c.short}`, state.cat === c.id, c.color)).join('');
    $('#stageChips').innerHTML =
      chipHTML('stage', '', 'Tüm aşamalar', state.stage === null) +
      STAGES.map((s, i) => chipHTML('stage', String(i), `${i + 1}. ${s.name}`, state.stage === i, i === LAST ? '#34D399' : null)).join('');
  }

  function render() {
    renderSummary();
    renderList();
    if (openSheetEl === $('#sheetSettings')) renderSettings();
  }

  /* ================= Alt sayfalar ================= */
  let openSheetEl = null;
  let ignorePop = false;

  function openSheet(el) {
    if (openSheetEl === el) return;
    if (openSheetEl) {
      openSheetEl.classList.remove('open');
      openSheetEl.setAttribute('aria-hidden', 'true');
    } else {
      history.pushState({ sheet: true }, '');
      $('#backdrop').classList.add('open');
      document.body.classList.add('locked');
    }
    openSheetEl = el;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    const body = $('.sheet-body', el);
    if (body) body.scrollTop = 0;
  }

  function hideSheet() {
    if (!openSheetEl) return;
    stopMic(true);
    openSheetEl.classList.remove('open');
    openSheetEl.setAttribute('aria-hidden', 'true');
    openSheetEl = null;
    $('#backdrop').classList.remove('open');
    document.body.classList.remove('locked');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function closeSheet() {
    if (!openSheetEl) return;
    hideSheet();
    if (history.state && history.state.sheet) { ignorePop = true; history.back(); }
  }

  // Android geri tuşu açık sayfayı kapatır
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop = false; return; }
    closeDialog(false);
    hideSheet();
  });

  // Tutamaçtan aşağı sürükleyerek kapatma
  function enableDrag(sheet) {
    let y0 = null, dy = 0;
    $$('.grip, .sheet-head', sheet).forEach(h => {
      h.addEventListener('touchstart', e => {
        if (e.target.closest('button')) return;
        y0 = e.touches[0].clientY; dy = 0;
        sheet.classList.add('dragging');
      }, { passive: true });
      h.addEventListener('touchmove', e => {
        if (y0 === null) return;
        dy = Math.max(0, e.touches[0].clientY - y0);
        sheet.style.transform = `translateY(${dy}px)`;
      }, { passive: true });
      const end = () => {
        if (y0 === null) return;
        y0 = null;
        sheet.classList.remove('dragging');
        sheet.style.transform = '';
        if (dy > 90) {
          if (sheet.id === 'sheetForm' && state.editingId) openDetail(state.editingId);
          else closeSheet();
        }
      };
      h.addEventListener('touchend', end);
      h.addEventListener('touchcancel', end);
    });
  }

  /* ================= Form ================= */
  function renderFormOpts() {
    $('#fCats').innerHTML = CATEGORIES.map(c =>
      `<button type="button" class="opt${state.formCat === c.id ? ' sel' : ''}" data-cat="${c.id}" style="--c:${c.color}" aria-pressed="${state.formCat === c.id}"><span class="opt-ic">${c.icon}</span>${c.name}</button>`
    ).join('');
    $('#fStages').innerHTML = STAGES.map((s, i) =>
      `<button type="button" class="opt${state.formStage === i ? ' sel' : ''}" data-stage="${i}" style="--c:${i === LAST ? '#34D399' : '#818CF8'}" aria-pressed="${state.formStage === i}"><b>${i + 1}</b><span>${s.name}</span></button>`
    ).join('');
  }

  function clearErrors() {
    ['titleError', 'dateError'].forEach(id => { const e = $('#' + id); e.hidden = true; e.textContent = ''; });
    $$('.input.invalid').forEach(el => el.classList.remove('invalid'));
  }

  function showError(id, msg, field) {
    const e = $('#' + id);
    e.textContent = msg; e.hidden = false;
    if (field) {
      field.classList.add('invalid');
      field.classList.remove('shake'); void field.offsetWidth; field.classList.add('shake');
    }
  }

  function autoGrow(t) {
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight + 2, 260) + 'px';
  }

  function openForm(id) {
    const n = id ? getNote(id) : null;
    state.editingId = n ? n.id : null;
    $('#formTitle').textContent = n ? 'Notu düzenle' : 'Yeni not';
    $('#btnSave').textContent = n ? 'Değişiklikleri kaydet' : 'Notu ekle';
    $('#fTitle').value = n ? n.title : '';
    $('#fDetail').value = n ? n.detail : '';
    $('#fStart').value = n ? n.start : '';
    $('#fEnd').value = n ? n.end : '';
    state.formCat = n ? n.category : (state.cat || 'gorev');
    state.formStage = n ? n.stage : 0;
    renderFormOpts();
    clearErrors();
    openSheet($('#sheetForm'));
    autoGrow($('#fDetail'));
    if (!n) setTimeout(() => { if (openSheetEl === $('#sheetForm')) $('#fTitle').focus({ preventScroll: true }); }, 380);
  }

  function onSubmit(e) {
    e.preventDefault();
    stopMic();
    clearErrors();
    const titleEl = $('#fTitle');
    const title = titleEl.value.trim();
    const detail = $('#fDetail').value.trim();
    const start = $('#fStart').value;
    const end = $('#fEnd').value;

    let ok = true;
    if (!title) { showError('titleError', 'Başlık gerekli.', titleEl); ok = false; }
    if (start && end && end < start) { showError('dateError', 'Bitiş tarihi başlangıçtan önce olamaz.', $('#fEnd')); ok = false; }
    if (!ok) { if (!title) titleEl.focus(); return; }

    const now = Date.now();
    const editing = !!state.editingId;
    let n, wasDone = false;
    if (editing) {
      n = getNote(state.editingId);
      if (!n) { closeSheet(); return; }
      wasDone = n.stage === LAST;
      Object.assign(n, { title, detail, category: state.formCat, stage: state.formStage, start, end, updatedAt: now });
    } else {
      n = { id: uid(), title, detail, category: state.formCat, stage: state.formStage, start, end, createdAt: now, updatedAt: now, completedAt: null, sample: false };
      state.notes.push(n);
    }
    const justDone = n.stage === LAST && !wasDone;
    if (justDone) n.completedAt = now;
    if (n.stage < LAST) n.completedAt = null;

    save();
    render();

    if (editing) {
      openDetail(n.id);
      toast('Değişiklikler kaydedildi');
    } else {
      closeSheet();
      const visible = filtered().some(x => x.id === n.id);
      toast(visible ? 'Not eklendi ✨' : 'Not eklendi (filtre nedeniyle listede gizli)');
    }
    if (justDone) setTimeout(celebrate, 300);
  }

  /* ================= Detay ================= */
  function buildStepper() {
    $('#stepper').innerHTML =
      '<div class="track"><div class="track-fill" id="trackFill"></div></div>' +
      STAGES.map((s, i) =>
        `<button type="button" class="step" data-stage="${i}" aria-label="${i + 1}. aşama: ${s.name}"><span class="dot">${i + 1}</span><span class="step-name">${s.name}</span><span class="step-pct">%${s.pct}</span></button>`
      ).join('');
  }

  function openDetail(id) {
    state.currentId = id;
    state.editingId = null;
    renderDetail({ instant: true });
    openSheet($('#sheetDetail'));
  }

  function renderDetail({ instant = false, pop = false } = {}) {
    const n = getNote(state.currentId);
    if (!n) return;
    const c = CAT[n.category];
    const st = STAGES[n.stage];

    const tag = $('#dTag');
    tag.style.setProperty('--c', c.color);
    tag.textContent = `${c.icon} ${c.name}`;
    $('#dTitle').textContent = n.title;

    const parts = [];
    if (n.start) parts.push(`<span>${ICON.play}Başlangıç: ${fmtDateLong(n.start)}</span>`);
    if (n.end) {
      const due = dueInfo(n);
      const extra = due && due.cls ? ` · ${esc(due.text)}` : (due && /kaldı/.test(due.text) ? ` · ${esc(due.text)}` : '');
      parts.push(`<span class="${due ? due.cls : ''}">${ICON.flag}Bitiş: ${fmtDateLong(n.end)}${extra}</span>`);
    }
    if (!parts.length) parts.push(`<span>${ICON.cal}Oluşturuldu: ${new Date(n.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</span>`);
    $('#dDates').innerHTML = parts.join('');

    const stepper = $('#stepper');
    if (instant) stepper.classList.add('instant');
    stepper.classList.toggle('complete', n.stage === LAST);
    $('#trackFill').style.width = (n.stage / LAST * 100) + '%';
    $$('.step', stepper).forEach((el, i) => {
      const isDone = i < n.stage || n.stage === LAST;
      el.classList.toggle('done', i < n.stage);
      el.classList.toggle('current', i === n.stage);
      el.setAttribute('aria-current', i === n.stage ? 'step' : 'false');
      $('.dot', el).innerHTML = isDone ? ICON.check : String(i + 1);
    });
    if (instant) { void stepper.offsetWidth; requestAnimationFrame(() => stepper.classList.remove('instant')); }
    if (pop && !reducedMotion) {
      const cur = $$('.step', stepper)[n.stage];
      cur.classList.remove('pop'); void cur.offsetWidth; cur.classList.add('pop');
    }

    countTo($('#dPct'), st.pct, v => '%' + v, instant);
    $('#dStage').textContent = `${n.stage + 1}/${STAGES.length} · ${st.name}`;

    const det = $('#dDetail');
    det.textContent = n.detail || 'Detay eklenmemiş. Düzenle butonuyla ekleyebilirsin.';
    det.classList.toggle('empty-detail', !n.detail);

    const next = $('#dNext');
    next.classList.toggle('success', n.stage === LAST);
    if (n.stage === LAST) { next.disabled = true; next.textContent = 'Tamamlandı 🎉'; }
    else if (n.stage === LAST - 1) { next.disabled = false; next.textContent = 'Tamamla ✓'; }
    else { next.disabled = false; next.textContent = `İlerlet → ${STAGES[n.stage + 1].name}`; }
  }

  function setStage(id, s) {
    const n = getNote(id);
    if (!n || n.stage === s) return;
    const prev = n.stage;
    n.stage = s;
    n.updatedAt = Date.now();
    n.completedAt = s === LAST ? Date.now() : null;
    save();
    renderDetail({ pop: s > prev });
    render();
    vibrate(s > prev ? 12 : 6);
    if (s === LAST && prev < LAST) setTimeout(celebrate, 420);
  }

  function deleteNote(id) {
    const idx = state.notes.findIndex(n => n.id === id);
    if (idx < 0) return;
    const [removed] = state.notes.splice(idx, 1);
    shownPct.delete(id);
    save();
    closeSheet();
    render();
    toast(`“${trunc(removed.title, 26)}” silindi`, 'Geri al', () => {
      state.notes.splice(Math.min(idx, state.notes.length), 0, removed);
      save();
      render();
      toast('Not geri getirildi');
    });
  }

  /* ================= Kutlama ================= */
  let celebrateTimer;
  function celebrate() {
    const ov = $('#celebrate');
    const box = $('#confetti');
    const subs = ['Harika iş 👏', 'Bir tane daha bitti! 💪', 'Süpersin ✨', 'Hedefe ulaştın 🎯'];
    $('#checkSub').textContent = subs[Math.floor(Math.random() * subs.length)];
    box.innerHTML = '';
    if (!reducedMotion) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 42; i++) {
        const p = document.createElement('i');
        const ang = Math.random() * Math.PI * 2;
        const dist = 110 + Math.random() * 150;
        p.style.setProperty('--x', `${Math.cos(ang) * dist}px`);
        p.style.setProperty('--y', `${Math.sin(ang) * dist + 50}px`);
        p.style.setProperty('--r', `${Math.round(Math.random() * 720 - 360)}deg`);
        p.style.setProperty('--w', `${5 + Math.random() * 4}px`);
        p.style.setProperty('--h', `${8 + Math.random() * 7}px`);
        p.style.setProperty('--d', `${Math.round(Math.random() * 90)}ms`);
        p.style.setProperty('--col', CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
        if (i % 4 === 0) p.style.borderRadius = '50%';
        frag.appendChild(p);
      }
      box.appendChild(frag);
    }
    ov.classList.remove('show');
    void ov.offsetWidth;
    ov.classList.add('show');
    vibrate([18, 50, 28]);
    clearTimeout(celebrateTimer);
    celebrateTimer = setTimeout(() => { ov.classList.remove('show'); box.innerHTML = ''; }, 2100);
  }

  /* ================= Bildirim & onay ================= */
  let toastTimer;
  function toast(msg, actionLabel, onAction) {
    const t = $('#toast');
    const btn = $('#toastAction');
    $('#toastMsg').textContent = msg;
    btn.hidden = !actionLabel;
    btn.textContent = actionLabel || '';
    btn.onclick = actionLabel ? () => { hideToast(); onAction(); } : null;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, actionLabel ? 5500 : 2400);
  }
  function hideToast() { $('#toast').classList.remove('show'); }

  let dialogResolve = null;
  function ask({ title, msg, ok = 'Tamam', cancel = 'Vazgeç', danger = false }) {
    return new Promise(resolve => {
      dialogResolve = resolve;
      $('#dlgTitle').textContent = title;
      $('#dlgMsg').textContent = msg;
      const okBtn = $('#dlgOk');
      okBtn.textContent = ok;
      okBtn.className = 'btn ' + (danger ? 'danger-solid' : 'primary');
      $('#dlgCancel').textContent = cancel;
      const d = $('#dialog');
      d.classList.add('open');
      d.setAttribute('aria-hidden', 'false');
    });
  }
  function closeDialog(value) {
    if (!dialogResolve) return;
    const d = $('#dialog');
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    const r = dialogResolve;
    dialogResolve = null;
    r(value);
  }

  /* ================= Ayarlar, yedekleme ================= */
  function renderSettings() {
    const total = state.notes.length;
    const samples = state.notes.filter(n => n.sample).length;
    $('#setCount').textContent = `${total} not kayıtlı`;
    $('#btnDelSamples').hidden = samples === 0;
    $('#samplesDesc').textContent = `${samples} örnek not var — kendi notların etkilenmez`;
    const last = Number(storageGet(BACKUP_KEY));
    $('#lastBackup').textContent = last
      ? `Son yedek: ${new Date(last).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`
      : 'Henüz yedek alınmadı — tüm notların tek dosyada';
    $('#version').textContent = `Sürüm ${APP_VERSION}`;
  }

  function openSettings() {
    renderSettings();
    openSheet($('#sheetSettings'));
  }

  function exportJSON() {
    const data = {
      app: 'fikir-takip',
      version: 1,
      exportedAt: new Date().toISOString(),
      count: state.notes.length,
      notes: state.notes,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fikir-takip-yedek-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    storageSet(BACKUP_KEY, String(Date.now()));
    renderSettings();
    toast('Yedek indirildi (İndirilenler klasörü) ✓');
  }

  async function importFile(file) {
    try {
      const data = JSON.parse(await file.text());
      const arr = Array.isArray(data) ? data : (data && Array.isArray(data.notes) ? data.notes : null);
      if (!arr) throw new Error('format');
      const clean = arr.map(sanitize).filter(Boolean);
      if (!clean.length) { toast('Yedekte geçerli not bulunamadı.'); return; }
      const ok = await ask({
        title: 'Yedek geri yüklensin mi?',
        msg: `${clean.length} not bulundu. Aynı notlar yedekteki haliyle güncellenir, diğer notların korunur.`,
        ok: 'Geri yükle',
      });
      if (!ok) return;
      const map = new Map(state.notes.map(n => [n.id, n]));
      clean.forEach(n => map.set(n.id, n));
      state.notes = [...map.values()];
      save();
      render();
      renderSettings();
      toast(`${clean.length} not geri yüklendi ✓`);
    } catch {
      toast('Dosya okunamadı. Geçerli bir JSON yedeği seç.');
    } finally {
      $('#fileInput').value = '';
    }
  }

  async function deleteSamples() {
    const n = state.notes.filter(x => x.sample).length;
    if (!n) return;
    const ok = await ask({ title: 'Örnek notlar silinsin mi?', msg: `${n} örnek not silinecek. Kendi eklediğin notlar etkilenmez.`, ok: 'Sil', danger: true });
    if (!ok) return;
    state.notes = state.notes.filter(x => !x.sample);
    save(); render(); renderSettings();
    toast('Örnek notlar silindi');
  }

  async function deleteAll() {
    if (!state.notes.length) { toast('Silinecek not yok.'); return; }
    const ok = await ask({
      title: 'Tüm notlar silinsin mi?',
      msg: `${state.notes.length} notun tamamı kalıcı olarak silinecek. Önce yedek almanı öneririm.`,
      ok: 'Hepsini sil',
      danger: true,
    });
    if (!ok) return;
    state.notes = [];
    shownPct.clear();
    save(); render(); renderSettings();
    toast('Tüm notlar silindi');
  }

  /* ================= Sesli not (Web Speech API) ================= */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, recBtn = null, recField = null;

  function setupMic() {
    if (!SR) {
      $$('.mic').forEach(b => { b.hidden = true; });
      $$('#sheetForm .input').forEach(el => { el.style.paddingRight = '14px'; });
      $('#micHint').textContent = 'Sesli yazma bu tarayıcıda desteklenmiyor. Telefonda Chrome ile açarsan mikrofon butonu görünür.';
      return;
    }
    $('#micHint').textContent = '🎙️ Mikrofona dokun ve konuş; sustuğunda kendiliğinden durur. Devam etmek için tekrar dokun.';
  }

  function joinText(base, add) {
    add = add.trim();
    if (!add) return base;
    if (!base) return add.charAt(0).toLocaleUpperCase('tr-TR') + add.slice(1);
    return base + (/\s$/.test(base) ? '' : ' ') + add;
  }

  function startMic(btn) {
    const field = $('#' + btn.dataset.mic);
    if (rec) {
      const same = recField === field;
      stopMic();
      if (same) return;
    }
    const r = new SR();
    r.lang = 'tr-TR';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    const base = field.value.replace(/\s+$/, '');
    rec = r; recBtn = btn; recField = field;
    btn.classList.add('rec');
    btn.setAttribute('aria-pressed', 'true');
    field.classList.add('listening');

    r.onresult = e => {
      let txt = '';
      for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
      field.value = joinText(base, txt);
      if (field.tagName === 'TEXTAREA') autoGrow(field);
      if (field.id === 'fTitle' && field.value.trim()) clearErrors();
    };
    r.onerror = e => {
      const msgs = {
        'not-allowed': 'Mikrofon izni verilmedi. Tarayıcı ayarlarından izin ver.',
        'service-not-allowed': 'Sesli yazma bu tarayıcıda kullanılamıyor.',
        'network': 'Sesli yazma için internet bağlantısı gerekiyor.',
        'no-speech': 'Ses algılanmadı, tekrar dene.',
        'audio-capture': 'Mikrofona erişilemedi.',
        'language-not-supported': 'Türkçe ses tanıma bu cihazda desteklenmiyor.',
      };
      if (e.error !== 'aborted') toast(msgs[e.error] || 'Ses tanıma durdu.');
    };
    r.onend = () => { if (rec === r) cleanupMic(); };
    try {
      r.start();
      vibrate(10);
    } catch {
      cleanupMic();
      toast('Mikrofon başlatılamadı.');
    }
  }

  function cleanupMic() {
    if (recBtn) { recBtn.classList.remove('rec'); recBtn.setAttribute('aria-pressed', 'false'); }
    if (recField) recField.classList.remove('listening');
    rec = null; recBtn = null; recField = null;
  }

  function stopMic(abort = false) {
    if (!rec) return;
    const r = rec;
    cleanupMic();
    try { abort ? r.abort() : r.stop(); } catch { /* yok say */ }
  }

  /* ================= Kurulum (PWA) ================= */
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
    $('#btnInstall').hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    $('#btnInstall').hidden = true;
    toast('Uygulama ana ekrana eklendi 🎉');
  });

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => { /* çevrimdışı önbellek olmadan da çalışır */ });
      });
    }
  }

  /* ================= Olaylar ================= */
  function bindEvents() {
    $('#btnAdd').addEventListener('click', () => openForm());
    $('#btnSettings').addEventListener('click', openSettings);
    $('#backdrop').addEventListener('click', closeSheet);
    $$('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
    $('#formClose').addEventListener('click', () => {
      if (state.editingId) openDetail(state.editingId); else closeSheet();
    });

    // Arama
    const search = $('#search');
    search.addEventListener('input', () => {
      state.q = search.value;
      $('#searchClear').hidden = !search.value;
      renderList();
    });
    $('#searchClear').addEventListener('click', () => {
      search.value = ''; state.q = '';
      $('#searchClear').hidden = true;
      renderList();
      search.focus();
    });

    // Filtre çipleri
    const onChip = e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      const { kind, val } = b.dataset;
      if (kind === 'cat') state.cat = (val === '' || state.cat === val) ? null : val;
      else {
        const v = val === '' ? null : Number(val);
        state.stage = state.stage === v ? null : v;
      }
      renderChips();
      renderList();
      vibrate(5);
    };
    $('#catChips').addEventListener('click', onChip);
    $('#stageChips').addEventListener('click', onChip);
    $('#emptyReset').addEventListener('click', () => {
      state.cat = null; state.stage = null; state.q = '';
      search.value = ''; $('#searchClear').hidden = true;
      renderChips(); renderList();
    });

    // Kartlar
    const list = $('#list');
    list.addEventListener('click', e => {
      const card = e.target.closest('.card');
      if (card) openDetail(card.dataset.id);
    });
    list.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.card');
      if (card) { e.preventDefault(); openDetail(card.dataset.id); }
    });

    // Form
    $('#noteForm').addEventListener('submit', onSubmit);
    $('#fCats').addEventListener('click', e => {
      const b = e.target.closest('.opt');
      if (!b) return;
      state.formCat = b.dataset.cat;
      renderFormOpts();
    });
    $('#fStages').addEventListener('click', e => {
      const b = e.target.closest('.opt');
      if (!b) return;
      state.formStage = Number(b.dataset.stage);
      renderFormOpts();
    });
    $('#fDetail').addEventListener('input', e => autoGrow(e.target));
    $('#fTitle').addEventListener('input', () => { if ($('#fTitle').value.trim()) { $('#titleError').hidden = true; $('#fTitle').classList.remove('invalid'); } });
    $$('.mic').forEach(b => b.addEventListener('click', () => startMic(b)));

    // Detay
    $('#stepper').addEventListener('click', e => {
      const s = e.target.closest('.step');
      if (s) setStage(state.currentId, Number(s.dataset.stage));
    });
    $('#dNext').addEventListener('click', () => {
      const n = getNote(state.currentId);
      if (n && n.stage < LAST) setStage(n.id, n.stage + 1);
    });
    $('#dEdit').addEventListener('click', () => openForm(state.currentId));
    $('#dDelete').addEventListener('click', () => deleteNote(state.currentId));

    // Ayarlar
    $('#btnExport').addEventListener('click', exportJSON);
    $('#btnImport').addEventListener('click', () => $('#fileInput').click());
    $('#fileInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importFile(f); });
    $('#btnDelSamples').addEventListener('click', deleteSamples);
    $('#btnDelAll').addEventListener('click', deleteAll);
    $('#btnInstall').addEventListener('click', async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch { /* yok say */ }
      installPrompt = null;
      $('#btnInstall').hidden = true;
    });

    // Onay penceresi
    $('#dlgOk').addEventListener('click', () => closeDialog(true));
    $('#dlgCancel').addEventListener('click', () => closeDialog(false));
    $('#dialog').addEventListener('click', e => { if (e.target.id === 'dialog') closeDialog(false); });

    // Klavye (masaüstü)
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (dialogResolve) closeDialog(false);
      else if (openSheetEl) closeSheet();
    });

    // Başka sekmede değişiklik olursa
    window.addEventListener('storage', e => {
      if (e.key === STORE_KEY) { load(); render(); if (openSheetEl === $('#sheetDetail')) renderDetail({ instant: true }); }
    });

    // Gün değişince tarih etiketlerini güncelle
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { renderHeader(); renderSummary(); renderList(); }
    });

    $$('.sheet').forEach(enableDrag);
  }

  /* ================= Başlat ================= */
  function init() {
    load();
    buildStepper();
    setupMic();
    renderHeader();
    renderChips();
    render();
    bindEvents();
    registerSW();

    // Ana ekran kısayolu: "Yeni not"
    const params = new URLSearchParams(location.search);
    if (params.has('yeni')) {
      history.replaceState(null, '', location.pathname);
      openForm();
    }
  }

  init();
})();
