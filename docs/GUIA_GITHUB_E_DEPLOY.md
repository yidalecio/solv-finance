# Guia Passo a Passo: GitHub, Supabase, Vercel e Instalação no Celular

Este guia foi feito para você subir o projeto pela primeira vez **sem precisar saber GitHub antes**.

---

## 1. Subir o código para o seu GitHub

1. Crie uma conta gratuita em [github.com](https://github.com) (se ainda não tiver).
2. Clique no **`+`** no canto superior direito → **New repository**.
3. Dê o nome **`solv-finance`**, deixe **Public** (ou Private — o código já está 100% sanitizado!) e **NÃO** marque "Add a README" (já temos um aqui!). Clique em **Create repository**.
4. No terminal, dentro da pasta do projeto, atualize seu nome/e-mail do Git e envie tudo (incluindo a versão `v0.1.0`):

```bash
cd ~/Documentos/PESSOAL/solv-finance

# Configure sua identidade real do GitHub (só na primeira vez)
git config user.name "Seu Nome"
git config user.email "seu-email-do-github@exemplo.com"

# Conecte ao repositório que você acabou de criar (troque SEU_USUARIO e SEU_REPO)
git remote add origin https://github.com/SEU_USUARIO/SEU_REPO.git

# Envie o código e a tag v0.1.0
git push -u origin main --tags
```

> **Dica para próximas atualizações:** sempre que fizermos uma mudança nova, o fluxo é só:
> `git add .` → `git commit -m "feat: minha novidade"` → `git push`

---

## 2. Criar o Banco de Dados Gratuito (Supabase)

1. Acesse [supabase.com](https://supabase.com) e entre com sua conta do GitHub.
2. Clique em **New project**, escolha um nome, defina uma senha forte para o banco e selecione a região **South America (São Paulo)** (fica super rápido no Brasil!).
3. No menu esquerdo, abra **SQL Editor** → **New query**.
4. Copie todo o conteúdo do arquivo `supabase/migrations/001_initial_schema.sql` deste projeto, cole lá e clique em **Run**.
5. Depois vá em **Project Settings → API** e copie:
   * `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   * `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## 3. Publicar Grátis na Vercel

1. Acesse [vercel.com](https://vercel.com) e faça login com o GitHub.
2. Clique em **Add New → Project** e selecione o seu repositório.
3. Antes de clicar em Deploy, abra **Environment Variables** e adicione as 2 chaves que você copiou do Supabase:
   * `NEXT_PUBLIC_SUPABASE_URL`
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Clique em **Deploy**. Em cerca de 1 minuto você terá um link HTTPS oficial (ex.: `https://solv-finance.vercel.app`).
5. *(Opcional)* Quer que no app de vocês apareça um apelido exclusivo em vez de `Solv`? Basta adicionar na Vercel as variáveis `NEXT_PUBLIC_APP_NAME` e `NEXT_PUBLIC_APP_SHORT_NAME` — assim o GitHub continua técnico e o celular de vocês fica personalizado!

---

## 4. Instalar como App nos Dois Celulares

* **No seu Poco (Android):**
  1. Abra o link da Vercel no **Google Chrome**.
  2. Toque no menu `⋮` → **Instalar aplicativo** (ou **Adicionar à tela inicial**).
* **No iPhone dela (iOS):**
  1. Abra o link da Vercel pelo **Safari** (tem que ser Safari, não Chrome).
  2. Toque no botão **Compartilhar** (quadrado com seta pra cima) → **Adicionar à Tela de Início**.

Pronto! Cada um cria sua conta na tela `/login` (ou usa o código de convite do casal na aba **Bancos**) e os dois passam a acompanhar as metas conjuntas ao vivo.
