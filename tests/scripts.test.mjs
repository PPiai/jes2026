import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planejarMigracao } from '../scripts/migrar-senhas.mjs';
import { lerArgumentos } from '../scripts/criar-master.mjs';

function porId(plano) {
  return Object.fromEntries(plano.map((p) => [p.id, p]));
}

test('migração: senha em texto puro vira "migrar", com e-mail minúsculo e categoria padrão', () => {
  const plano = porId(planejarMigracao([
    { id: 'a1', dados: { email: 'Org@JES.com', senha: 'jes2026', role: 'master', nome: 'Org' } },
    { id: 'a2', dados: { email: 'mesa@jes.com', senha: 'x', role: 'mesario', categoria: 'tarde', nome: 'M' } }
  ]));
  assert.equal(plano.a1.acao, 'migrar');
  assert.deepEqual(plano.a1.campos, { email: 'org@jes.com', categoria: 'ambas' });
  assert.equal(plano.a2.acao, 'migrar');
  assert.deepEqual(plano.a2.campos, {});
});

test('migração: idempotente para quem já tem hash; limpa senha que sobrou', () => {
  const hash = '$argon2id$v=19$m=19456,t=2,p=1$abc$def';
  const plano = porId(planejarMigracao([
    { id: 'b1', dados: { email: 'a@jes.com', senha_hash: hash, role: 'mesario', categoria: 'manha', nome: 'A' } },
    { id: 'b2', dados: { email: 'b@jes.com', senha_hash: hash, senha: 'velha', role: 'mesario', categoria: 'manha', nome: 'B' } }
  ]));
  assert.equal(plano.b1.acao, 'ja_migrado');
  assert.equal(plano.b2.acao, 'limpar_senha');
});

test('migração: pula e-mail inválido, repetido, papel inválido e doc sem senha', () => {
  const plano = porId(planejarMigracao([
    { id: 'c1', dados: { email: 'invalido', senha: 'x', role: 'mesario' } },
    { id: 'c2', dados: { email: 'dup@jes.com', senha: 'x', role: 'mesario' } },
    { id: 'c3', dados: { email: 'DUP@jes.com', senha: 'y', role: 'mesario' } },
    { id: 'c4', dados: { email: 'r@jes.com', senha: 'x', role: 'admin' } },
    { id: 'c5', dados: { email: 's@jes.com', role: 'mesario' } }
  ]));
  for (const id of ['c1', 'c2', 'c3', 'c4', 'c5']) assert.equal(plano[id].acao, 'pular', id);
});

test('migração: o plano nunca carrega a senha', () => {
  const plano = planejarMigracao([{ id: 'd1', dados: { email: 'a@jes.com', senha: 'segredo-que-vazou', role: 'master' } }]);
  assert.ok(!JSON.stringify(plano).includes('segredo-que-vazou'));
});

test('criar-master: lê --email e --nome e recusa senha por argumento', () => {
  assert.deepEqual(lerArgumentos(['--email', 'a@b.com', '--nome=Fulana de Tal']), { email: 'a@b.com', nome: 'Fulana de Tal' });
  assert.throws(() => lerArgumentos(['--email', 'a@b.com', '--senha', 'x']), /argumento/);
  assert.throws(() => lerArgumentos(['--password=x']), /argumento/);
  assert.throws(() => lerArgumentos(['--outro']), /desconhecido/);
  assert.throws(() => lerArgumentos(['--email']), /Falta/);
});
