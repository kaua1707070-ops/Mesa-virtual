// Teste de interface no Chromium (Playwright) com um Supabase SIMULADO.
// Valida telas, formulários, navegação e layout. NÃO valida o servidor real
// (login do Google, e-mails, RLS): isso só se testa com o seu projeto.
//
// Rodar: node tests/e2e.mjs   (precisa do Playwright e do Chromium instalados)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS_DIR || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// ----- Supabase simulado (substitui o módulo da CDN) -----
const FAKE_SUPABASE = `
export function createClient() {
  const KEY = 'fake-session';
  const listeners = new Set();
  const users = JSON.parse(localStorage.getItem('fake-users') || '{}');
  const profiles = JSON.parse(localStorage.getItem('fake-profiles') || '{}');
  const save = () => { localStorage.setItem('fake-users', JSON.stringify(users)); localStorage.setItem('fake-profiles', JSON.stringify(profiles)); };
  const getSession = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  const setSession = (s) => { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); };
  const emit = (ev, s) => listeners.forEach((cb) => cb(ev, s));
  const fail = (msg, status) => ({ error: Object.assign(new Error(msg), { status }) });
  const makeUser = (email, name, anon) => {
    const id = 'u' + Math.random().toString(36).slice(2, 8);
    profiles[id] = { id, display_name: name || (email ? email.split('@')[0] : 'Convidado') };
    return { id, email: email || null, is_anonymous: !!anon, identities: anon ? [] : [{}] };
  };
  window.__fake = {
    emit,
    set confirmRequired(v) { localStorage.setItem('fake-confirm', v ? '1' : ''); },
    log: [],
  };
  const sessionFor = (user) => ({ user, access_token: 'x' });
  return {
    auth: {
      onAuthStateChange(cb) {
        listeners.add(cb);
        setTimeout(() => cb('INITIAL_SESSION', getSession()), 0);
        return { data: { subscription: { unsubscribe() { listeners.delete(cb); } } } };
      },
      async signInAnonymously({ options } = {}) {
        if (localStorage.getItem('fake-anon-disabled')) return fail('Anonymous sign-ins are disabled', 422);
        const user = makeUser(null, options?.data?.display_name, true); save();
        const s = sessionFor(user); setSession(s); emit('SIGNED_IN', s); return { data: { session: s }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const u = users[email];
        if (!u || u.password !== password) return fail('Invalid login credentials', 400);
        if (u.unconfirmed) return fail('Email not confirmed', 400);
        const s = sessionFor(u.user); setSession(s); emit('SIGNED_IN', s); return { data: { session: s }, error: null };
      },
      async signUp({ email, password, options }) {
        if (users[email]) return { data: { user: { identities: [] }, session: null }, error: null };
        const user = makeUser(email, options?.data?.display_name, false);
        const needs = !!localStorage.getItem('fake-confirm');
        users[email] = { password, user, unconfirmed: needs }; save();
        if (needs) return { data: { user, session: null }, error: null };
        const s = sessionFor(user); setSession(s); emit('SIGNED_IN', s); return { data: { user, session: s }, error: null };
      },
      async signInWithOAuth({ provider, options }) { window.__fake.log.push(['oauth', provider, options.redirectTo]); return { data: {}, error: null }; },
      async resetPasswordForEmail(email, o) { window.__fake.log.push(['reset', email, o.redirectTo]); return { data: {}, error: null }; },
      async updateUser({ password }) {
        if (password === 'mesmasenha1') return fail('New password should be different from the old password. same password', 422);
        window.__fake.log.push(['updateUser', password]); emit('USER_UPDATED', getSession()); return { data: {}, error: null };
      },
      async signOut() { setSession(null); emit('SIGNED_OUT', null); return { error: null }; },
    },
    from(table) {
      const q = { table, op: 'select', patch: null, id: null };
      const api = {
        select() { return api; },
        update(patch) { q.op = 'update'; q.patch = patch; return api; },
        eq(_c, v) { q.id = v; return api; },
        async maybeSingle() {
          if (localStorage.getItem('fake-no-profile')) return { data: null, error: null };
          const row = profiles[q.id];
          if (q.op === 'update' && row) { Object.assign(row, q.patch); save(); }
          return { data: row || null, error: null };
        },
      };
      return api;
    },
  };
}
`;

const CONFIGURED = `export const SUPABASE_URL='https://fake.supabase.co'; export const SUPABASE_ANON_KEY='eyJfakefakefakefakefakefakefake';`;

const browser = await chromium.launch();
let failures = 0;
const results = [];
async function scenario(name, fn, { device = 'Pixel 7', configured = true, allowedErrors = [] } = {}) {
  const ctx = await browser.newContext(device === 'desktop' ? { viewport: { width: 1280, height: 800 } } : { ...devices[device] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_SUPABASE }));
  if (configured) await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CONFIGURED }));
  try {
    await fn(page, ctx);
    const unexpected = errors.filter((e) => !allowedErrors.some((re) => re.test(e)));
    assert.deepEqual(unexpected, [], 'erros no console: ' + unexpected.join(' | '));
    results.push(['PASSOU', name]);
  } catch (e) {
    failures++;
    results.push(['FALHOU', name + ' -> ' + e.message.split('\n')[0]]);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'falha-' + name.replace(/\W+/g, '_') + '.png') });
  } finally {
    await ctx.close();
  }
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const visible = (page, screen) => page.locator(`[data-screen="${screen}"]`).isVisible();

// 1
await scenario('sem config.js preenchido mostra aviso de configuração', async (page) => {
  await page.goto(BASE);
  await page.locator('[data-screen="config"]').waitFor({ state: 'visible' });
  assert.equal(await visible(page, 'entrar'), false);
}, { configured: false });

// 2
await scenario('sem login, qualquer rota cai em "entrar" (inclusive #/mesa)', async (page) => {
  await page.goto(BASE + '#/mesa');
  await page.locator('[data-screen="entrar"]').waitFor({ state: 'visible' });
  assert.equal(new URL(page.url()).hash, '#/entrar');
  assert.equal(await visible(page, 'mesa'), false);
  await shot(page, '1-entrar-mobile');
});

// 3
await scenario('fluxo de convidado: validação, entrada, sair, sessão persiste', async (page) => {
  await page.goto(BASE);
  await page.locator('#tab-convidado').click();
  await page.locator('#btn-convidado-enviar').click();
  assert.match(await page.locator('#convidado-erro').innerText(), /Informe um nome/);
  await page.locator('#convidado-nome').fill('  Aria   Vento ');
  await page.locator('#btn-convidado-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#home-nome').innerText(), 'Aria Vento');
  assert.equal(await page.locator('#home-tipo').innerText(), 'Convidado');
  assert.equal(await page.locator('#home-avatar').innerText(), 'A');
  assert.equal(await page.locator('#tile-campanhas').isVisible(), false, 'convidado não vê campanhas');
  await shot(page, '2-inicio-convidado');
  await page.reload();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#home-nome').innerText(), 'Aria Vento');
  await page.locator('#btn-sair').click();
  await page.locator('[data-screen="entrar"]').waitFor({ state: 'visible' });
});

// 4
await scenario('convidado desativado no Supabase mostra mensagem clara', async (page) => {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('fake-anon-disabled', '1'));
  await page.locator('#tab-convidado').click();
  await page.locator('#convidado-nome').fill('Zed');
  await page.locator('#btn-convidado-enviar').click();
  await page.waitForFunction(() => document.querySelector('#convidado-erro').textContent.includes('não está ativado'));
}, { allowedErrors: [/Anonymous sign-ins are disabled/] });

// 5
await scenario('conta: cadastro com confirmação, erros e login', async (page) => {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('fake-confirm', '1'));
  await page.locator('#btn-alternar-modo').click();
  assert.equal(await page.locator('#field-nome').isVisible(), true);
  await page.locator('#btn-conta-enviar').click();
  assert.match(await page.locator('#conta-erro').innerText(), /e-mail/i);
  await page.locator('#conta-email').fill('mestre@exemplo.com');
  await page.locator('#conta-senha').fill('curta');
  await page.locator('#btn-conta-enviar').click();
  assert.match(await page.locator('#conta-erro').innerText(), /8 caracteres/);
  await page.locator('#conta-senha').fill('senhaboa123');
  await page.locator('#conta-nome').fill('');
  await page.locator('#btn-conta-enviar').click();
  assert.match(await page.locator('#conta-erro').innerText(), /Informe um nome/);
  await page.locator('#conta-nome').fill('Mestre Orion');
  await page.locator('#btn-conta-enviar').click();
  await page.waitForFunction(() => document.querySelector('#conta-info').textContent.includes('confirmação'));
  assert.equal(await page.locator('#btn-conta-enviar').innerText(), 'Entrar', 'volta ao modo entrar');
  // e-mail ainda não confirmado
  await page.locator('#conta-senha').fill('senhaboa123');
  await page.locator('#btn-conta-enviar').click();
  await page.waitForFunction(() => document.querySelector('#conta-erro').textContent.includes('Confirme seu e-mail'));
  // senha errada
  await page.evaluate(() => { const u = JSON.parse(localStorage.getItem('fake-users')); u['mestre@exemplo.com'].unconfirmed = false; localStorage.setItem('fake-users', JSON.stringify(u)); });
  await page.reload(); // o cliente simulado lê os usuários ao iniciar (simula o clique no link do e-mail)
  await page.locator('#conta-email').fill('mestre@exemplo.com');
  await page.locator('#conta-senha').fill('errada1234');
  await page.locator('#btn-conta-enviar').click();
  await page.waitForFunction(() => document.querySelector('#conta-erro').textContent.includes('incorretos'));
  // login certo
  await page.locator('#conta-senha').fill('senhaboa123');
  await page.locator('#btn-conta-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#home-nome').innerText(), 'Mestre Orion');
  assert.equal(await page.locator('#home-tipo').innerText(), 'mestre@exemplo.com');
  assert.equal(await page.locator('#tile-campanhas').isVisible(), true, 'conta vê campanhas');
  await shot(page, '5-inicio-conta');
}, { allowedErrors: [/Email not confirmed/, /Invalid login credentials/] });

// 6
await scenario('e-mail já cadastrado é avisado no cadastro', async (page) => {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('fake-users', JSON.stringify({ 'a@b.co': { password: 'x', user: { id: 'u1' } } })));
  await page.reload(); // o cliente simulado lê os usuários ao iniciar
  await page.locator('#btn-alternar-modo').click();
  await page.locator('#conta-nome').fill('Ana');
  await page.locator('#conta-email').fill('a@b.co');
  await page.locator('#conta-senha').fill('senhaboa123');
  await page.locator('#btn-conta-enviar').click();
  await page.waitForFunction(() => document.querySelector('#conta-erro').textContent.includes('Já existe'));
}, { allowedErrors: [/User already registered/] });

// 7
await scenario('Google e "esqueci a senha" chamam o Supabase com a URL certa', async (page) => {
  await page.goto(BASE);
  await page.locator('#btn-google').click();
  await page.locator('#btn-esqueci').click();
  assert.match(await page.locator('#conta-erro').innerText(), /Digite seu e-mail/);
  await page.locator('#conta-email').fill('mestre@exemplo.com');
  await page.locator('#btn-esqueci').click();
  await page.waitForFunction(() => document.querySelector('#conta-info').textContent.includes('link'));
  const log = await page.evaluate(() => window.__fake.log);
  assert.deepEqual(log[0], ['oauth', 'google', BASE]);
  assert.deepEqual(log[1], ['reset', 'mestre@exemplo.com', BASE]);
});

// 8
await scenario('editar nome, mesa (painel, abas, voltar do navegador)', async (page) => {
  await page.goto(BASE);
  await page.locator('#tab-convidado').click();
  await page.locator('#convidado-nome').fill('Bruno');
  await page.locator('#btn-convidado-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });

  await page.locator('#btn-editar-nome').click();
  await page.locator('#input-nome').fill('<b>x</b>');
  await page.locator('#btn-nome-salvar').click();
  assert.match(await page.locator('#nome-erro').innerText(), /não permitidos/);
  await page.locator('#input-nome').fill('Bruno Sombra');
  await page.locator('#btn-nome-salvar').click();
  await page.waitForFunction(() => document.querySelector('#home-nome').textContent === 'Bruno Sombra');
  assert.equal(await page.locator('#dlg-nome').evaluate((d) => d.open), false);

  await page.locator('#btn-ver-mesa').click();
  await page.locator('[data-screen="mesa"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#painel').isVisible(), false, 'painel começa recolhido');
  const disabled = await page.locator('#toolbar .tool').evaluateAll((els) => els.every((e) => e.disabled));
  assert.equal(disabled, true, 'ferramentas ainda desativadas (não fingem funcionar)');
  await page.locator('#btn-painel').click();
  assert.equal(await page.locator('#painel').isVisible(), true);
  assert.equal(await page.locator('#btn-painel').getAttribute('aria-expanded'), 'true');
  await page.locator('[data-ptab="cena"]').click();
  assert.equal(await page.locator('[data-ppane="cena"]').isVisible(), true);
  assert.equal(await page.locator('[data-ppane="mapas"]').isVisible(), false);
  await shot(page, '3-mesa-painel-mobile');
  await page.locator('#btn-painel').click();
  assert.equal(await page.locator('#painel').isVisible(), false);
  await page.goBack();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  await page.locator('#btn-ver-mesa').click();
  await page.locator('#btn-mesa-voltar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
});

// 9
await scenario('perfil ausente (SQL não rodou) não quebra o início', async (page) => {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('fake-no-profile', '1'));
  await page.locator('#tab-convidado').click();
  await page.locator('#convidado-nome').fill('Caio');
  await page.locator('#btn-convidado-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#home-nome').innerText(), 'Jogador');
  await page.locator('#btn-editar-nome').click();
  await page.locator('#input-nome').fill('Caio Novo');
  await page.locator('#btn-nome-salvar').click();
  await page.waitForFunction(() => document.querySelector('#nome-erro').textContent.includes('SQL de perfis'));
}, { allowedErrors: [/Perfil não encontrado/] });

// 10
await scenario('recuperação de senha: prende na tela de nova senha até concluir', async (page) => {
  await page.goto(BASE);
  await page.locator('#tab-convidado').click();
  await page.locator('#convidado-nome').fill('Duda');
  await page.locator('#btn-convidado-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
  await page.evaluate(() => window.__fake.emit('PASSWORD_RECOVERY', JSON.parse(localStorage.getItem('fake-session'))));
  await page.locator('[data-screen="redefinir"]').waitFor({ state: 'visible' });
  await page.evaluate(() => { location.hash = '#/mesa'; });
  await page.locator('[data-screen="redefinir"]').waitFor({ state: 'visible' });
  await page.locator('#nova-senha').fill('curta');
  await page.locator('#btn-redefinir-enviar').click();
  assert.match(await page.locator('#redefinir-erro').innerText(), /8 caracteres/);
  await page.locator('#nova-senha').fill('mesmasenha1');
  await page.locator('#btn-redefinir-enviar').click();
  await page.waitForFunction(() => document.querySelector('#redefinir-erro').textContent.includes('diferente'));
  await page.locator('#nova-senha').fill('senhanova123');
  await page.locator('#btn-redefinir-enviar').click();
  await page.locator('[data-screen="inicio"]').waitFor({ state: 'visible' });
}, { allowedErrors: [/same password/] });

// 11
await scenario('sem internet aparece o aviso e some ao voltar', async (page, ctx) => {
  await page.goto(BASE);
  await page.locator('[data-screen="entrar"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#offline-banner').isVisible(), false);
  await ctx.setOffline(true);
  await page.locator('#offline-banner').waitFor({ state: 'visible' });
  await ctx.setOffline(false);
  await page.locator('#offline-banner').waitFor({ state: 'hidden' });
});

// 12
await scenario('mobile: sem rolagem horizontal e alvos de toque >= 44px', async (page) => {
  await page.goto(BASE);
  await page.locator('[data-screen="entrar"]').waitFor({ state: 'visible' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0, 'rolagem horizontal');
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('[data-screen="entrar"] button, [data-screen="entrar"] input')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => [e.id || e.textContent.trim(), Math.round(e.getBoundingClientRect().height)])
      .filter(([, h]) => h < 44));
  assert.deepEqual(small, [], 'alvos pequenos: ' + JSON.stringify(small));
});

// 13
await scenario('computador: barra de ferramentas à esquerda e painel lateral de 320px', async (page) => {
  await page.goto(BASE);
  await page.locator('#tab-convidado').click();
  await page.locator('#convidado-nome').fill('Eva');
  await page.locator('#btn-convidado-enviar').click();
  await page.locator('#btn-ver-mesa').click();
  await page.locator('[data-screen="mesa"]').waitFor({ state: 'visible' });
  await page.locator('#btn-painel').click();
  const g = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { tool: r('#toolbar'), stage: r('#stage'), panel: r('#painel') };
  });
  assert.ok(g.tool.width < 100 && g.tool.x < 5, 'barra à esquerda');
  assert.ok(Math.abs(g.panel.width - 320) < 2, 'painel 320px, veio ' + g.panel.width);
  assert.ok(g.panel.x > g.stage.x, 'painel à direita do mapa');
  await shot(page, '4-mesa-desktop');
}, { device: 'desktop' });

await browser.close();
server.close();

for (const [status, name] of results) console.log(status.padEnd(7), name);
console.log(`\n${results.length - failures}/${results.length} cenários passaram.`);
process.exit(failures ? 1 : 0);
