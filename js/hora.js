// /* =====================================================
//    JES 2026 — hora.js
//    Horário OFICIAL de Brasília (UTC−3), independente do relógio e do
//    fuso configurados no aparelho de quem abre o site.

//    Como funciona:
//    1. Mede a diferença entre o relógio do aparelho e um relógio confiável:
//         a) cabeçalho HTTP "Date" do próprio servidor do site (sincronizado por NTP);
//         b) se não der, APIs públicas de hora (worldtimeapi.org / timeapi.io).
//    2. Soma essa diferença a Date.now() → JESHora.agora().
//    3. Converte para "hora de parede" de Brasília com aritmética fixa de UTC−3
//       (o Brasil não tem horário de verão desde 2019).
//    Sem rede/fonte confiável, cai para o relógio do aparelho (estado "dispositivo").

//    Datas e horários dos jogos são digitados pela organização em horário de
//    Brasília; alvoMs() os converte para um instante absoluto, então a contagem
//    regressiva fica correta em qualquer aparelho, fuso ou relógio errado.
//    ===================================================== */
// (function () {
//   'use strict';

//   var CHAVE = 'jes2026_hora_offset';
//   var BRASILIA_MS = -3 * 3600000;       /* UTC−3 */
//   var REVALIDAR_MS = 10 * 60000;        /* ressincroniza a cada 10 min */
//   var VALIDADE_CACHE_MS = 6 * 3600000;

//   var offset = 0;                       /* oficial − relógio do aparelho (ms) */
//   var fonte = 'dispositivo';            /* 'servidor' | 'api' | 'cache' | 'dispositivo' */
//   var sincronizadoEm = 0;               /* relógio do aparelho no momento da última sincronização */
//   var emAndamento = null;

//   /* Offset da última visita: já corrige a primeira renderização, antes da rede responder */
//   try {
//     var salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null');
//     if (salvo && typeof salvo.offset === 'number' && Math.abs(Date.now() - salvo.em) < VALIDADE_CACHE_MS) {
//       offset = salvo.offset;
//       fonte = 'cache';
//     }
//   } catch (e) { /* sem storage */ }

//   function agora() { return Date.now() + offset; }

//   /* Partes da data/hora de Brasília para um instante (padrão: agora) */
//   function partes(ms) {
//     var d = new Date((ms === undefined ? agora() : ms) + BRASILIA_MS);
//     return {
//       ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate(),
//       hora: d.getUTCHours(), min: d.getUTCMinutes(), seg: d.getUTCSeconds(), diaSemana: d.getUTCDay()
//     };
//   }
//   function dois(n) { return String(n).padStart(2, '0'); }

//   /* "YYYY-MM-DD" de hoje em Brasília */
//   function hojeISO(ms) {
//     var p = partes(ms);
//     return p.ano + '-' + dois(p.mes) + '-' + dois(p.dia);
//   }

//   /* Instante absoluto (ms) de uma data+hora digitadas em horário de Brasília */
//   function alvoMs(dataISO, horario) {
//     var d = String(dataISO || '').split('-').map(Number);
//     var h = String(horario || '00:00').split(':').map(Number);
//     if (d.length < 3 || isNaN(d[0])) return NaN;
//     return Date.UTC(d[0], d[1] - 1, d[2], h[0] || 0, h[1] || 0) - BRASILIA_MS;
//   }

//   /* "27/11 14:32" (ou só a hora com {soHora:true}) no horário de Brasília */
//   function formatar(ms, opcoes) {
//     opcoes = opcoes || {};
//     var p = partes(ms);
//     var hora = dois(p.hora) + ':' + dois(p.min);
//     if (opcoes.soHora) return hora;
//     var data = dois(p.dia) + '/' + dois(p.mes) + (opcoes.comAno ? '/' + p.ano : '');
//     return opcoes.soData ? data : data + ' ' + hora;
//   }

//   /* Diferença entre o aparelho e Brasília (positivo = aparelho adiantado) */
//   function defasagemMs() { return -offset; }

//   function estado() {
//     return { fonte: fonte, sincronizadoEm: sincronizadoEm, defasagemMs: defasagemMs(), confiavel: fonte === 'servidor' || fonte === 'api' };
//   }

//   /* ---------- fontes de hora ---------- */
//   function comTempo(url, opcoes, limite) {
//     var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
//     var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, limite || 5000);
//     var init = Object.assign({ cache: 'no-store' }, opcoes || {});
//     if (ctrl) init.signal = ctrl.signal;
//     return fetch(url, init).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
//   }

//   /* a) Date (+ Age, se vier de CDN/cache) do próprio servidor do site */
//   function pelaCabecalhoDoSite() {
//     var t0 = Date.now();
//     var url = location.href.split('#')[0].split('?')[0] + '?jes_hora=' + t0;
//     return comTempo(url, { method: 'HEAD' }, 4000).then(function (resp) {
//       var t1 = Date.now();
//       var cab = resp.headers.get('date');
//       var servidor = cab ? Date.parse(cab) : NaN;
//       if (isNaN(servidor)) throw new Error('sem Date');
//       servidor += (parseInt(resp.headers.get('age') || '0', 10) || 0) * 1000 + 500;  /* o cabeçalho trunca os milissegundos */
//       var rtt = t1 - t0;
//       if (rtt > 4000) throw new Error('rtt alto');
//       return { offset: servidor - (t0 + rtt / 2), fonte: 'servidor' };
//     });
//   }

//   /* b) APIs públicas de hora, já em America/Sao_Paulo */
//   function pelaApiPublica() {
//     function worldtime() {
//       var t0 = Date.now();
//       return comTempo('https://worldtimeapi.org/api/timezone/America/Sao_Paulo', null, 5000)
//         .then(function (r) { return r.json(); })
//         .then(function (j) {
//           var t1 = Date.now();
//           var servidor = Date.parse(j.utc_datetime || j.datetime);
//           if (isNaN(servidor)) throw new Error('worldtimeapi');
//           return { offset: servidor - (t0 + (t1 - t0) / 2), fonte: 'api' };
//         });
//     }
//     function timeapi() {
//       var t0 = Date.now();
//       return comTempo('https://timeapi.io/api/Time/current/zone?timeZone=America/Sao_Paulo', null, 5000)
//         .then(function (r) { return r.json(); })
//         .then(function (j) {
//           var t1 = Date.now();
//           var servidor = Date.parse(String(j.dateTime).replace(/\.\d+$/, '') + '-03:00');
//           if (isNaN(servidor)) throw new Error('timeapi');
//           return { offset: servidor - (t0 + (t1 - t0) / 2), fonte: 'api' };
//         });
//     }
//     return worldtime().catch(timeapi);
//   }

//   function aplicar(r) {
//     offset = Math.round(r.offset);
//     fonte = r.fonte;
//     sincronizadoEm = Date.now();
//     try { localStorage.setItem(CHAVE, JSON.stringify({ offset: offset, em: sincronizadoEm })); } catch (e) { /* sem storage */ }
//     try { window.dispatchEvent(new CustomEvent('jes2026-hora', { detail: estado() })); } catch (e) { /* IE */ }
//   }

//   function sincronizar() {
//     if (emAndamento) return emAndamento;
//     emAndamento = pelaCabecalhoDoSite().catch(pelaApiPublica).then(aplicar, function () {
//       if (fonte !== 'cache') fonte = 'dispositivo';
//     }).then(function () { emAndamento = null; return estado(); });
//     return emAndamento;
//   }

//   sincronizar();
//   setInterval(sincronizar, REVALIDAR_MS);
//   window.addEventListener('online', sincronizar);
//   document.addEventListener('visibilitychange', function () {
//     if (!document.hidden && Date.now() - sincronizadoEm > 2 * 60000) sincronizar();
//   });

//   window.JESHora = {
//     agora: agora, partes: partes, hojeISO: hojeISO, alvoMs: alvoMs, formatar: formatar,
//     defasagemMs: defasagemMs, estado: estado, sincronizar: sincronizar
//   };
// })();
