# Test Hub

Gerenciador de planos de teste para o time de QA do app Guardian (Android e iOS).
Esta é uma **DEMO**: cobre o ciclo completo mínimo, com dados de exemplo.

- Cadastro de **casos de teste (TCs)** em **pastas**, com tags, prioridade, pré-condição e resultado esperado.
- **Planos** reaproveitáveis (TC a TC, por pasta, por tag/prioridade, ou combinando os três).
- **Execuções** de um plano, com resultado por TC, observações, histórico e responsável.
- **Painel ao vivo** (SSE): todos acompanham em tempo real o que está sendo executado.
- Perfis `admin`, `testador` e `espectador`.

## Como rodar

Requisitos: **Node 22.13+** (usa o `node:sqlite` embutido, sem dependências nativas).

```bash
npm install
npm run build   # gera apps/web/dist
npm start       # http://localhost:3000 (API + interface)
```

Na primeira execução, o banco vazio recebe dados de exemplo (usuários, 26 TCs, planos Smoke e
Regressão e uma execução em andamento).

Para desenvolver (API em :3000 e Vite em :5173 com proxy):

```bash
npm run dev
```

### Variáveis de ambiente

| Variável    | Padrão             | Descrição                                     |
| ----------- | ------------------ | --------------------------------------------- |
| `PORT`      | `3000`             | Porta HTTP                                    |
| `HOST`      | `0.0.0.0`          | Interface de escuta (outras máquinas acessam) |
| `DB_PATH`   | `data/test-hub.db` | Arquivo SQLite                                |
| `WEB_DIST`  | `apps/web/dist`    | Pasta da interface compilada                  |
| `SEED_DEMO` | (ligado)           | `false` desliga os dados de exemplo           |

Comandos úteis: `npm run seed` (recarrega os dados de exemplo), `npm test`, `npm run typecheck`,
`npm run lint`, `npm run format`.

## Aviso: autenticação da DEMO

A identificação é feita pelo cabeçalho `x-user-id`, escolhido num seletor na barra superior.
**Isso não é seguro**: qualquer pessoa pode se passar por outra. Serve para demonstrar perfis e
permissões. Antes de uso real é preciso login de verdade (ou SSO da empresa).

## Estrutura

```
packages/shared   schemas Zod e tipos de domínio (usados pela API e pela interface)
apps/api          Fastify + node:sqlite (rotas, serviços, seed, testes)
apps/web          React + Vite (interface)
docs/             requisitos e arquitetura
```

## Cobertura dos requisitos

| Área                                                                                        | Status                                    |
| ------------------------------------------------------------------------------------------- | ----------------------------------------- |
| TCs (ID automático, título, cenário, passos, pré-condição, esperado, prioridade)            | Feito                                     |
| Pastas (árvore), tags vivas, busca por ID e título                                          | Feito                                     |
| Planos salvos, editáveis e reutilizáveis (TC a TC, pasta, filtro)                           | Feito                                     |
| Execução: status, observações, histórico, responsável, resultado por plataforma no mesmo TC | Feito                                     |
| Histórico do TC nas últimas 5 versões                                                       | Feito                                     |
| Encerrar só com todos cumpridos (inclui "Não se aplica"; "Pulado" não conta)                | Feito                                     |
| Painel ao vivo com espectadores ilimitados                                                  | Feito                                     |
| Perfis admin / testador / espectador (só admin apaga)                                       | Feito                                     |
| Login real / SSO                                                                            | Pendente                                  |
| Importação da planilha atual                                                                | Pendente (precisa do formato da planilha) |
| Anexos (prints), exportação de relatório (PDF/CSV)                                          | Pendente                                  |
| Integração com Jira e resultados do Maestro                                                 | Pendente                                  |
| Comparar execuções, reordenar TCs no plano                                                  | Pendente                                  |

Detalhes das decisões em [`docs/requisitos.md`](docs/requisitos.md) e
[`docs/arquitetura.md`](docs/arquitetura.md).
