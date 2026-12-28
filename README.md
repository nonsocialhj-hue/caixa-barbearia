# Caixa da barbearia

Fechamento de caixa diário, com um login para cada barbearia. O site roda no GitHub Pages e guarda os dados no Supabase.

## Colocar no ar

1. **Supabase:** crie um projeto só para este app. Em *SQL Editor › New query*, cole o arquivo `supabase/schema.sql` inteiro e clique em *Run*.
2. **Chaves:** copie a *Project URL* e a chave *publishable* (ou *anon*) para o `config.js`. Nunca use a chave *secret* nem a *service_role*.
3. **GitHub Pages:** em *Settings › Pages*, escolha *Deploy from a branch*, `main`, pasta `/ (root)`.
4. **Endereço do login:** no Supabase, em *Authentication › URL Configuration*, coloque o endereço do site em *Site URL* e em *Redirect URLs*.
5. **E-mails:** o envio padrão do Supabase serve só para teste. Para começar sem ele, desligue *Confirm email* em *Authentication › Sign In / Providers*, na seção *User Signups*. Para o "Esqueci a senha" chegar a todos, configure um SMTP próprio.

## Quem pode criar conta

Qualquer pessoa com o endereço do site consegue criar uma conta, sempre vazia e separada das outras. Para liberar só quem você escolher, desligue *Allow new users to sign up* no Supabase e crie os logins em *Authentication › Users*.

## Arquivos

- `index.html`: telas e visual
- `app.js`: lançamentos, fechamento, alertas, contas, mês e gráficos
- `conta.js`: login e gravação no Supabase
- `config.js`: endereço e chave pública do projeto
- `supabase/schema.sql`: tabelas e regras que isolam cada login
- `vendor/`: biblioteca supabase-js 2.120.0
