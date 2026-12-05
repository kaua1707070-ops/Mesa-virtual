// Autenticação: conta (e-mail/Google), convidado (login anônimo), recuperação de senha e perfil.
import { db, appUrl } from './supabase.js';

export async function signUpEmail({ email, password, displayName }) {
  const { data, error } = await db().auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName }, emailRedirectTo: appUrl() },
  });
  if (error) throw error;
  // Com e-mail já cadastrado, o Supabase não dá erro (evita revelar quem tem conta):
  // devolve um usuário sem identidades.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    const err = new Error('User already registered');
    throw err;
  }
  // Sem sessão = o projeto exige confirmação por e-mail.
  return { needsConfirmation: !data.session };
}

export async function signInEmail({ email, password }) {
  const { error } = await db().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signInGoogle() {
  const { error } = await db().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appUrl() },
  });
  if (error) throw error;
}

export async function signInGuest(displayName) {
  const { error } = await db().auth.signInAnonymously({ options: { data: { display_name: displayName } } });
  if (error) throw error;
}

export async function sendPasswordReset(email) {
  const { error } = await db().auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  if (error) throw error;
}

export async function setNewPassword(password) {
  const { error } = await db().auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await db().auth.signOut();
  if (error) throw error;
}

// ----- Perfil (tabela public.profiles; criada por trigger no cadastro) -----

export async function loadProfile(userId) {
  const { data, error } = await db()
    .from('profiles')
    .select('id, display_name')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data; // pode ser null se o SQL de perfis ainda não foi executado
}

export async function updateDisplayName(userId, displayName) {
  const { data, error } = await db()
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', userId)
    .select('id, display_name')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Perfil não encontrado');
  return data;
}
