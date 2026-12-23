# Arquitetura

Monorepo com npm workspaces: `packages/shared`, `apps/api`, `apps/web`.

## Backend

- Node 22 com `node:sqlite` (`DatabaseSync`): sem dependências nativas, simples de instalar num PC antigo.
- Fastify 5 + Zod 4. A API roda direto com `tsx` (sem etapa de build) e também serve `apps/web/dist`,
  com fallback de SPA. Arquivos com extensão inexistentes retornam 404.
- Modelo: Pasta → TC (definição) / Plano (referências a TCs) / Execução (`runs` + `run_items`).

## Decisões importantes

- **Snapshot**: cada item de execução guarda um JSON do TC no momento em que a execução foi
  criada. Editar o TC ou o plano depois não altera execuções passadas.
- Execuções sobrevivem à exclusão de planos e TCs (`ON DELETE SET NULL`; o nome do plano fica gravado).
- **Plataforma é da execução, não do TC**: cada TC gera um `run_item` por plataforma escolhida, e a
  interface agrupa os itens pelo código do TC.
- **Migração**: `openDb` remove colunas de versões anteriores (`test_cases.platform`, `runs.mode`) e
  separa os antigos resultados únicos em um para Android e outro para iOS.
- Regra de encerramento: `DONE_STATUSES` em `packages/shared`.
- Zod 4: `.partial()` mantém `.default()`, o que sobrescreveria campos não enviados num PATCH;
  por isso `casePatch` é declarado separadamente, sem defaults.

## Tempo real

`GET /api/events` (SSE). Toda requisição não-GET bem-sucedida em `/api/*` publica `data-changed`;
os serviços de execução publicam `run-changed`. A interface invalida todas as consultas
(React Query) a cada evento.

## Visual

- Cores medidas no site da Intelbras e declaradas no topo de `apps/web/src/styles.css`.
- O destaque é o anel de progresso (`ProgressRing`), sempre nas áreas escuras (`.night`): painel ao
  vivo e topo das execuções. No resto, cor forte só para resultado de teste.
- A ordem dos status (`STATUS_ORDER`) evita vizinhos difíceis de distinguir para daltônicos.
- Fonte Mulish (licença OFL) embutida no projeto: funciona sem internet.
- Logo da empresa: opcional, em `apps/web/src/assets/logo.svg` (ver `LEIAME.md` na pasta).

## Qualidade

- Testes: `node --test` + Fastify `inject`.
- CI (GitHub Actions): format:check, lint, typecheck, test e build.
