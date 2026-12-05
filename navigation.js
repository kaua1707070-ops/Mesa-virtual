// Navegação entre telas por hash (#/entrar, #/inicio, #/mesa, #/redefinir).
// O botão "voltar" do celular funciona porque cada tela é uma entrada no histórico.
import { parseRoute } from './util.js';
import { $, $$ } from './ui.js';

let guard = (requested) => requested || 'inicio';
let onEnter = () => {};

export function initNavigation(options) {
  guard = options.guard;
  onEnter = options.onEnter || onEnter;
  window.addEventListener('hashchange', render);
  render();
}

export function go(route, { replace = false } = {}) {
  const target = `#/${route}`;
  if (location.hash === target) return render();
  if (replace) location.replace(target); else location.hash = target;
}

// Reavalia a rota atual (por exemplo, depois de entrar ou sair).
export function refresh() {
  render();
}

export function showScreen(name) {
  $$('[data-screen]').forEach((el) => { el.hidden = el.dataset.screen !== name; });
}

function render() {
  const requested = parseRoute(location.hash);
  const target = guard(requested);
  if (target !== requested) {
    location.replace(`#/${target}`); // dispara hashchange e renderiza de novo
    return;
  }
  showScreen(target);
  window.scrollTo(0, 0);
  onEnter(target);
}
