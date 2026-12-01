#!/usr/bin/env node
/* Cria um administrador (master) no Authentication e em `usuarios/{uid}`.

   Uso (na raiz do projeto):
     node scripts/criar-master.mjs --email voce@escola.com --nome "Seu Nome"

   A senha NUNCA vai na linha de comando (ficaria no histórico do terminal):
   - o script pede no terminal, sem mostrar o que você digita (duas vezes); ou
   - lê da variável de ambiente SENHA_MASTER, se ela existir.

   Variáveis: FIREBASE_SERVICE_ACCOUNT_FILE (ou FIREBASE_SERVICE_ACCOUNT em base64),
   PASSWORD_PEPPER e, se houver, PASSWORD_PEPPER_VERSAO. */
import { pathToFileURL } from 'node:url';
import { gerarHash } from '../api/_lib/senhas.js';
import { normalizarEmail, validarNome, SENHA_MINIMA, SENHA_MAXIMA } from '../api/_lib/validacao.js';
import { conectar, lerSegredosSenha, codigoAuth } from './_comum.mjs';

/* Lê --email e --nome. Recusa qualquer argumento de senha. Função pura. */
export function lerArgumentos(argv) {
  var saida = {};
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (/^-{1,2}(senha|password|pass|pwd)/i.test(a)) {
      throw new Error('Não passe a senha por argumento. O script pede a senha no terminal (ou use SENHA_MASTER).');
    }
    var m = /^--(email|nome)(?:=(.*))?$/.exec(a);
    if (!m) throw new Error('Argumento desconhecido: ' + a);
    var valor = m[2] !== undefined ? m[2] : argv[++i];
    if (valor === undefined) throw new Error('Falta o valor de --' + m[1]);
    saida[m[1]] = valor;
  }
  return saida;
}

/* Pergunta sem eco: lê tecla a tecla em modo raw e não escreve o que foi digitado */
function perguntarOculto(pergunta) {
  return new Promise(function (resolve, reject) {
    var entrada = process.stdin;
    if (!entrada.isTTY) {
      reject(new Error('Terminal não interativo. Defina SENHA_MASTER ou rode num terminal.'));
      return;
    }
    process.stdout.write(pergunta);
    var valor = '';
    entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding('utf8');
    function fim(erro) {
      entrada.setRawMode(false);
      entrada.pause();
      entrada.removeListener('data', aoDigitar);
      process.stdout.write('\n');
      if (erro) reject(erro); else resolve(valor);
    }
    function aoDigitar(texto) {
      for (var ch of texto) {
        if (ch === '\r' || ch === '\n') return fim();
        if (ch === '\u0003') return fim(new Error('Cancelado.'));
        if (ch === '\u007f' || ch === '\b') { valor = valor.slice(0, -1); continue; }
        if (ch >= ' ') valor += ch;
      }
    }
    entrada.on('data', aoDigitar);
  });
}

async function obterSenha() {
  if (process.env.SENHA_MASTER) return process.env.SENHA_MASTER;
  var primeira = await perguntarOculto('Senha (mínimo ' + SENHA_MINIMA + ' caracteres, não aparece na tela): ');
  var segunda = await perguntarOculto('Repita a senha: ');
  if (primeira !== segunda) throw new Error('As senhas não conferem.');
  return primeira;
}

async function principal() {
  var args = lerArgumentos(process.argv.slice(2));
  var email = normalizarEmail(args.email);
  if (!email) throw new Error('Informe um e-mail válido com --email.');
  var nome = validarNome(args.nome || email.split('@')[0]);

  var segredos = lerSegredosSenha(process.env);
  var fb = conectar(process.env);
  console.log('Projeto: ' + fb.projeto);

  var repetido = await fb.db.collection('usuarios').where('email', '==', email).limit(1).get();
  if (!repetido.empty) throw new Error('Já existe um usuário com este e-mail em `usuarios`.');
  try {
    await fb.auth.getUserByEmail(email);
    throw new Error('Já existe um usuário com este e-mail no Authentication.');
  } catch (err) {
    if (codigoAuth(err) !== 'auth/user-not-found') throw err;
  }

  var senha = await obterSenha();
  if (senha.length < SENHA_MINIMA || senha.length > SENHA_MAXIMA) {
    throw new Error('A senha precisa ter de ' + SENHA_MINIMA + ' a ' + SENHA_MAXIMA + ' caracteres.');
  }
  var senhaHash = await gerarHash(senha, segredos.pepper);

  var registro = await fb.auth.createUser({ email: email, displayName: nome });
  try {
    await fb.db.collection('usuarios').doc(registro.uid).set({
      email: email,
      nome: nome,
      role: 'master',
      categoria: 'ambas',
      senha_hash: senhaHash,
      pepper_versao: segredos.versaoPepper,
      trocar_senha: false,
      criado_em: fb.FieldValue.serverTimestamp(),
      atualizado_em: fb.FieldValue.serverTimestamp()
    });
  } catch (err) {
    await fb.auth.deleteUser(registro.uid).catch(function () {});
    throw err;
  }
  console.log('Administrador criado: ' + email + ' (uid ' + registro.uid + ').');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch(function (err) {
    console.error('Falhou: ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  });
}
