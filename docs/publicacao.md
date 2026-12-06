# Guia de publicação do Vaca Amarela

> **Situação em 06/12/2026:** a aplicação **ainda não foi publicada** (card #9). Este guia e os
> arquivos citados deixam a publicação pronta para ser feita; os passos marcados com ✔ já foram
> testados no ambiente local.

## 1. O que já está preparado

| Item | Arquivo | Situação |
|---|---|---|
| Configuração de produção (cookie seguro, HSTS, proxy HTTPS, chave obrigatória) | `src/app.js`, `src/middlewares/seguranca.js` | ✔ testado localmente |
| Criação das tabelas sem dados fictícios | `node scripts/db-setup.js --sem-dados` | ✔ testado |
| Criação da propriedade e do primeiro usuário | `scripts/criar-usuario.js` | ✔ testado no banco de teste |
| Backup diário e restauração | `scripts/backup.sh`, `scripts/restaurar.sh` | ✔ testado (`scripts/testar-backup.sh`) |
| Publicação no Render + Neon | `render.yaml` | preparado, não executado |

## 2. Opção A – Render + Neon (gratuita, sem cartão)

1. Criar conta no **Neon** (neon.tech) entrando com o GitHub e criar o projeto `vaca-amarela`
   (região São Paulo, se disponível). Copiar a *connection string* (termina com `?sslmode=require`).
2. Criar as tabelas e o usuário da fazenda, a partir do computador de desenvolvimento:
   ```bash
   DATABASE_URL="<connection string do Neon>" DATABASE_SSL=true node scripts/db-setup.js --sem-dados
   DATABASE_URL="<...>" DATABASE_SSL=true node scripts/criar-usuario.js \
     --propriedade "Fazenda Barreiro" --municipio "Niquelândia/GO" --nome "<nome>" --email "<e-mail>"
   ```
3. Criar conta no **Render** com o GitHub → *New* → *Blueprint* → repositório `vaca-amarela`
   (o `render.yaml` é lido automaticamente) → informar `DATABASE_URL`.
4. Conferir: `https://<nome>.onrender.com/saude` responde `{"aplicacao":"ok","banco":"ok",...}`
   e o endereço abre com cadeado (HTTPS do próprio Render).
5. Backup: o Neon guarda o histórico do banco (restauração para um ponto no tempo); além disso,
   rodar `bash scripts/backup.sh` com a `DATABASE_URL` do Neon e guardar o arquivo fora do servidor.

**Limitação conhecida:** no plano gratuito do Render, o servidor "dorme" após 15 minutos sem uso,
e o primeiro acesso seguinte pode levar cerca de 1 minuto.

## 3. Opção B – AWS (planejada nas seções 6.5 e 6.10)

EC2 t4g.micro com Node.js 20 e Nginx (HTTPS com Let's Encrypt / certbot) + RDS PostgreSQL 16
db.t4g.micro com backup automático de 7 dias. Variáveis de ambiente iguais às do `render.yaml`;
`DATABASE_SSL=true`. Backup adicional diário com o `cron` indicado em `scripts/backup.sh`.

## 4. Verificações depois de publicar (pendentes)

1. `BASE_URL=https://<endereço> node test/e2e/envio-seguro.e2e.js chromium` (CA10 no ambiente publicado)
2. `BASE_URL=https://<endereço> node test/e2e/desempenho.e2e.js` (CA13 com rede real)
3. `BASE_URL=https://<endereço> node test/e2e/responsividade.e2e.js` nos três navegadores
4. Abrir no Chrome do celular do proprietário e no Edge do notebook (CA11, CA12)
5. Testar a restauração de um backup em um banco separado
6. Remover o usuário de teste e conferir que só existe a propriedade real
