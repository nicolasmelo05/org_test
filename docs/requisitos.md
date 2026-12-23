# Requisitos (resumo)

Versão completa e viva: documento "Requisitos: gerenciador de planos de teste" (Claude Docs).

## Contexto

O time de QA usava uma plataforma interna descontinuada e hoje trabalha em planilha. Plataformas
testadas: Android e iOS. Usuários: QA, PO e líder. Hospedagem prevista: um PC antigo dentro da
Intelbras. Sem Jira por enquanto.

## Decisões

- **TC**: ID gerado pelo sistema (`TC-0001`), título curto, cenário, o que fazer, pré-condição,
  resultado esperado, prioridade, tags e pasta.
- **Prioridade**: highest, high, medium, low, lowest. `highest` = fluxos principais do app, que
  sempre devem funcionar. Os demais níveis serão definidos depois.
- **Tags** são vivas: testador e admin criam, renomeiam e removem a qualquer momento.
- **Planos** salvos, editáveis e reutilizáveis. Montagem TC a TC, por pasta, por filtro de
  tag/prioridade, ou combinando.
- **Plataformas**: o TC vale sempre para Android e iOS. Quem cria a execução escolhe onde ela será
  feita: Android e iOS, só Android ou só iOS. Se um TC não vale para uma delas, marca-se
  "Não se aplica" naquela plataforma. (Substitui a opção de resultado único.)
- **Criar sem executar**: o plano pode ser só criado ou salvo; iniciar a execução é sempre opcional.
- **Listas** mostram até 15 linhas por página (na execução, 15 TCs, cada um com suas plataformas).
- **Execução**: cada TC aparece uma vez, com um resultado por plataforma. Cada resultado guarda
  status, observações, quem executou e histórico de mudanças.
- **Histórico do TC**: mostra as 5 últimas versões em que o TC teve resultado, com o resultado mais
  recente de cada plataforma. Agrupa pela versão informada na execução; sem versão, usa o nome da
  execução. É só um limite de exibição: resultados antigos continuam salvos.
- **Encerramento**: só quando todos os TCs estão "cumpridos": Passou, Falhou, Bloqueado e
  Não se aplica. Não executado, Em andamento e Pulado não contam.
- **Permissões**: admin (único que apaga), testador, espectador (somente leitura). PO e líder
  podem ser admin.
- **Painel ao vivo** sem limite de espectadores.

## Questões em aberto

- Formato da planilha atual (para importação) e se o ID antigo é mantido como referência.
- "Bloqueado" conta como cumprido? (assumido que sim)
- Qual PC será usado e quem na TI autoriza.
