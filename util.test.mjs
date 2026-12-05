// Testes das funções puras. Rodar com: node tests/util.test.mjs
import assert from 'node:assert/strict';
import {
  normalizeName, validateName, validateEmail, validatePassword, initial,
  parseRoute, resolveRoute, friendlyError, isConfigured,
} from '../js/util.js';

let total = 0;
const t = (name, fn) => { fn(); total++; console.log('ok  ', name); };

t('normalizeName junta espaços e apara', () => {
  assert.equal(normalizeName('  Ana   Maria \n'), 'Ana Maria');
  assert.equal(normalizeName(null), '');
});

t('validateName aceita nomes normais e acentos', () => {
  assert.deepEqual(validateName(' João  da Silva '), { ok: true, value: 'João da Silva' });
});
t('validateName recusa vazio, longo e tags', () => {
  assert.equal(validateName('   ').ok, false);
  assert.equal(validateName('x'.repeat(31)).ok, false);
  assert.equal(validateName('x'.repeat(30)).ok, true);
  assert.equal(validateName('<b>oi</b>').ok, false);
  assert.equal(validateName('a\u0000b').ok, false);
});

t('validateEmail', () => {
  assert.equal(validateEmail('a@b.co').ok, true);
  assert.equal(validateEmail(' a@b.co ').value, 'a@b.co');
  for (const bad of ['', 'a', 'a@b', '@b.co', 'a b@c.de']) assert.equal(validateEmail(bad).ok, false, bad);
});

t('validatePassword exige 8 caracteres', () => {
  assert.equal(validatePassword('1234567').ok, false);
  assert.equal(validatePassword('12345678').ok, true);
});

t('initial', () => {
  assert.equal(initial('ana'), 'A');
  assert.equal(initial('  '), '?');
  assert.equal(initial('😀x'), '😀');
});

t('parseRoute só aceita rotas conhecidas', () => {
  assert.equal(parseRoute('#/mesa'), 'mesa');
  assert.equal(parseRoute('#/mesa/'), 'mesa');
  assert.equal(parseRoute('#/admin'), null);
  assert.equal(parseRoute(''), null);
  assert.equal(parseRoute('#mesa'), null);
});

t('resolveRoute: sem login vai para entrar', () => {
  for (const r of [null, 'mesa', 'inicio', 'redefinir']) {
    assert.equal(resolveRoute(r, { loggedIn: false, recovery: false }), 'entrar');
  }
});
t('resolveRoute: logado', () => {
  assert.equal(resolveRoute('entrar', { loggedIn: true, recovery: false }), 'inicio');
  assert.equal(resolveRoute(null, { loggedIn: true, recovery: false }), 'inicio');
  assert.equal(resolveRoute('mesa', { loggedIn: true, recovery: false }), 'mesa');
  assert.equal(resolveRoute('redefinir', { loggedIn: true, recovery: false }), 'inicio'); // não vale sem recuperação
});
t('resolveRoute: recuperação de senha prende na tela de nova senha', () => {
  assert.equal(resolveRoute('mesa', { loggedIn: true, recovery: true }), 'redefinir');
});

t('friendlyError traduz erros conhecidos', () => {
  assert.match(friendlyError({ message: 'Invalid login credentials' }), /incorretos/);
  assert.match(friendlyError({ message: 'Email not confirmed' }), /Confirme/);
  assert.match(friendlyError({ message: 'User already registered' }), /Já existe/);
  assert.match(friendlyError({ message: 'Anonymous sign-ins are disabled' }), /convidado/);
  assert.match(friendlyError({ message: 'Failed to fetch' }), /conexão/);
  assert.match(friendlyError({ status: 429, message: 'x' }), /Muitas tentativas/);
  assert.match(friendlyError({ message: 'email rate limit exceeded' }), /Muitas tentativas/);
  assert.match(friendlyError(new Error('???')), /Algo deu errado/);
  assert.match(friendlyError(undefined), /Algo deu errado/);
});

t('isConfigured', () => {
  const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def';
  assert.equal(isConfigured('https://abcdefgh.supabase.co', key), true);
  assert.equal(isConfigured('https://abcdefgh.supabase.co/', key), true);
  assert.equal(isConfigured('COLE_AQUI_A_URL_DO_PROJETO', key), false);
  assert.equal(isConfigured('https://abcdefgh.supabase.co', 'COLE_AQUI_A_CHAVE_ANON'), false);
  assert.equal(isConfigured('http://abcdefgh.supabase.co', key), false);
  assert.equal(isConfigured('', ''), false);
});

console.log(`\n${total} testes passaram.`);
