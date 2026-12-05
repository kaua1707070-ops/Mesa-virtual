// Estrutura da mesa (Etapa 1): painel recolhível e barra de ferramentas.
// O mapa, a grade, os tokens e as ferramentas reais chegam nas próximas etapas;
// por isso os botões de ferramenta aparecem desativados.
import { $, $$ } from './ui.js';

export function initTable({ onBack }) {
  const panel = $('#painel');
  const toggle = $('#btn-painel');

  function setPanel(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setPanel(panel.hidden));
  $('#btn-mesa-voltar').addEventListener('click', onBack);

  $$('[data-ptab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('[data-ptab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      $$('[data-ppane]').forEach((p) => { p.hidden = p.dataset.ppane !== tab.dataset.ptab; });
    });
  });

  // Ao entrar na mesa, o painel começa recolhido para dar espaço ao mapa.
  return { reset: () => setPanel(false) };
}
