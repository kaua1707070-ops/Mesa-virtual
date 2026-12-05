// Cliente do Supabase. É o único lugar que importa a biblioteca externa.
// Versão fixa para evitar mudanças inesperadas. Para não depender de CDN,
// você pode baixar o arquivo e trocar esta URL por um caminho local (veja SETUP.md).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { isConfigured } from './util.js';

let client = null;

export function configured() {
  return isConfigured(SUPABASE_URL, SUPABASE_ANON_KEY);
}

export function db() {
  if (!client) {
    if (!configured()) throw new Error('Supabase não configurado');
    client = createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true, // conclui o login do Google / links de e-mail
        flowType: 'pkce',
      },
    });
  }
  return client;
}

// URL para onde o Supabase devolve o usuário (login do Google, confirmação de e-mail).
// Precisa estar na lista "Redirect URLs" do projeto (veja SETUP.md).
export function appUrl() {
  return `${location.origin}${location.pathname}`;
}
