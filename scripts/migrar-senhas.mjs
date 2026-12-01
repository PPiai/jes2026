#!/usr/bin/env node
/* Migração da coleção `usuarios`, que hoje guarda senhas em texto puro.

   As senhas antigas VAZARAM publicamente (qualquer um lia `usuarios` pelo navegador).
   Por isso o padrão é INVALIDAR: o campo `senha` é apagado e nenhum hash é gerado
   (sem `senha_hash`, o login é recusado). Depois, o administrador define uma senha
   provisória para cada pessoa pelo painel (ver docs/implantacao.md).

   Uso (na raiz do projeto):
     node scripts/migrar-senhas.mjs                          → simula (não grava nada)
     node scripts/migrar-senhas.mjs --aplicar                → grava (invalida as senhas)
     node scripts/migrar-senhas.mjs --reaproveitar-senhas-antigas [--aplicar]
         → NÃO recomendado: grava hash da senha antiga vazada + trocar_senha: true

   Variáveis: FIREBASE_SERVICE_ACCOUNT_FILE (ou FIREBASE_SERVICE_ACCOUNT em base64).
   Só com --reaproveitar-senhas-antigas: PASSWORD_PEPPER (e PASSWORD_PEPPER_VERSAO, se houver).

   Para cada doc de `usuarios`:
   - cria (se faltar) o usuário no Firebase Authentication com uid = id do doc;
   - e-mail em minúsculas, categoria 'ambas' se faltar, nome se faltar;
   - apaga o campo `senha` e marca trocar_senha: true.
   Idempotente: rodar de novo não refaz nada de quem já foi migrado. Nunca imprime senhas. */
import { pathToFileURL } from 'node:url';
import { gerarHash } from '../api/_lib/senhas.js';
import { normalizarEmail, ROLES, CATEGORIAS_USUARIO, UID_MAXIMO } from '../api/_lib/validacao.js';
import { conectar, lerSegredosSenha, codigoAuth } from './_comum.mjs';

export const OPCAO_REAPROVEITAR = '--reaproveitar-senhas-antigas';

/* Decide o que fazer com cada doc. Função pura (testada em tests/scripts.test.mjs).
   docs: [{ id, dados }], opcoes: { reaproveitar } → [{ id, email, acao, motivo?, campos? }]
   acao: 'invalidar' | 'migrar' (só com reaproveitar) | 'limpar_senha' | 'ja_migrado'
         | 'ja_invalidado' | 'pular' */
export function planejarMigracao(docs, opcoes) {
  var reaproveitar = Boolean(opcoes && opcoes.reaproveitar);
  var porEmail = new Map();
  docs.forEach(function (d) {
    var email = normalizarEmail(d.dados && d.dados.email);
    if (!email) return;
    porEmail.set(email, (porEmail.get(email) || 0) + 1);
  });

  return docs.map(function (d) {
    var r = d.dados || {};
    var email = normalizarEmail(r.email);
    var item = { id: d.id, email: email || String(r.email || '(sem e-mail)').slice(0, 80) };
    var temSenha = typeof r.senha === 'string' && r.senha.length > 0;
    var temCampoSenha = Object.prototype.hasOwnProperty.call(r, 'senha');
    var temHash = typeof r.senha_hash === 'string' && r.senha_hash.indexOf('$argon2id$') === 0;

    if (!email) return Object.assign(item, { acao: 'pular', motivo: 'e-mail inválido' });
    if (porEmail.get(email) > 1) return Object.assign(item, { acao: 'pular', motivo: 'e-mail repetido em outro usuário' });
    if (d.id.length > UID_MAXIMO || !/^[A-Za-z0-9_-]+$/.test(d.id)) {
      return Object.assign(item, { acao: 'pular', motivo: 'id do doc não serve como uid do Auth' });
    }
    if (ROLES.indexOf(r.role) === -1) return Object.assign(item, { acao: 'pular', motivo: 'papel inválido' });

    var campos = {};
    if (r.email !== email) campos.email = email;
    if (CATEGORIAS_USUARIO.indexOf(r.categoria) === -1) campos.categoria = 'ambas';
    if (typeof r.nome !== 'string' || !r.nome.trim()) campos.nome = email.split('@')[0];

    if (temHash) {
      return Object.assign(item, { acao: temCampoSenha ? 'limpar_senha' : 'ja_migrado', campos: campos });
    }
    if (!temSenha) {
      if (temCampoSenha) return Object.assign(item, { acao: 'invalidar', campos: campos });
      if (r.trocar_senha !== true) campos.trocar_senha = true;
      return Object.assign(item, { acao: 'ja_invalidado', campos: campos });
    }
    return Object.assign(item, { acao: reaproveitar ? 'migrar' : 'invalidar', campos: campos });
  });
}

/* Garante usuário no Auth com uid = id do doc. Retorna texto do que fez ou lança erro de conflito. */
async function garantirUsuarioAuth(auth, item, nome, aplicar) {
  try {
    var existente = await auth.getUser(item.id);
    if ((existente.email || '').toLowerCase() !== item.email) {
      if (aplicar) await auth.updateUser(item.id, { email: item.email });
      return 'e-mail do Auth atualizado';
    }
    return 'Auth já existe';
  } catch (err) {
    if (codigoAuth(err) !== 'auth/user-not-found') throw err;
  }
  try {
    var outro = await auth.getUserByEmail(item.email);
    throw new Error('e-mail já pertence a outro usuário do Auth (uid ' + outro.uid + ')');
  } catch (err) {
    if (codigoAuth(err) !== 'auth/user-not-found') throw err;
  }
  if (aplicar) await auth.createUser({ uid: item.id, email: item.email, displayName: nome || undefined });
  return 'Auth criado';
}

const ROTULOS = {
  invalidar: 'senha antiga INVALIDADA (login bloqueado até o master definir senha provisória)',
  migrar: 'senha antiga reaproveitada (hash) — troca obrigatória no 1º login',
  limpar_senha: 'campo senha removido (já tinha hash)',
  ja_migrado: 'já migrado',
  ja_invalidado: 'já invalidado (aguardando senha provisória)'
};

function avisarReaproveitamento() {
  console.warn('');
  console.warn('!!! ATENÇÃO: ' + OPCAO_REAPROVEITAR + ' !!!');
  console.warn('As senhas antigas vazaram publicamente. Reaproveitá-las deixa qualquer pessoa que');
  console.warn('as conheça entrar e escolher a senha nova ANTES do dono da conta.');
  console.warn('Recomendado: rodar sem esta opção (invalidar) e definir senhas provisórias pelo painel.');
  console.warn('');
}

async function principal() {
  var permitidos = ['--aplicar', '--dry-run', OPCAO_REAPROVEITAR];
  var desconhecidos = process.argv.slice(2).filter(function (a) { return permitidos.indexOf(a) === -1; });
  if (desconhecidos.length) {
    console.error('Argumento desconhecido: ' + desconhecidos[0] + '. Use --aplicar e, se for o caso, ' + OPCAO_REAPROVEITAR + '.');
    process.exit(2);
  }
  var aplicar = process.argv.includes('--aplicar');
  var reaproveitar = process.argv.includes(OPCAO_REAPROVEITAR);

  if (reaproveitar) avisarReaproveitamento();
  var segredos = reaproveitar ? lerSegredosSenha(process.env) : null;
  var fb = conectar(process.env);
  console.log('Projeto: ' + fb.projeto);
  console.log(aplicar ? 'Modo: APLICAR (grava no banco)' : 'Modo: simulação (nada é gravado; use --aplicar para gravar)');
  console.log(reaproveitar ? 'Senhas antigas: REAPROVEITADAS (não recomendado)' : 'Senhas antigas: invalidadas');

  var snap = await fb.db.collection('usuarios').get();
  var docs = snap.docs.map(function (d) { return { id: d.id, dados: d.data() }; });
  var plano = planejarMigracao(docs, { reaproveitar: reaproveitar });
  var contagem = { invalidar: 0, migrar: 0, limpar_senha: 0, ja_migrado: 0, ja_invalidado: 0, pular: 0, erro: 0 };
  var mastersComSenha = 0;

  for (var i = 0; i < plano.length; i++) {
    var item = plano[i];
    var dados = docs[i].dados;
    var linha = '- ' + item.id + ' <' + item.email + '>: ';
    if (item.acao === 'pular') {
      contagem.pular++;
      console.log(linha + 'PULADO (' + item.motivo + ')');
      continue;
    }
    try {
      var nome = item.campos.nome || dados.nome;
      var auth = await garantirUsuarioAuth(fb.auth, item, nome, aplicar);
      var atualizacao = Object.assign({}, item.campos);
      if (item.acao === 'migrar') {
        atualizacao.senha_hash = await gerarHash(dados.senha, segredos.pepper);
        atualizacao.pepper_versao = segredos.versaoPepper;
      }
      if (item.acao === 'migrar' || item.acao === 'invalidar') atualizacao.trocar_senha = true;
      if (item.acao === 'migrar' || item.acao === 'invalidar' || item.acao === 'limpar_senha') {
        atualizacao.senha = fb.FieldValue.delete();
      }
      if (!dados.criado_em) atualizacao.criado_em = fb.FieldValue.serverTimestamp();
      var temMudanca = Object.keys(atualizacao).length > 0;
      if (temMudanca) atualizacao.atualizado_em = fb.FieldValue.serverTimestamp();
      if (aplicar && temMudanca) await fb.db.collection('usuarios').doc(item.id).update(atualizacao);

      contagem[item.acao]++;
      var entra = item.acao === 'migrar' || item.acao === 'limpar_senha' || item.acao === 'ja_migrado';
      if (dados.role === 'master' && entra) mastersComSenha++;
      var extras = Object.keys(item.campos).length ? ' · ajusta: ' + Object.keys(item.campos).join(', ') : '';
      console.log(linha + ROTULOS[item.acao] + ' · ' + auth + extras);
    } catch (err) {
      contagem.erro++;
      console.log(linha + 'ERRO (' + (err && err.message ? err.message : String(err)) + ')');
    }
  }

  console.log('');
  console.log('Resumo: ' + contagem.invalidar + ' invalidados, ' + contagem.migrar + ' reaproveitados, ' +
    contagem.limpar_senha + ' só limpar senha, ' + contagem.ja_migrado + ' já migrados, ' +
    contagem.ja_invalidado + ' já invalidados, ' + contagem.pular + ' pulados, ' + contagem.erro + ' com erro.');
  if (!mastersComSenha) {
    console.log('Nenhum administrador consegue entrar agora. Próximo passo: node scripts/criar-master.mjs --email <e-mail> --nome "<nome>"');
  }
  if (reaproveitar) avisarReaproveitamento();
  if (!aplicar) console.log('Nada foi gravado. Confira a lista e rode de novo com --aplicar.');
  if (contagem.erro) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch(function (err) {
    console.error('Falhou: ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  });
}
