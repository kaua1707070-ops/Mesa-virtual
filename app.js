// Ponto de entrada: liga sessão, navegação e telas.
import { configured, db } from './supabase.js';
import * as auth from './auth.js';
import { initNavigation, go, refresh, showScreen } from './navigation.js';
import { initTable } from './table.js';
import { $, $$, toast, withBusy, showMessage } from './ui.js';
import {
  validateName, validateEmail, validatePassword, normalizeName,
  initial, resolveRoute, friendlyError,
} from './util.js';

const state = {
  session: null,
  profile: null,
  recovery: false, // true quando o usuário veio de um link de recuperação de senha
  mode: 'login',   // 'login' | 'signup' na aba "Entrar com conta"
};

const isGuest = () => Boolean(state.session?.user?.is_anonymous);

// ---------- Inicialização ----------

boot();
registerServiceWorker();

async function boot() {
  setupConnectivity();

  if (!configured()) {
    showScreen('config');
    return;
  }

  bindAuthScreen();
  bindHome();
  bindRecovery();
  const table = initTable({ onBack: () => go('inicio') });

  // Assina ANTES de qualquer outra chamada, para não perder eventos como PASSWORD_RECOVERY.
  const firstEvent = new Promise((resolve) => {
    db().auth.onAuthStateChange((event, session) => {
      state.session = session;
      if (event === 'PASSWORD_RECOVERY') state.recovery = true;
      if (event === 'SIGNED_OUT') { state.profile = null; state.recovery = false; }
      resolve();
      // Não chamar o Supabase dentro deste callback (risco de travar): adiar.
      setTimeout(() => onSessionChanged(event), 0);
    });
  });
  await firstEvent;

  cleanOAuthParams();

  initNavigation({
    guard: (requested) => resolveRoute(requested, { loggedIn: Boolean(state.session), recovery: state.recovery }),
    onEnter: (route) => { if (route === 'inicio') renderHome(); if (route === 'mesa') table.reset(); },
  });
}

async function onSessionChanged(event) {
  if (state.session && event !== 'TOKEN_REFRESHED') {
    try {
      state.profile = await auth.loadProfile(state.session.user.id);
    } catch (err) {
      console.error(err);
      state.profile = null;
    }
  }
  refresh();
  renderHome();
}

// Remove ?code=... e erros de OAuth da barra de endereço depois de processados.
function cleanOAuthParams() {
  const params = new URLSearchParams(location.search);
  const oauthError = params.get('error_description') || params.get('error');
  if (oauthError) toast('Não foi possível concluir o login. Tente de novo.', 'error', 6000);
  if (params.has('code') || params.has('error') || params.has('error_description')) {
    history.replaceState(null, '', location.pathname + location.hash);
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const secure = location.protocol === 'https:' || location.hostname === 'localhost';
  if (!secure) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker não registrado', err));
  });
}

function setupConnectivity() {
  const banner = $('#offline-banner');
  const update = () => { banner.hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

// ---------- Tela: entrar ----------

function bindAuthScreen() {
  // Abas Conta / Convidado
  $$('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.tab;
      $$('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      $('#pane-conta').hidden = name !== 'conta';
      $('#pane-convidado').hidden = name !== 'convidado';
    });
  });

  applyMode();
  $('#btn-alternar-modo').addEventListener('click', () => {
    state.mode = state.mode === 'login' ? 'signup' : 'login';
    applyMode();
  });

  $('#btn-google').addEventListener('click', (e) => withBusy(e.currentTarget, 'Abrindo Google…', async () => {
    try { await auth.signInGoogle(); } catch (err) { showMessage($('#conta-erro'), friendlyError(err)); console.error(err); }
  }));

  $('#form-conta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('#conta-erro');
    const infoEl = $('#conta-info');
    showMessage(errorEl, ''); showMessage(infoEl, '');

    const email = validateEmail($('#conta-email').value);
    if (!email.ok) return showMessage(errorEl, email.error);
    const password = validatePassword($('#conta-senha').value);
    if (!password.ok && state.mode === 'signup') return showMessage(errorEl, password.error);
    if (!$('#conta-senha').value) return showMessage(errorEl, 'Informe a senha.');

    let displayName = null;
    if (state.mode === 'signup') {
      const name = validateName($('#conta-nome').value);
      if (!name.ok) return showMessage(errorEl, name.error);
      displayName = name.value;
    }

    await withBusy($('#btn-conta-enviar'), 'Aguarde…', async () => {
      try {
        if (state.mode === 'signup') {
          const { needsConfirmation } = await auth.signUpEmail({ email: email.value, password: password.value, displayName });
          if (needsConfirmation) {
            showMessage(infoEl, 'Conta criada! Enviamos um e-mail de confirmação. Confirme e depois entre.');
            state.mode = 'login'; applyMode();
          }
        } else {
          await auth.signInEmail({ email: email.value, password: $('#conta-senha').value });
        }
      } catch (err) {
        console.error(err);
        showMessage(errorEl, friendlyError(err));
      }
    });
  });

  $('#btn-esqueci').addEventListener('click', async () => {
    const errorEl = $('#conta-erro');
    const infoEl = $('#conta-info');
    showMessage(errorEl, ''); showMessage(infoEl, '');
    const email = validateEmail($('#conta-email').value);
    if (!email.ok) return showMessage(errorEl, 'Digite seu e-mail acima e toque em "Esqueci minha senha".');
    try {
      await auth.sendPasswordReset(email.value);
      showMessage(infoEl, 'Se existir uma conta com esse e-mail, você receberá um link para criar a nova senha.');
    } catch (err) {
      console.error(err);
      showMessage(errorEl, friendlyError(err));
    }
  });

  $('#form-convidado').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('#convidado-erro');
    showMessage(errorEl, '');
    const name = validateName($('#convidado-nome').value);
    if (!name.ok) return showMessage(errorEl, name.error);
    await withBusy($('#btn-convidado-enviar'), 'Entrando…', async () => {
      try { await auth.signInGuest(name.value); } catch (err) { console.error(err); showMessage(errorEl, friendlyError(err)); }
    });
  });
}

function applyMode() {
  const signup = state.mode === 'signup';
  $('#field-nome').hidden = !signup;
  $('#btn-conta-enviar').textContent = signup ? 'Criar conta' : 'Entrar';
  $('#btn-alternar-modo').textContent = signup ? 'Já tem conta? Entrar' : 'Não tem conta? Criar conta';
  $('#btn-esqueci').hidden = signup;
  $('#conta-senha').autocomplete = signup ? 'new-password' : 'current-password';
  showMessage($('#conta-erro'), '');
}

// ---------- Tela: nova senha ----------

function bindRecovery() {
  $('#form-redefinir').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('#redefinir-erro');
    showMessage(errorEl, '');
    const password = validatePassword($('#nova-senha').value);
    if (!password.ok) return showMessage(errorEl, password.error);
    await withBusy($('#btn-redefinir-enviar'), 'Salvando…', async () => {
      try {
        await auth.setNewPassword(password.value);
        state.recovery = false;
        $('#nova-senha').value = '';
        toast('Senha alterada.', 'ok');
        go('inicio', { replace: true });
      } catch (err) {
        console.error(err);
        showMessage(errorEl, friendlyError(err));
      }
    });
  });
}

// ---------- Tela: início ----------

function displayName() {
  return state.profile?.display_name || 'Jogador';
}

function renderHome() {
  if (!state.session) return;
  const name = displayName();
  $('#home-nome').textContent = name;
  $('#home-avatar').textContent = initial(name);
  $('#home-tipo').textContent = isGuest() ? 'Convidado' : (state.session.user.email || 'Conta');
  // Campanhas são só para quem tem conta (o mestre administra campanhas).
  $('#tile-campanhas').hidden = isGuest();
}

function bindHome() {
  $('#btn-sair').addEventListener('click', async () => {
    try { await auth.signOut(); } catch (err) { console.error(err); toast(friendlyError(err), 'error'); }
  });
  $('#btn-ver-mesa').addEventListener('click', () => go('mesa'));

  const dlg = $('#dlg-nome');
  $('#btn-editar-nome').addEventListener('click', () => {
    $('#input-nome').value = displayName();
    showMessage($('#nome-erro'), '');
    dlg.showModal();
  });
  $('#btn-nome-cancelar').addEventListener('click', () => dlg.close());
  $('#form-nome').addEventListener('submit', async (e) => {
    e.preventDefault(); // não deixa o <dialog> fechar antes de salvar
    const name = validateName($('#input-nome').value);
    if (!name.ok) return showMessage($('#nome-erro'), name.error);
    if (name.value === normalizeName(displayName())) return dlg.close();
    await withBusy($('#btn-nome-salvar'), 'Salvando…', async () => {
      try {
        state.profile = await auth.updateDisplayName(state.session.user.id, name.value);
        renderHome();
        dlg.close();
        toast('Nome atualizado.', 'ok');
      } catch (err) {
        console.error(err);
        showMessage($('#nome-erro'), 'Não foi possível salvar o nome. Confira se o SQL de perfis foi executado.');
      }
    });
  });
}
