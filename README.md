# A Bíblia em 1 Ano — Família Emaús

Site estático (HTML/CSS/JS, sem build) para ler o plano diário no navegador, com 30+ versões em português, inglês e espanhol e progresso salvo por pessoa.

## Publicar no GitHub Pages
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta para a branch `main`.
2. Em **Settings → Pages**: *Source* = `Deploy from a branch`, branch `main`, pasta `/ (root)`.
3. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

## Progresso individual entre celular e PC
Sem configurar nada, o progresso fica salvo no próprio aparelho (localStorage).
Para sincronizar entre aparelhos (Supabase, plano gratuito serve):
1. No SQL Editor do Supabase, rode o conteúdo de `supabase.sql`.
2. Preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` em `config.js` (a chave *anon/publishable* pode ficar pública; a tabela só é acessível pelas 2 funções do SQL).
3. No site, cada pessoa toca em **Sincronizar → Criar meu código** e digita o mesmo código no outro aparelho. Só o hash do código vai ao servidor.

## Conteúdo
- `data.js`: as 365 leituras do PDF (1/jan a 31/dez de 2027; todos os 1.189 capítulos conferidos).
- Textos bíblicos: NVI (PT/ES), NIV, NASB, AMP, BSB, WEB, LBLA e Nova Bíblia Viva vêm da API licenciada do YouVersion Platform (chave `YVP_APP_KEY` em `config.js`); as demais versões vêm da API pública bolls.life. Nada fica hospedado no repositório.
- Cores do PDF: laranja `#E2621F`, marrom `#401800`, oliva `#786000`, creme `#F6E6D4`.
