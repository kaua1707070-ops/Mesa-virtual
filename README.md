# RPG TABLE — Etapa 1

Projeto web estático para publicar na Vercel.

## Publicação
1. Extraia todos os arquivos desta pasta para a raiz do repositório GitHub.
2. No GitHub, envie a estrutura completa, mantendo `index.html`, `css/`, `js/`, `assets/`, `supabase/` e os demais arquivos na raiz.
3. Na Vercel, importe o repositório.
4. Escolha **Other** como framework. Não configure build command nem output directory.
5. Antes de usar login, configure `js/config.js` com a URL e a chave pública (anon/publishable) do seu projeto Supabase.
6. Execute `supabase/001_profiles.sql` no SQL Editor do Supabase.
7. Siga o passo a passo completo em `SETUP.md`.

**Importante:** não envie apenas `index.html`. Ele carrega `css/style.css` e módulos em `js/`, além de arquivos de ícones e manifesto. Mantenha os caminhos e as pastas.

Nunca coloque a chave `service_role` do Supabase no código do navegador.
