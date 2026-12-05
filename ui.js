// Utilidades de interface compartilhadas pelos módulos.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function toast(message, kind = 'info', ms = 4000) {
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message; // textContent: nunca interpreta HTML
  host.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Desativa o botão e troca o texto durante uma operação assíncrona.
export async function withBusy(button, busyLabel, fn) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    return await fn();
  } finally {
    button.disabled = false;
    // Só restaura o texto se ninguém o trocou durante a operação (ex.: alternar entrar/criar conta).
    if (button.textContent === busyLabel) button.textContent = original;
  }
}

export function showMessage(el, text) {
  el.textContent = text || '';
  el.hidden = !text;
}
