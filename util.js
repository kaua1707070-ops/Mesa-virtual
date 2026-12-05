// Funções puras (sem DOM e sem rede). Testadas em tests/util.test.mjs.

export const MAX_NAME = 30;
export const MIN_PASSWORD = 8;

export function normalizeName(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

export function validateName(raw) {
  const value = normalizeName(raw);
  if (!value) return { ok: false, error: 'Informe um nome.' };
  if (value.length > MAX_NAME) return { ok: false, error: `Use no máximo ${MAX_NAME} caracteres.` };
  if (/[\u0000-\u001f<>]/.test(value)) return { ok: false, error: 'O nome tem caracteres não permitidos.' };
  return { ok: true, value };
}

export function validateEmail(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return { ok: false, error: 'Informe o e-mail.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { ok: false, error: 'E-mail inválido.' };
  return { ok: true, value };
}

export function validatePassword(raw) {
  const value = String(raw ?? '');
  if (value.length < MIN_PASSWORD) return { ok: false, error: `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.` };
  return { ok: true, value };
}

export function initial(name) {
  const n = normalizeName(name);
  return n ? Array.from(n)[0].toUpperCase() : '?';
}

// Rotas conhecidas. "redefinir" só é aceita quando o usuário veio de um link de recuperação.
export const ROUTES = ['entrar', 'inicio', 'mesa', 'redefinir'];

export function parseRoute(hash) {
  const m = /^#\/([a-z]+)\/?$/.exec(String(hash ?? ''));
  return m && ROUTES.includes(m[1]) ? m[1] : null;
}

// Decide para onde ir. Pura: recebe o estado e devolve o nome da rota final.
export function resolveRoute(requested, { loggedIn, recovery }) {
  if (recovery && loggedIn) return 'redefinir';
  if (!loggedIn) return 'entrar';
  if (requested === 'mesa') return 'mesa';
  return 'inicio';
}

// Converte erros do Supabase/rede em mensagens claras em português.
export function friendlyError(err) {
  const msg = String(err?.message ?? err ?? '').toLowerCase();
  const status = err?.status;
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
    return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  }
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja a caixa de entrada e o spam).';
  if (msg.includes('already registered') || msg.includes('already been registered')) return 'Já existe uma conta com esse e-mail.';
  if (msg.includes('anonymous sign-ins are disabled')) return 'O login de convidado não está ativado no Supabase (veja SETUP.md).';
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) return 'O login com Google não está ativado no Supabase (veja SETUP.md).';
  if (status === 429 || msg.includes('rate limit') || msg.includes('too many')) return 'Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.';
  if (msg.includes('password') && msg.includes('characters')) return 'A senha é curta demais.';
  if (msg.includes('same password')) return 'A nova senha precisa ser diferente da atual.';
  return 'Algo deu errado. Tente novamente.';
}

// A configuração só vale se parecer um projeto Supabase de verdade.
export function isConfigured(url, key) {
  return typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url.trim())
    && typeof key === 'string' && key.trim().length > 20 && !key.includes('COLE_AQUI');
}
