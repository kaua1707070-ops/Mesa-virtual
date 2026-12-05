# RPG TABLE: configuração da Etapa 1

Esta etapa entrega: login (e-mail, Google e convidado), perfis, navegação, a estrutura da mesa (painel recolhível e barra de ferramentas) e o app instalável no celular. Mapas, salas e tokens vêm nas próximas etapas.

Você vai precisar de contas gratuitas no **Supabase**, no **GitHub** e na **Vercel**. O login com Google também exige o **Google Cloud**.

---

## 1. Criar o projeto no Supabase

1. Entre em supabase.com e crie um projeto (guarde a senha do banco).
2. Abra **Project Settings > API** e copie a **Project URL** e a chave **anon / publishable**.
3. Abra o arquivo `js/config.js` e cole os dois valores.
   - A chave `anon` pode ficar no código. A `service_role` **nunca** deve ser colocada em nenhum arquivo deste projeto.

## 2. Criar a tabela de perfis

1. No Supabase, abra **SQL Editor > New query**.
2. Cole o conteúdo de `supabase/001_profiles.sql` e clique em **Run**.
3. Pode executar de novo sem problema (o script é repetível).

O que ele faz: cria `profiles` com RLS (cada pessoa só lê e edita o próprio perfil, e só o nome), e um gatilho que cria o perfil automaticamente em todo cadastro, login com Google ou entrada de convidado.

## 3. Ativar as formas de login

Em **Authentication** (o menu pode aparecer como *Sign In / Providers*):

**Convidado (obrigatório para jogadores sem conta)**
- Ative **Allow anonymous sign-ins**.

**E-mail e senha**
- O provedor *Email* já vem ativo.
- Por padrão o Supabase exige **confirmar o e-mail**, e o servidor de e-mail padrão tem limite baixo de envios por hora. Para um grupo de amigos, o mais simples é **desligar "Confirm email"** no provedor *Email*. Se deixar ligado, use o login com Google para quem for criar conta.

**Google**
1. No Google Cloud Console, crie um **OAuth client ID** do tipo **Web application**.
2. Em **Authorized JavaScript origins**, coloque o endereço do seu site (o da Vercel, passo 5).
3. Em **Authorized redirect URIs**, coloque a *Callback URL* que o Supabase mostra na página do provedor Google (**Authentication > Providers > Google**).
4. Copie o Client ID e o Client Secret para essa mesma página do Supabase e ative o provedor.

**URLs permitidas** (**Authentication > URL Configuration**)
- **Site URL**: o endereço do seu site na Vercel, por exemplo `https://rpg-table.vercel.app`.
- **Redirect URLs**: adicione `https://rpg-table.vercel.app/**` e, para testar no computador, `http://localhost:3000/**`.
- Sem isso, o login com Google e os links de e-mail não voltam para o app.

**Observações importantes**
- **Não ative CAPTCHA** no Supabase por enquanto. O app ainda não envia o token de CAPTCHA, e o cadastro e o login de convidado passariam a falhar.
- O limite padrão de logins anônimos é por endereço de IP (30 por hora). Vários amigos na mesma rede podem bater nele. Se acontecer, aumente em **Authentication > Rate Limits**.
- Convidados antigos não são apagados sozinhos. O final do arquivo SQL traz uma linha de limpeza opcional.

## 4. Testar no computador (opcional)

Na pasta do projeto, rode um servidor estático, por exemplo:

```
npx serve -l 3000
```

ou `python3 -m http.server 3000`, e abra `http://localhost:3000`. Não abra o `index.html` com duplo clique: os módulos JavaScript exigem um servidor.

## 5. Publicar na Vercel

1. Crie um repositório no GitHub e envie a pasta do projeto.
2. Na Vercel, **Add New > Project**, importe o repositório.
3. Em *Framework Preset* escolha **Other**. Não precisa de comando de build nem de pasta de saída.
4. Publique. O endereço gerado é o que vai nos passos do Google e das URLs permitidas acima.
5. O plano gratuito (Hobby) da Vercel é para uso pessoal e não comercial, o que serve para jogar com amigos.

## 6. Instalar no celular

No Chrome do Android, abra o site e use **Instalar app** / **Adicionar à tela inicial**. O app abre em tela cheia.

## 7. Dependência externa

O único código de terceiros é o `@supabase/supabase-js` (versão 2.45.4), carregado da CDN jsDelivr em `js/supabase.js`. Para não depender da CDN, baixe o arquivo para dentro do projeto e troque a URL do `import` por um caminho local.

---

## Lista de conferência no Android (o que só você consegue testar)

- [ ] Entrar como convidado com um nome e ver a tela inicial.
- [ ] Fechar o navegador, abrir de novo e continuar logado.
- [ ] Criar conta por e-mail e entrar.
- [ ] Entrar com Google e voltar ao app logado.
- [ ] Editar o nome e ver a mudança.
- [ ] "Esqueci minha senha": receber o e-mail, abrir o link **no mesmo navegador** e criar a nova senha.
- [ ] Abrir "Ver estrutura da mesa", abrir e fechar o painel, trocar as abas, usar o botão voltar do celular.
- [ ] Instalar o app e abrir pela tela inicial.
- [ ] No Supabase, em **Table Editor > profiles**, conferir que cada login gerou uma linha.
- [ ] Conferir a segurança: com dois usuários diferentes, nenhum deve conseguir ler o perfil do outro.

## Testes automáticos incluídos

- `node tests/util.test.mjs`: validações, rotas e mensagens de erro (funções puras).
- `node tests/e2e.mjs`: abre o app no Chromium (celular e computador) com um Supabase **simulado** e testa telas, formulários e navegação. Não prova que o login real, o Google, o e-mail ou o RLS funcionam: isso depende do seu projeto e está na lista acima.
