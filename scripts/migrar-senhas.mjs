#!/usr/bin/env node
/* Migração das senhas em texto puro de `usuarios` para argon2id + pepper.

   Uso (na raiz do projeto):
     node scripts/migrar-senhas.mjs            → só mostra o plano (dry-run, não grava nada)
     node scripts/migrar-senhas.mjs --aplicar  → grava

   Variáveis: FIREBASE_SERVICE_ACCOUNT_FILE (ou FIREBASE_SERVICE_ACCOUNT em base64),
   PASSWORD_PEPPER e, se houver, PASSWORD_PEPPER_VERSAO.

   Para cada doc de `usuarios`:
   - cria (se faltar) o usuário no Firebase Authentication com uid = id do doc;
   - grava senha_hash (argon2id com pepper), pepper_versao, trocar_senha: true,
     e-mail em minúsculas, categoria ('ambas' se faltar) e apaga o campo `senha`.
   Idempotente: rodar de novo não refaz o hash de quem já foi migrado.
   Nunca imprime senhas. */
import { pathToFileURL } from 'node:url';
import { gerarHash } from '../api/_lib/senhas.js';
import { normalizarEmail, ROLES, CATEGORIAS_USUARIO, UID_MAXIMO } from '../api/_lib/validacao.js';
import { conectar, lerSegredosSenha, codigoAuth } from './_comum.mjs';

/* Decide o que fazer com cada doc. Função pura (testada em tests/migracao.test.mjs).
   docs: [{ id, dados }] → [{ id, email, acao, motivo?, campos? }]
   acao: 'migrar' | 'limpar_senha' | 'ja_migrado' | 'pular' */
export function planejarMigracao(docs) {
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
      return Object.assign(item, { acao: temSenha ? 'limpar_senha' : 'ja_migrado', campos: campos });
    }
    if (!temSenha) return Object.assign(item, { acao: 'pular', motivo: 'sem senha e sem hash' });
    return Object.assign(item, { acao: 'migrar', campos: campos });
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

async function principal() {
  var aplicar = process.argv.includes('--aplicar');
  var desconhecidos = process.argv.slice(2).filter(function (a) { return a !== '--aplicar' && a !== '--dry-run'; });
  if (desconhecidos.length) {
    console.error('Argumento desconhecido: ' + desconhecidos[0] + '. Use só --aplicar (ou nada, para simular).');
    process.exit(2);
  }

  var segredos = lerSegredosSenha(process.env);
  var fb = conectar(process.env);
  console.log('Projeto: ' + fb.projeto);
  console.log(aplicar ? 'Modo: APLICAR (grava no banco)' : 'Modo: simulação (nada é gravado; use --aplicar para gravar)');

  var snap = await fb.db.collection('usuarios').get();
  var docs = snap.docs.map(function (d) { return { id: d.id, dados: d.data() }; });
  var plano = planejarMigracao(docs);
  var contagem = { migrar: 0, limpar_senha: 0, ja_migrado: 0, pular: 0, erro: 0 };
  var masters = 0;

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
        atualizacao.trocar_senha = true;
      }
      if (item.acao === 'migrar' || item.acao === 'limpar_senha') atualizacao.senha = fb.FieldValue.delete();
      if (!dados.criado_em) atualizacao.criado_em = fb.FieldValue.serverTimestamp();
      var temMudanca = Object.keys(atualizacao).length > 0;
      if (temMudanca) atualizacao.atualizado_em = fb.FieldValue.serverTimestamp();
      if (aplicar && temMudanca) await fb.db.collection('usuarios').doc(item.id).update(atualizacao);

      contagem[item.acao]++;
      if (dados.role === 'master') masters++;
      var rotulo = { migrar: 'senha migrada', limpar_senha: 'campo senha removido', ja_migrado: 'já migrado' }[item.acao];
      var extras = Object.keys(item.campos).length ? ' · ajusta: ' + Object.keys(item.campos).join(', ') : '';
      console.log(linha + rotulo + ' · ' + auth + extras);
    } catch (err) {
      contagem.erro++;
      console.log(linha + 'ERRO (' + (err && err.message ? err.message : String(err)) + ')');
    }
  }

  console.log('');
  console.log('Resumo: ' + contagem.migrar + ' a migrar, ' + contagem.limpar_senha + ' só limpar senha, ' +
    contagem.ja_migrado + ' já migrados, ' + contagem.pular + ' pulados, ' + contagem.erro + ' com erro.');
  if (!masters) console.log('ATENÇÃO: nenhum administrador (master) migrado. Crie um com scripts/criar-master.mjs.');
  if (!aplicar) console.log('Nada foi gravado. Confira a lista e rode de novo com --aplicar.');
  if (contagem.erro) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch(function (err) {
    console.error('Falhou: ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  });
}
