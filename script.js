/* =========================================================
   Vértice Barbershop — interações da landing page
   ========================================================= */
(() => {
  'use strict';

  /* ---------- CONFIGURAÇÃO (troque aqui pelos dados reais) ---------- */
  const CONFIG = {
    whatsapp: '5511999999999',   // DDI + DDD + número, só dígitos
    brand: 'Vértice Barbershop',
    daysAhead: 21,               // quantos dias à frente aparecem no agendamento
    slotStep: 30,                // intervalo entre horários, em minutos
    leadTimeMin: 30              // antecedência mínima para agendar no mesmo dia
  };

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, '0');
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const fromMin = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  const brl = (n) => `R$ ${Number(n).toLocaleString('pt-BR')}`;
  const waLink = (text) =>
    `https://wa.me/${CONFIG.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

  /* ---------- Horários de funcionamento (lidos da tabela do HTML) ---------- */
  const schedule = {}; // { 0..6: {open, close} | null }
  $$('#hours-table tr').forEach((row) => {
    const days = row.dataset.days.split(',').map(Number);
    const m = row.cells[1].textContent.match(/(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/);
    days.forEach((d) => { schedule[d] = m ? { open: toMin(m[1]), close: toMin(m[2]) } : null; });
  });

  /* ---------- Links de WhatsApp ---------- */
  $$('[data-whatsapp]').forEach((a) => {
    a.href = waLink(a.dataset.waText || '');
  });

  /* ---------- Ano no rodapé ---------- */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Cabeçalho e menu mobile ---------- */
  const header = $('.site-header');
  const toggle = $('.nav-toggle');
  const nav = $('#menu');

  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const setMenu = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    nav.classList.toggle('is-open', open);
    header.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  window.matchMedia('(min-width: 900px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

  /* ---------- Link ativo no menu conforme a rolagem ---------- */
  const links = $$('.nav__link');
  const targets = links.map((l) => $(l.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((l) => l.classList.toggle('is-active', l.getAttribute('href') === `#${entry.target.id}`));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    targets.forEach((t) => spy.observe(t));
  }

  /* ---------- Iluminação sutil que acompanha o cursor ---------- */
  $$('.spot').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Status "aberto agora" e dia atual na tabela ---------- */
  const now = new Date();
  $$('#hours-table tr').forEach((row) => {
    if (row.dataset.days.split(',').map(Number).includes(now.getDay())) row.classList.add('is-today');
  });

  const statusEl = $('[data-open-status]');
  if (statusEl) {
    const today = schedule[now.getDay()];
    const minutes = now.getHours() * 60 + now.getMinutes();
    let text; let closed = false;
    if (today && minutes >= today.open && minutes < today.close) {
      text = `Aberto agora, fechamos às ${fromMin(today.close)}`;
    } else {
      closed = true;
      let next = null;
      for (let i = 0; i < 8 && !next; i += 1) {
        const d = new Date(now); d.setDate(now.getDate() + i);
        const s = schedule[d.getDay()];
        if (s && !(i === 0 && minutes >= s.close) && !(i === 0 && minutes >= s.open)) next = { d, s, i };
      }
      if (next) {
        const when = next.i === 0 ? 'hoje' : next.i === 1 ? 'amanhã'
          : next.d.toLocaleDateString('pt-BR', { weekday: 'long' });
        text = `Fechado agora, abrimos ${when} às ${fromMin(next.s.open)}`;
      } else {
        text = 'Fechado agora';
      }
    }
    statusEl.textContent = text;
    statusEl.classList.toggle('is-closed', closed);
    statusEl.hidden = false;
  }

  /* =========================================================
     AGENDAMENTO ONLINE
     ========================================================= */
  const form = $('#booking-form');
  if (!form) return;

  const services = $$('.card[data-service]').map((c) => ({
    id: c.dataset.service,
    name: c.dataset.name,
    price: Number(c.dataset.price),
    duration: Number(c.dataset.duration)
  }));

  const state = { service: null, barber: 'Sem preferência', date: null, time: null };

  const els = {
    services: $('#service-options'),
    days: $('#day-options'),
    slots: $('#slot-options'),
    slotsHint: $('#slots-hint'),
    name: $('#f-name'),
    phone: $('#f-phone'),
    sService: $('#s-service'), sBarber: $('#s-barber'), sDate: $('#s-date'),
    sTime: $('#s-time'), sDuration: $('#s-duration'), sPrice: $('#s-price'),
    errors: {
      service: $('#err-service'), date: $('#err-date'), time: $('#err-time'),
      name: $('#err-name'), phone: $('#err-phone')
    }
  };

  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtLong = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const fmtShort = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  /* Serviços (gerados a partir dos cards, para manter uma única fonte de dados) */
  services.forEach((s) => {
    const label = document.createElement('label');
    label.className = 'choice';
    label.innerHTML =
      `<input type="radio" name="service" value="${s.id}">` +
      `<span class="choice__body">` +
      `<span><span class="choice__name">${s.name}</span><br><span class="choice__hint">${s.duration} min</span></span>` +
      `<span class="choice__price">${brl(s.price)}</span></span>`;
    els.services.appendChild(label);
  });

  /* Horários disponíveis para uma data e duração */
  const slotsFor = (date, duration) => {
    const day = schedule[date.getDay()];
    if (!day) return [];
    const list = [];
    const isToday = dateKey(date) === dateKey(new Date());
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes() + CONFIG.leadTimeMin;
    for (let t = day.open; t + duration <= day.close; t += CONFIG.slotStep) {
      if (isToday && t < nowMin) continue;
      list.push(t);
    }
    return list;
  };

  /* Datas (somente dias em que a barbearia abre e que ainda têm horários) */
  const renderDays = () => {
    els.days.innerHTML = '';
    const duration = state.service ? state.service.duration : CONFIG.slotStep;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 0; i < CONFIG.daysAhead; i += 1) {
      const d = new Date(today); d.setDate(today.getDate() + i);
      if (!slotsFor(d, duration).length) continue;
      const key = dateKey(d);
      const wd = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      const mo = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      const label = document.createElement('label');
      label.className = 'day';
      label.innerHTML =
        `<input type="radio" name="date" value="${key}"${state.date && dateKey(state.date) === key ? ' checked' : ''}>` +
        `<span class="day__body"><span class="day__wd">${wd}</span><span class="day__num">${pad(d.getDate())}</span><span class="day__mo">${mo}</span></span>`;
      label._date = d;
      els.days.appendChild(label);
    }
    // se a data escolhida deixou de ter horários, limpa a seleção
    if (state.date && !$('input:checked', els.days)) { state.date = null; state.time = null; }
  };

  const renderSlots = () => {
    els.slots.innerHTML = '';
    if (!state.date) {
      els.slotsHint.hidden = false;
      els.slotsHint.textContent = 'Escolha uma data para ver os horários.';
      return;
    }
    const duration = state.service ? state.service.duration : CONFIG.slotStep;
    const list = slotsFor(state.date, duration);
    els.slotsHint.hidden = list.length > 0;
    if (!list.length) els.slotsHint.textContent = 'Sem horários nesta data. Escolha outro dia.';
    if (state.time && !list.includes(toMin(state.time))) state.time = null;
    list.forEach((t) => {
      const hhmm = fromMin(t);
      const label = document.createElement('label');
      label.className = 'slot';
      label.innerHTML =
        `<input type="radio" name="time" value="${hhmm}"${state.time === hhmm ? ' checked' : ''}><span>${hhmm}</span>`;
      els.slots.appendChild(label);
    });
  };

  const renderSummary = () => {
    const s = state.service;
    els.sService.textContent = s ? s.name : 'Selecione';
    els.sBarber.textContent = state.barber;
    els.sDate.textContent = state.date ? fmtShort(state.date) : 'Selecione';
    els.sTime.textContent = state.time || 'Selecione';
    els.sDuration.textContent = s ? `${s.duration} min` : '-';
    els.sPrice.textContent = s ? brl(s.price) : '-';
  };

  const clearError = (key) => {
    els.errors[key].textContent = '';
    const input = { name: els.name, phone: els.phone }[key];
    if (input) input.removeAttribute('aria-invalid');
  };

  const selectService = (id) => {
    const s = services.find((x) => x.id === id);
    if (!s) return;
    state.service = s;
    const radio = $(`input[name="service"][value="${id}"]`, els.services);
    if (radio) radio.checked = true;
    clearError('service');
    renderDays();
    renderSlots();
    renderSummary();
  };

  /* Eventos do formulário */
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'service') {
      selectService(t.value);
    } else if (t.name === 'barber') {
      state.barber = t.value;
      renderSummary();
    } else if (t.name === 'date') {
      state.date = t.closest('.day')._date;
      state.time = null;
      clearError('date');
      renderSlots();
      renderSummary();
    } else if (t.name === 'time') {
      state.time = t.value;
      clearError('time');
      renderSummary();
    }
  });

  /* Botões "Agendar este serviço" dos cards */
  $$('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => selectService(btn.dataset.pick));
  });

  /* Máscara do WhatsApp: (11) 99999-9999 */
  els.phone.addEventListener('input', () => {
    const d = els.phone.value.replace(/\D/g, '').slice(0, 11);
    let out = d;
    if (d.length > 2) out = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length > 7) out = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    els.phone.value = out;
    clearError('phone');
  });
  els.name.addEventListener('input', () => clearError('name'));

  /* Envio: valida e abre o WhatsApp com a mensagem formatada */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const digits = els.phone.value.replace(/\D/g, '');
    const problems = [];

    if (!state.service) problems.push(['service', 'Escolha um serviço.', $('input[name="service"]', els.services)]);
    if (!state.date) problems.push(['date', 'Escolha uma data.', $('input[name="date"]', els.days)]);
    else if (!state.time) problems.push(['time', 'Escolha um horário.', $('input[name="time"]', els.slots)]);
    if (els.name.value.trim().length < 2) problems.push(['name', 'Informe seu nome.', els.name]);
    if (!/^[1-9]{2}9?\d{8}$/.test(digits)) problems.push(['phone', 'Informe um WhatsApp válido, com DDD.', els.phone]);

    Object.keys(els.errors).forEach(clearError);
    problems.forEach(([key, msg, el]) => {
      els.errors[key].textContent = msg;
      if (key === 'name' || key === 'phone') el.setAttribute('aria-invalid', 'true');
    });
    if (problems.length) {
      const first = problems[0][2];
      (first || form).scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (first && typeof first.focus === 'function') first.focus({ preventScroll: true });
      return;
    }

    const s = state.service;
    const message = [
      `Olá, ${CONFIG.brand}! Gostaria de agendar um horário:`,
      '',
      `*Serviço:* ${s.name} (${brl(s.price)} · ${s.duration} min)`,
      `*Barbeiro:* ${state.barber}`,
      `*Data:* ${fmtLong(state.date)}`,
      `*Horário:* ${state.time}`,
      `*Nome:* ${els.name.value.trim()}`,
      `*WhatsApp:* ${els.phone.value}`,
      '',
      'Aguardo a confirmação. Obrigado!'
    ].join('\n');

    const url = waLink(message);
    const win = window.open(url, '_blank', 'noopener');
    if (!win) window.location.href = url;
  });

  /* Estado inicial */
  renderDays();
  renderSlots();
  renderSummary();
})();
