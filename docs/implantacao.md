# Implantação do login seguro — JES 2026

Este guia é para quem administra o projeto no Firebase e na Vercel. Ele leva de 30 a 60 minutos.
Faça tudo **fora do horário de jogos**: entre o começo e o fim, o site antigo para de funcionar.

> ## ⚠️ Antes de tudo: as senhas antigas vazaram
> Até agora as senhas ficavam em texto puro na coleção `usuarios`, e **qualquer pessoa** que abrisse o
> site conseguia ler todas elas. A senha que aparece em `db.json` também é pública, e o **histórico do
> git** guarda essas senhas para sempre (apagar o arquivo hoje não apaga o passado).
> Por isso: **todo mundo vai trocar de senha**, e ninguém deve reaproveitar a senha antiga em outro
> lugar (e-mail, banco, redes sociais). Se alguém usava a mesma senha em outro serviço, troque lá também.

## O que muda

- A senha agora é conferida pelo servidor (as funções em `api/`, que rodam na própria Vercel).
- No banco fica só um "hash" da senha (argon2id com um segredo extra, o *pepper*), nunca a senha.
- Ninguém lê mais a lista de usuários pelo navegador. O cadastro de usuários passa pelo servidor.
- As regras do Firestore passam a valer de verdade: o público só lê o placar; o mesário só mexe nos jogos
  da categoria dele; o administrador (master) mexe em tudo.
- Depois de 5 senhas erradas para um mesmo e-mail (ou 20 de um mesmo endereço de internet) em 15
  minutos, o login fica bloqueado por 15 minutos.

## Você vai precisar de

- Acesso de dono ao projeto `jes-2026-906cf` no [console do Firebase](https://console.firebase.google.com/).
- Acesso ao projeto na [Vercel](https://vercel.com/).
- [Node.js 20 ou mais novo](https://nodejs.org/) instalado no seu computador.
- Esta versão do código (com a pasta `api/`) baixada no seu computador.

---

## Passo 1 — Ligar o Authentication

1. No console do Firebase, abra o projeto **jes-2026-906cf**.
2. No menu da esquerda: **Criação** (Build) → **Authentication** → **Vamos começar** (Get started).
3. Pronto. **Não precisa ligar nenhum provedor** (nem e-mail/senha, nem Google): o servidor cria a
   sessão sozinho, com um "token personalizado".

## Passo 2 — Gerar a conta de serviço

A conta de serviço é a "chave mestra" que o servidor usa para falar com o Firebase. Trate como senha.

1. No console do Firebase: engrenagem ⚙️ → **Configurações do projeto** → aba **Contas de serviço**.
2. Clique em **Gerar nova chave privada** → **Gerar chave**. Um arquivo `.json` será baixado.
3. Guarde esse arquivo **fora da pasta do projeto** (por exemplo `C:\chaves\jes2026-conta.json`).
   Nunca coloque no git, no Drive compartilhado nem mande por chat.
4. Transforme o arquivo em base64 (texto numa linha só), que é o formato que a Vercel vai receber:
   - **Windows (PowerShell):**
     ```powershell
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\chaves\jes2026-conta.json")) | Set-Clipboard
     ```
     (o resultado vai direto para a área de transferência)
   - **Mac:** `base64 -i ~/chaves/jes2026-conta.json | pbcopy`
   - **Linux:** `base64 -w0 ~/chaves/jes2026-conta.json`

## Passo 3 — Gerar o pepper

O pepper é um segredo que entra no cálculo de todos os hashes de senha. Sem ele, quem roubar o banco
não consegue testar senhas.

1. No terminal, rode:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
2. Copie o texto que aparecer e **guarde num gerenciador de senhas** (Bitwarden, 1Password etc.).
   - Se o pepper for perdido, **ninguém consegue mais entrar**: seria preciso criar senhas novas para todos.
   - Se o pepper vazar, gere outro e siga a seção "Se o pepper vazar" no fim deste guia.
3. Gere o pepper **uma vez só** e use o mesmo valor na Vercel e no seu computador (passo 5).

## Passo 4 — Cadastrar as variáveis na Vercel

Na Vercel: seu projeto → **Settings** → **Environment Variables**. Crie, marcando o ambiente
**Production** e a opção **Sensitive**:

| Nome | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | o texto base64 do passo 2 |
| `PASSWORD_PEPPER` | o texto do passo 3 |
| `PASSWORD_PEPPER_VERSAO` | `1` |

> Não cadastre essas variáveis em **Preview** a menos que saiba o que está fazendo: as prévias usariam o
> mesmo banco de produção.

## Passo 5 — A ordem certa da troca (no mesmo momento, sem pausa)

As regras novas fecham o banco. Se elas forem publicadas antes do código novo, o site antigo quebra.
Se a migração rodar antes do código novo, ninguém consegue entrar no site antigo. Por isso faça os três
passos abaixo **em sequência, na mesma sessão**:

### 5.1 — Publicar o código novo (front + `api/`) com as variáveis

1. Faça o merge do código novo na branch que a Vercel publica.
2. Na Vercel, espere o deploy terminar (fica **Ready**). Se você cadastrou as variáveis depois do
   último deploy, clique em **Redeploy** para que elas sejam lidas.
3. Teste rápido: abra `https://SEU-SITE/api/login` no navegador. Deve aparecer
   `{"erro":"metodo_nao_permitido",...}`. Isso mostra que a função está no ar.

### 5.2 — Migrar as senhas

No seu computador, na pasta do projeto:

1. Instale as dependências (só na primeira vez):
   ```bash
   npm install
   ```
2. Informe onde está a conta de serviço e o pepper **só nesta janela do terminal**:
   - **Windows (PowerShell):**
     ```powershell
     $env:FIREBASE_SERVICE_ACCOUNT_FILE = "C:\chaves\jes2026-conta.json"
     $env:PASSWORD_PEPPER = "COLE-AQUI-O-PEPPER"
     ```
   - **Mac/Linux:**
     ```bash
     export FIREBASE_SERVICE_ACCOUNT_FILE=~/chaves/jes2026-conta.json
     read -s PASSWORD_PEPPER && export PASSWORD_PEPPER   # cole o pepper e tecle Enter (não aparece)
     ```
3. **Simule** primeiro (não grava nada):
   ```bash
   node scripts/migrar-senhas.mjs
   ```
   Confira a lista: cada usuário aparece com o que vai acontecer. Usuários **PULADOS** (e-mail
   inválido, e-mail repetido, papel inválido) precisam ser corrigidos no console do Firestore antes, ou
   recriados depois pelo painel. O script nunca mostra senhas.
4. Se estiver tudo certo, **aplique**:
   ```bash
   node scripts/migrar-senhas.mjs --aplicar
   ```
   O script cria cada pessoa no Authentication (com o mesmo id do documento), grava o hash, marca
   `trocar_senha` e **apaga o campo `senha`**. Pode rodar de novo sem problema: quem já foi migrado não
   é refeito.
5. Se o resumo avisar que **não há nenhum administrador**, crie um:
   ```bash
   node scripts/criar-master.mjs --email seu-email@escola.com --nome "Seu Nome"
   ```
   O script pede a senha no terminal sem mostrar o que você digita (mínimo 10 caracteres). **Nunca**
   coloque a senha na linha de comando.

### 5.3 — Publicar as regras do Firestore

Ainda na pasta do projeto:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project jes-2026-906cf
```

O primeiro comando abre o navegador para você entrar com a conta Google dona do projeto. O segundo
publica o arquivo `firestore.rules`. Deve terminar com **Deploy complete!**.

## Passo 6 — Primeiro login de cada pessoa

1. Cada pessoa entra com o e-mail e a **senha antiga**.
2. O site pede uma **senha nova** (mínimo 10 caracteres) antes de liberar o painel.
3. Recomendado: como as senhas antigas vazaram, alguém de fora poderia entrar primeiro e escolher a
   senha nova no lugar da pessoa. Para fechar essa brecha, depois da migração o administrador pode
   **definir uma senha provisória nova para cada usuário** pelo painel (cadastro de usuários) e entregar
   pessoalmente. A pessoa troca essa provisória no primeiro login.
4. Quem errar a senha 5 vezes espera 15 minutos.

## Passo 7 — Como testar

Troque `SEU-SITE` pelo endereço do site.

- **Login com senha errada** (deve responder 401 `credenciais`):
  ```bash
  curl -i -X POST https://SEU-SITE/api/login -H "Content-Type: application/json" -d "{\"email\":\"teste@x.com\",\"senha\":\"errada\"}"
  ```
- **Bloqueio**: repita o comando acima 5 vezes com o mesmo e-mail; a 6ª responde 429 `bloqueado` com
  `tentarEmSegundos`.
- **Usuários fechados**: no console do Firebase → Firestore → **Regras** → **Playground**, simule uma
  leitura (`get`) em `/usuarios/qualquer-id` sem autenticação, e depois autenticado com o uid de um
  administrador. Nos dois casos deve aparecer **negado**.
- **Placar público**: abra o site sem login. Jogos, classificação e modalidades devem aparecer normalmente.
- **Mesário**: entre como mesário de uma categoria e confirme que só consegue marcar pontos nos jogos
  dessa categoria.
- **Administrador**: crie um usuário de teste, entre com ele, troque a senha, depois apague o usuário.

## Opcional — limpeza automática das tentativas de login

A coleção `_login_limites` guarda as contagens de tentativas erradas. Cada documento tem o campo
`expira_em`. Para o Firestore apagar sozinho os antigos: console → Firestore → **TTL** (Time-to-live) →
**Criar política** → grupo de coleções `_login_limites`, campo `expira_em`. Sem isso tudo funciona; só
sobram documentos pequenos antigos.

## Se o pepper vazar

1. Gere um pepper novo (passo 3).
2. Na Vercel, troque `PASSWORD_PEPPER` pelo novo e `PASSWORD_PEPPER_VERSAO` para `2`; faça Redeploy.
3. Quem tinha hash com o pepper antigo não consegue mais entrar: o administrador define senha
   provisória nova para cada um pelo painel (isso grava com o pepper novo) e entrega pessoalmente.
   Para o próprio administrador, use `scripts/criar-master.mjs` com outro e-mail, ou peça ajuda técnica.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `/api/login` responde 500 `configuracao` | Variável faltando ou com valor errado na Vercel; confira os logs da função na Vercel (aba **Logs**). Depois de mudar variável, faça Redeploy. |
| Todo mundo recebe `credenciais` depois da troca | Migração não rodou, ou o pepper do computador é diferente do da Vercel, ou `PASSWORD_PEPPER_VERSAO` mudou. |
| Site mostra "permissão negada" | Regras novas publicadas com o site antigo ainda no ar: publique o código novo (5.1). |
| Script de migração diz "e-mail já pertence a outro usuário do Auth" | Já existe uma conta com esse e-mail no Authentication com outro id: apague-a em Authentication → Usuários e rode a migração de novo. |

## Segredos: resumo

- Conta de serviço (`.json`) e pepper: **nunca** no git, no chat ou em print. O `.gitignore` já ignora
  arquivos `.env*` e `*service-account*.json`, mas o mais seguro é guardar fora da pasta do projeto.
- Se a conta de serviço vazar: console do Google Cloud → IAM → Contas de serviço → apague a chave e gere
  outra (passo 2 e 4).
