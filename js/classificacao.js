/* =====================================================
   JES 2026 — classificacao.js
   Ranking geral e por modalidade: abas, pódio e tabela
   com jogos, vitórias, empates, derrotas e forma recente
   ===================================================== */

var modalidadeRanking = 'all';
var ABA_VALORES = 'valores';        /* aba especial: Valores Olímpicos (histórico + regulamento) */
var valoresSub = 'historico';       /* 'historico' | 'regulamento' */
var valoresTipo = 'todos';          /* 'todos' | 'acrescimos' | 'penalidades' */
var valoresEquipe = 'all';

document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('ranking-tabs').addEventListener('click', function (e) {
    var aba = e.target.closest('[data-modalidade]');
    if (!aba) return;
    modalidadeRanking = aba.getAttribute('data-modalidade');
    renderClassificacao();
  });
  /* Atalho da nota da classificação geral e botões internos da aba de Valores */
  document.addEventListener('click', function (e) {
    var atalho = e.target.closest('[data-abrir-valores]');
    if (atalho) { e.preventDefault(); modalidadeRanking = ABA_VALORES; renderClassificacao(); return; }
    var sub = e.target.closest('[data-valores-sub]');
    if (sub) { valoresSub = sub.getAttribute('data-valores-sub'); renderClassificacao(); return; }
    var tipo = e.target.closest('[data-valores-tipo]');
    if (tipo) { valoresTipo = tipo.getAttribute('data-valores-tipo'); renderClassificacao(); }
  });
  document.getElementById('valores-view').addEventListener('change', function (e) {
    if (e.target.id === 'valores-equipe') { valoresEquipe = e.target.value; renderClassificacao(); }
  });
  initPaginaPublica(renderClassificacao);
});

function renderClassificacao() {
  var nomes = getModalidades().map(function (m) { return m.nome; })
    .filter(function (v, i, a) { return a.indexOf(v) === i; })
    .sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
  if (modalidadeRanking !== 'all' && modalidadeRanking !== ABA_VALORES && nomes.indexOf(modalidadeRanking) === -1) modalidadeRanking = 'all';

  renderSeMudou(document.getElementById('ranking-tabs'), [['all', 'Geral'], [ABA_VALORES, 'Valores Olímpicos']].concat(nomes.map(function (n) { return [n, n]; })).map(function (item) {
    var ativo = item[0] === modalidadeRanking;
    var ico = item[0] === 'all' ? icone('trofeu') : item[0] === ABA_VALORES ? icone('estrela') : iconeEsporte(item[0]);
    return '<button type="button" role="tab" aria-selected="' + ativo + '" class="aba' + (ativo ? ' is-ativo' : '') + (item[0] === ABA_VALORES ? ' aba--valores' : '') + '" data-modalidade="' + escapeHtml(item[0]) + '">' +
      ico + escapeHtml(item[1]) + '</button>';
  }).join(''));

  var emValores = modalidadeRanking === ABA_VALORES;
  document.getElementById('ranking-view').hidden = emValores;
  document.getElementById('valores-view').hidden = !emValores;
  if (emValores) { renderValoresPublico(); return; }

  var encerrados = getJogos().filter(function (j) {
    return j.status === 'FINALIZADO' && (modalidadeRanking === 'all' || j.modalidade === modalidadeRanking);
  }).sort(porDataHora);

  var linhas = getClassificacao(modalidadeRanking).map(function (item) {
    return Object.assign({}, item, estatisticasDaEquipe(item.unidade, encerrados));
  });

  var comValores = modalidadeRanking === 'all' && valoresLiberados();
  linhas.forEach(function (l) { l.comValores = comValores; });
  renderPodio(linhas);
  renderTabelaRanking(linhas);
  document.getElementById('nota-valores').hidden = !comValores;
}

function estatisticasDaEquipe(nome, jogos) {
  var resultado = { jogos: 0, v: 0, e: 0, d: 0, forma: [] };
  jogos.forEach(function (j) {
    if (j.timeA !== nome && j.timeB !== nome) return;
    var meu = j.timeA === nome ? j.placarA : j.placarB;
    var outro = j.timeA === nome ? j.placarB : j.placarA;
    var r = meu > outro ? 'v' : meu === outro ? 'e' : 'd';
    resultado.jogos++;
    resultado[r]++;
    resultado.forma.push(r);
  });
  resultado.forma = resultado.forma.slice(-5);
  return resultado;
}

/* Com os Valores Olímpicos liberados, mostra de onde vem o total: jogos + valores */
function htmlDetalheValores(item) {
  if (!item.comValores) return '';
  var v = item.valores;
  return '<small class="' + (v < 0 ? 'is-negativo' : '') + '" title="Pontos dos jogos e Valores Olímpicos">' +
    item.pontosJogos + (v < 0 ? ' − ' : ' + ') + Math.abs(v) + ' val.</small>';
}

/* Pódio só faz sentido com três equipes e alguém já pontuando */
function renderPodio(linhas) {
  var el = document.getElementById('podio');
  if (linhas.length < 3 || linhas[0].pontos <= 0) {
    el.hidden = true;
    renderSeMudou(el, '');
    return;
  }
  el.hidden = false;
  renderSeMudou(el, linhas.slice(0, 3).map(function (item, i) {
    return '<div class="podio__item podio__item--' + (i + 1) + '">' +
      '<span class="podio__pos">' + (i + 1) + '</span>' +
      htmlBrasao(item.unidade, 'brasao--lg') +
      '<span class="podio__nome">' + escapeHtml(item.unidade) + '</span>' +
      '<span class="podio__pts">' + item.pontos + '<small>pts</small></span>' +
    '</div>';
  }).join(''));
}

function renderTabelaRanking(linhas) {
  var body = document.getElementById('ranking-body');
  if (!linhas.length) {
    renderSeMudou(body, htmlVazio('Nenhuma equipe cadastrada', 'A classificação aparece assim que a organização cadastrar as equipes.', { icone: 'ranking' }));
    return;
  }
  renderSeMudou(body, linhas.map(function (item, index) {
    var forma = item.forma.length
      ? item.forma.map(function (r) {
        return '<span class="forma__item forma__item--' + r + '" title="' + { v: 'Vitória', e: 'Empate', d: 'Derrota' }[r] + '">' + r.toUpperCase() + '</span>';
      }).join('')
      : '<span class="forma__item forma__item--vazio" title="Sem jogos"></span>';
    return '<div class="ranking-linha' + (index < 3 ? ' top-' + (index + 1) : '') + '" style="animation-delay:' + Math.min(index * 40, 400) + 'ms">' +
      '<span class="ranking-pos">' + item.posicao + 'º</span>' +
      '<span class="ranking-equipe">' + htmlBrasao(item.unidade, 'brasao--sm') + '<b>' + escapeHtml(item.unidade) + '</b></span>' +
      '<span>' + item.jogos + '</span>' +
      '<span>' + item.v + '</span>' +
      '<span>' + item.e + '</span>' +
      '<span>' + item.d + '</span>' +
      '<strong class="ranking-pts">' + item.pontos + htmlDetalheValores(item) + '</strong>' +
      '<span class="forma">' + forma + '</span>' +
    '</div>';
  }).join(''));
}

/* =====================================================
   ABA "VALORES OLÍMPICOS": histórico público + regulamento
   O histórico só existe depois que a organização libera (e nunca traz a observação interna).
   ===================================================== */
function sinalPts(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); }

function renderValoresPublico() {
  var pub = getValoresPublicados();
  var subs = [['historico', 'Histórico'], ['regulamento', 'Regulamento']];
  var html = '<div class="valores">' +
    '<div class="valores-topo"><div><h2 class="titulo-secao">Valores Olímpicos</h2>' +
    '<p class="valores-topo__sub">Pontos de conduta que somam (acréscimos) ou tiram (penalidades) da classificação geral.</p></div>' +
    '<div class="segmentado" role="tablist" aria-label="Valores Olímpicos">' + subs.map(function (s) {
      var ativo = s[0] === valoresSub;
      return '<button type="button" role="tab" aria-selected="' + ativo + '" class="' + (ativo ? 'is-ativo' : '') + '" data-valores-sub="' + s[0] + '">' + s[1] + '</button>';
    }).join('') + '</div></div>' +
    (valoresSub === 'regulamento' ? htmlRegulamentoValores() : htmlHistoricoValores(pub)) +
  '</div>';
  renderSeMudou(document.getElementById('valores-view'), html);
}

function htmlHistoricoValores(pub) {
  if (!pub.liberado) {
    return htmlVazio('Ainda não liberado', 'A organização divulga os Valores Olímpicos (acréscimos e penalidades de cada equipe) em um momento definido. Enquanto isso, você pode ler como cada ponto é conquistado.', {
      icone: 'estrela',
      acaoHtml: '<button type="button" class="btn btn--secundario btn--sm" data-valores-sub="regulamento">Ler o regulamento</button>'
    });
  }
  var hist = pub.historico;
  var equipes = getEquipes();
  var acrTotal = 0, penTotal = 0, acrQtd = 0, penQtd = 0;
  var porEquipe = {};
  equipes.forEach(function (e) { porEquipe[e.nome] = { acr: 0, pen: 0 }; });
  hist.forEach(function (h) {
    if (h.pontos > 0) { acrTotal += h.pontos; acrQtd++; } else { penTotal += -h.pontos; penQtd++; }
    var t = porEquipe[h.equipeNome];
    if (t) { if (h.pontos > 0) t.acr += h.pontos; else t.pen += -h.pontos; }
  });
  var linhas = equipes.map(function (e) {
    var t = porEquipe[e.nome];
    var total = Object.prototype.hasOwnProperty.call(pub.totais, e.nome) ? pub.totais[e.nome] : t.acr - t.pen;
    return { nome: e.nome, acr: t.acr, pen: t.pen, total: total };
  }).sort(function (a, b) { return b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'); });

  /* Valores liberados antes do histórico existir: só há os totais (o painel republica com o histórico) */
  var legado = !pub.temHistorico;
  var saldo = legado
    ? linhas.reduce(function (s, l) { return s + l.total; }, 0)
    : acrTotal - penTotal;
  var html = '<div class="valores-resumo' + (legado ? ' valores-resumo--so-saldo' : '') + '">' + (legado ? '' :
    '<div class="valores-resumo__item valores-resumo__item--pos"><small>Acréscimos</small><strong>' + sinalPts(acrTotal) + '</strong><span>' + acrQtd + (acrQtd === 1 ? ' registro' : ' registros') + '</span></div>' +
    '<div class="valores-resumo__item valores-resumo__item--neg"><small>Penalidades</small><strong>' + (penTotal ? '−' + penTotal : '0') + '</strong><span>' + penQtd + (penQtd === 1 ? ' registro' : ' registros') + '</span></div>') +
    '<div class="valores-resumo__item"><small>Saldo geral</small><strong>' + sinalPts(saldo) + '</strong><span>' + (pub.liberadoEm ? 'liberado em ' + JESHora.formatar(pub.liberadoEm) : 'liberado') + '</span></div>' +
  '</div>';

  html += '<div class="painel valores-rank"><div class="painel__head"><h3 class="titulo-secao titulo-secao--sm">Saldo por equipe</h3></div>' +
    '<div class="valores-linha valores-linha--cab" aria-hidden="true"><span>Pos</span><span>Equipe</span><span>Acrésc.</span><span>Penal.</span><span>Saldo</span></div>' +
    (linhas.length ? linhas.map(function (l, i) {
      return '<div class="valores-linha' + (i < 3 && l.total > 0 ? ' top-' + (i + 1) : '') + '"><span class="valores-linha__pos">' + (i + 1) + 'º</span>' +
        '<span class="valores-linha__equipe">' + htmlBrasao(l.nome, 'brasao--sm') + '<b>' + escapeHtml(l.nome) + '</b></span>' +
        '<span class="pts-chip pts-chip--pos' + (legado || !l.acr ? ' is-zero' : '') + '">' + (legado ? '–' : sinalPts(l.acr)) + '</span>' +
        '<span class="pts-chip pts-chip--neg' + (legado || !l.pen ? ' is-zero' : '') + '">' + (legado ? '–' : (l.pen ? '−' + l.pen : '0')) + '</span>' +
        '<strong class="valores-linha__total' + (l.total < 0 ? ' is-negativo' : '') + '">' + sinalPts(l.total) + '</strong></div>';
    }).join('') : '<p class="feed__vazio">Nenhuma equipe cadastrada.</p>') +
  '</div>';

  if (!pub.temHistorico) {
    return html + '<p class="nota">O histórico detalhado de registros aparece aqui assim que a organização atualizar os Valores Olímpicos.</p>';
  }
  return html + htmlListaHistoricoValores(hist, equipes);
}

function htmlListaHistoricoValores(hist, equipes) {
  var tipos = [['todos', 'Todos'], ['acrescimos', 'Acréscimos'], ['penalidades', 'Penalidades']];
  if (valoresEquipe !== 'all' && !equipes.some(function (e) { return e.nome === valoresEquipe; })) valoresEquipe = 'all';
  var lista = hist.filter(function (h) {
    if (valoresTipo === 'acrescimos' && h.pontos <= 0) return false;
    if (valoresTipo === 'penalidades' && h.pontos >= 0) return false;
    return valoresEquipe === 'all' || h.equipeNome === valoresEquipe;
  });

  var html = '<div class="painel valores-historico"><div class="painel__head"><h3 class="titulo-secao titulo-secao--sm">Histórico de registros</h3>' +
    '<span class="secao__meta">' + lista.length + (lista.length === 1 ? ' registro' : ' registros') + '</span></div>' +
    '<div class="valores-filtros"><div class="segmentado" role="group" aria-label="Tipo de registro">' + tipos.map(function (t) {
      return '<button type="button" class="' + (t[0] === valoresTipo ? 'is-ativo' : '') + '" data-valores-tipo="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>' +
    '<label class="campo-select valores-filtros__equipe"><span>Equipe</span><select id="valores-equipe"><option value="all">Todas as equipes</option>' +
      equipes.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); }).map(function (e) {
        return '<option value="' + escapeHtml(e.nome) + '"' + (e.nome === valoresEquipe ? ' selected' : '') + '>' + escapeHtml(e.nome) + '</option>';
      }).join('') + '</select></label></div>';

  if (!lista.length) {
    return html + htmlVazio(hist.length ? 'Nenhum registro neste filtro' : 'Nenhum registro ainda', hist.length ? 'Mude o tipo ou a equipe para ver outros lançamentos.' : 'Os acréscimos e penalidades aparecem aqui conforme a organização registra.', { compacto: true }) + '</div>';
  }

  var dia = null;
  lista.forEach(function (h) {
    var iso = h.criadoEm ? JESHora.hojeISO(h.criadoEm) : '';
    if (iso !== dia) {
      dia = iso;
      html += '<h4 class="valor-dia">' + (iso ? escapeHtml(formatDateLong(iso)) : 'Sem data') + '</h4>';
    }
    var neg = h.pontos < 0;
    html += '<div class="valor-item ' + (neg ? 'valor-item--neg' : 'valor-item--pos') + '">' +
      '<b class="valor-item__pts">' + sinalPts(h.pontos) + '</b>' +
      '<span class="valor-item__corpo"><strong>' + escapeHtml(h.criterio || (neg ? 'Penalidade' : 'Acréscimo')) + '</strong>' +
        '<span class="valor-item__meta">' + htmlBrasao(h.equipeNome, 'brasao--xs') + escapeHtml(h.equipeNome) + '</span></span>' +
      '<span class="valor-item__hora">' + (h.criadoEm ? JESHora.formatar(h.criadoEm, { soHora: true }) : '') + '</span>' +
    '</div>';
  });
  return html + '</div>';
}
