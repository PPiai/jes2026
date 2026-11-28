/* =====================================================
   JES 2026 — valores-regulamento.js
   Regulamento dos Valores Olímpicos ("Sistema de Pontuação Extra"),
   transcrito do Regulamento dos Jogos Estudantis do SESI Cerquilho 2026.

   Usado em dois lugares:
   - página de classificação (aba "Valores Olímpicos" > Regulamento);
   - painel do organizador (sugestões de critério com pontos já preenchidos).
   Para alterar uma regra, edite apenas os dados em VALORES_CRITERIOS.
   ===================================================== */

var VALORES_INTRO = 'Nos Jogos Escolares, não basta vencer. É importante participar, respeitar os adversários, trabalhar em equipe e cuidar da escola. A pontuação de cada turma é formada por quatro critérios:';

var VALORES_CRITERIOS = [
  {
    id: 'excelencia', titulo: 'Excelência', subtitulo: 'Resultado esportivo', icone: 'trofeu',
    intro: 'Cada equipe conquista pontos de acordo com o resultado da partida.',
    tabelas: [{
      cab: ['Resultado', 'Pontos'],
      linhas: [['Vitória', 2], ['Derrota', 1], ['W.O. (não comparecimento)', -3]]
    }],
    avisos: ['Importante: mesmo na derrota, a equipe ganha 1 ponto por participar e competir.']
  },
  {
    id: 'fairplay', titulo: 'Respeito e Amizade', subtitulo: 'Fair Play', icone: 'estrela',
    intro: 'Cada equipe começa a partida com 15 pontos de Fair Play. Atitudes positivas podem aumentar essa pontuação, enquanto atitudes desrespeitosas podem diminuir.',
    tabelas: [
      {
        titulo: 'Pontos perdidos', cab: ['Atitude', 'Desconto'],
        linhas: [
          ['Cartão amarelo', -1],
          ['Cartão vermelho', -2],
          ['Reclamação excessiva ou desrespeito à arbitragem, colegas e membros da equipe organizadora', -3],
          ['Ofensas ou provocações aos adversários', -4],
          ['Atitudes antidesportivas graves (ameaças, intimidações, xingamentos e ofensas graves, discriminação ou preconceito, incentivo à violência e agressões físicas intencionais)', -5]
        ]
      },
      {
        titulo: 'Pontos ganhos', cab: ['Atitude', 'Bônus'],
        linhas: [
          ['Cumprimentar os adversários antes e depois do jogo', 2],
          ['Ajudar ou demonstrar solidariedade ao adversário', 3],
          ['Todos os atletas inscritos participarem da partida', 5]
        ]
      }
    ],
    avisos: [
      'Critério importante: todos os atletas inscritos devem ter oportunidade real de participar, respeitando as regras de substituição e as particularidades de cada modalidade. Não basta apenas entrar em quadra por alguns segundos.',
      'Limite: cada equipe poderá ganhar até 10 pontos extras por partida. A pontuação de Fair Play não poderá ultrapassar 25 pontos nem ficar abaixo de zero.'
    ],
    detalhes: {
      titulo: 'Exemplos de atitudes antidesportivas graves',
      itens: [
        ['Ameaças ou intimidações', 'ameaçar adversários, colegas, árbitros, organizadores ou professores.'],
        ['Agressões verbais', 'dirigir xingamentos, insultos ou ofensas graves a qualquer pessoa.'],
        ['Discriminação ou preconceito', 'ofender alguém por sua raça, etnia, gênero, deficiência, religião ou condição pessoal.'],
        ['Incentivo à violência', 'estimular brigas, agressões ou atitudes violentas dentro ou fora da quadra.'],
        ['Agressões físicas', 'agredir intencionalmente outro participante durante a competição.']
      ]
    }
  },
  {
    id: 'responsabilidade', titulo: 'Responsabilidade', subtitulo: 'Cuidado com a escola', icone: 'escudo',
    intro: 'A escola é um espaço de todos. Por isso, manter os ambientes limpos e organizados é responsabilidade de todas as turmas.',
    tabelas: [{
      cab: ['Atitude', 'Pontos'],
      linhas: [
        ['Quadra e arquibancada limpas e organizadas', 3],
        ['Utilizar materiais esportivos sem autorização ou que não fazem parte da competição', -3]
      ]
    }],
    avisos: ['A avaliação será realizada durante e ao final de cada dia de competição.'],
    detalhes: {
      titulo: 'Atenção: responsabilidade de todos!',
      itens: [
        ['', 'A avaliação da limpeza será coletiva e envolverá todas as turmas.'],
        ['', 'Se a quadra ou a arquibancada estiverem sujas ao final do período de avaliação, todas as turmas perderão os 3 pontos.'],
        ['', 'Se os espaços estiverem limpos e organizados, todas as turmas receberão os 3 pontos.']
      ],
      rodape: 'O objetivo não é encontrar culpados, mas incentivar todos a cuidar da escola. Afinal, o espaço é de todos e a responsabilidade também!'
    },
    regra: 'Regra: durante os Jogos, os estudantes deverão utilizar apenas os materiais autorizados pela organização. O uso indevido de outros materiais poderá gerar desconto na pontuação da turma.'
  },
  {
    id: 'compromisso', titulo: 'Compromisso', subtitulo: 'Pontualidade e organização', icone: 'relogio',
    intro: 'Estar preparado também faz parte da competição.',
    tabelas: [{
      cab: ['Atitude', 'Pontos'],
      linhas: [['Equipe uniformizada, organizada, com os atletas disponíveis e pronta no horário do seu jogo', 3]]
    }],
    avisos: ['A avaliação será feita antes de cada partida.']
  }
];

var VALORES_CLASSIFICACAO = {
  soma: 'A pontuação de cada turma será somada durante toda a competição. Será campeã a turma que conquistar a maior pontuação geral, considerando os resultados esportivos, o Fair Play, a responsabilidade e o compromisso.',
  desempate: [
    'Maior pontuação em Fair Play.',
    'Maior número de vitórias.',
    'Maior pontuação em Responsabilidade.',
    'Menor número de cartões e penalidades.',
    'Decisão da comissão organizadora, conforme critérios previamente divulgados.'
  ],
  registro: [
    'Toda pontuação será registrada pela comissão organizadora.',
    'Árbitros, mesários e professores poderão avaliar as atitudes das equipes.',
    'As ocorrências serão registradas e avaliadas pela comissão organizadora.',
    'Da decisão da organização do evento, não caberá questionamento.'
  ],
  lema: 'Nos jogos escolares, a vitória vai além do placar!',
  lemaTexto: 'Vencer é importante. Respeitar é fundamental. Participar é essencial. Cuidar do outro e da escola também faz parte da vitória!'
};

/* Sugestões de critério do painel: rótulo curto + pontos (o tipo bônus/penalidade sai do sinal) */
var VALORES_PRESETS = [
  { rotulo: 'Fair Play · Cumprimentar os adversários', pontos: 2 },
  { rotulo: 'Fair Play · Solidariedade com o adversário', pontos: 3 },
  { rotulo: 'Fair Play · Todos os atletas participaram', pontos: 5 },
  { rotulo: 'Fair Play · Cartão amarelo', pontos: -1 },
  { rotulo: 'Fair Play · Cartão vermelho', pontos: -2 },
  { rotulo: 'Fair Play · Reclamação excessiva / desrespeito', pontos: -3 },
  { rotulo: 'Fair Play · Ofensas ou provocações', pontos: -4 },
  { rotulo: 'Fair Play · Atitude antidesportiva grave', pontos: -5 },
  { rotulo: 'Responsabilidade · Quadra e arquibancada limpas', pontos: 3 },
  { rotulo: 'Responsabilidade · Material não autorizado', pontos: -3 },
  { rotulo: 'Compromisso · Equipe pronta no horário', pontos: 3 },
  { rotulo: 'Excelência · Vitória', pontos: 2 },
  { rotulo: 'Excelência · Derrota (participação)', pontos: 1 },
  { rotulo: 'Excelência · W.O. (não comparecimento)', pontos: -3 }
];

/* HTML do regulamento (página pública). Depende de escapeHtml() e icone() do ui.js */
function htmlRegulamentoValores() {
  function chip(n) {
    var neg = n < 0;
    return '<span class="pts-chip ' + (neg ? 'pts-chip--neg' : 'pts-chip--pos') + '">' + (neg ? '−' : '+') + Math.abs(n) + '</span>';
  }
  function tabela(t) {
    return '<div class="regra-tabela">' +
      (t.titulo ? '<h4 class="regra-tabela__titulo">' + escapeHtml(t.titulo) + '</h4>' : '') +
      '<div class="regra-tabela__cab"><span>' + escapeHtml(t.cab[0]) + '</span><span>' + escapeHtml(t.cab[1]) + '</span></div>' +
      t.linhas.map(function (l) { return '<div class="regra-tabela__linha"><span>' + escapeHtml(l[0]) + '</span>' + chip(l[1]) + '</div>'; }).join('') +
    '</div>';
  }
  function criterio(c, i) {
    var det = '';
    if (c.detalhes) {
      det = '<details class="criterio__det"><summary>' + escapeHtml(c.detalhes.titulo) + '</summary><ul>' +
        c.detalhes.itens.map(function (it) { return '<li>' + (it[0] ? '<b>' + escapeHtml(it[0]) + ':</b> ' : '') + escapeHtml(it[1]) + '</li>'; }).join('') +
        '</ul>' + (c.detalhes.rodape ? '<p>' + escapeHtml(c.detalhes.rodape) + '</p>' : '') + '</details>';
    }
    return '<article class="criterio criterio--' + c.id + '">' +
      '<header class="criterio__head"><span class="criterio__num">' + (i + 1) + '</span>' +
        '<div><h3>' + escapeHtml(c.titulo) + '</h3><span>' + escapeHtml(c.subtitulo) + '</span></div>' +
        '<span class="criterio__ico">' + icone(c.icone) + '</span></header>' +
      '<p class="criterio__intro">' + escapeHtml(c.intro) + '</p>' +
      c.tabelas.map(tabela).join('') +
      (c.avisos || []).map(function (a) { return '<p class="criterio__aviso">' + escapeHtml(a) + '</p>'; }).join('') +
      det +
      (c.regra ? '<p class="criterio__aviso">' + escapeHtml(c.regra) + '</p>' : '') +
    '</article>';
  }
  var cl = VALORES_CLASSIFICACAO;
  return '<div class="reg-valores">' +
    '<p class="reg-valores__intro">' + escapeHtml(VALORES_INTRO) + '</p>' +
    '<div class="criterios">' + VALORES_CRITERIOS.map(criterio).join('') + '</div>' +
    '<div class="painel reg-valores__final">' +
      '<h3 class="titulo-secao titulo-secao--sm">Como a classificação é decidida</h3>' +
      '<p>' + escapeHtml(cl.soma) + '</p>' +
      '<h4>Em caso de empate</h4><ol>' + cl.desempate.map(function (d) { return '<li>' + escapeHtml(d) + '</li>'; }).join('') + '</ol>' +
      '<h4>Registro e avaliação</h4><ul>' + cl.registro.map(function (d) { return '<li>' + escapeHtml(d) + '</li>'; }).join('') + '</ul>' +
    '</div>' +
    '<blockquote class="reg-valores__lema"><strong>' + escapeHtml(cl.lema) + '</strong><span>' + escapeHtml(cl.lemaTexto) + '</span></blockquote>' +
  '</div>';
}
