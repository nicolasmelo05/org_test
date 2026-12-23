import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers';

async function planWithCases(env: ReturnType<typeof setup>) {
  const { call, tester } = env;
  const make = async (title: string) =>
    (
      await call('POST', '/api/cases', {
        as: tester,
        body: { title, priority: 'highest' },
      })
    ).json.id as number;
  const armar = await make('Armar central');
  const camera = await make('Adicionar câmera na rede 5 GHz');
  const girar = await make('Girar a imagem ao vivo');
  const plan = (
    await call('POST', '/api/plans', {
      as: tester,
      body: { name: 'Smoke', caseIds: [armar, camera, girar] },
    })
  ).json;
  return { plan, armar };
}

const startRun = (env: ReturnType<typeof setup>, planId: number, platforms: string[]) =>
  env.call('POST', '/api/runs', {
    as: env.tester,
    body: { planId, name: 'Smoke 2.4.0', buildVersion: '2.4.0', platforms },
  });

test('quem cria a execução escolhe as plataformas, e cada TC ganha um resultado por plataforma', async () => {
  const env = setup();
  const { call, tester } = env;
  const { plan } = await planWithCases(env);
  const platformsOf = (run: { items: { platform: string }[] }) => run.items.map((i) => i.platform);

  const both = (await startRun(env, plan.id, ['ios', 'android'])).json;
  assert.deepEqual(platformsOf(both), ['android', 'ios', 'android', 'ios', 'android', 'ios']);
  await call('PATCH', `/api/runs/${both.id}/items/${both.items[1].id}`, {
    as: tester,
    body: { status: 'not_applicable' },
  });
  assert.deepEqual((await call('GET', `/api/runs/${both.id}`)).json.platforms, [
    { platform: 'android', total: 3, done: 0 },
    { platform: 'ios', total: 3, done: 1 },
  ]);

  const ios = (await startRun(env, plan.id, ['ios'])).json;
  assert.deepEqual(platformsOf(ios), ['ios', 'ios', 'ios']);
  assert.deepEqual(ios.platforms, [{ platform: 'ios', total: 3, done: 0 }]);

  assert.equal((await startRun(env, plan.id, [])).status, 400);
});

test('só encerra quando todos os TCs foram cumpridos', async () => {
  const env = setup();
  const { call, tester } = env;
  const { plan } = await planWithCases(env);
  const run = (await startRun(env, plan.id, ['android'])).json;
  const [a, b, c] = run.items;

  const patch = (item: { id: number }, status: string) =>
    call('PATCH', `/api/runs/${run.id}/items/${item.id}`, { as: tester, body: { status } });

  assert.equal((await call('POST', `/api/runs/${run.id}/close`, { as: tester })).status, 409);

  await patch(a, 'passed');
  await patch(b, 'in_progress');
  await patch(c, 'skipped');
  // Em andamento e Pulado não contam como cumpridos.
  assert.equal((await call('POST', `/api/runs/${run.id}/close`, { as: tester })).status, 409);

  await patch(b, 'blocked');
  await patch(c, 'not_applicable');
  const closed = await call('POST', `/api/runs/${run.id}/close`, { as: tester });
  assert.equal(closed.status, 200);
  assert.equal(closed.json.status, 'closed');
  assert.equal(closed.json.progress.percent, 100);

  // Execução encerrada não aceita mais alterações.
  assert.equal((await patch(a, 'failed')).status, 409);
});

test('cada resultado registra quem executou, e as trocas ficam no histórico', async () => {
  const env = setup();
  const { call, tester, admin } = env;
  const { plan } = await planWithCases(env);
  const run = (await startRun(env, plan.id, ['android'])).json;
  const item = run.items[0];
  const url = `/api/runs/${run.id}/items/${item.id}`;

  const passed = await call('PATCH', url, { as: tester, body: { status: 'passed' } });
  assert.equal(passed.json.executedBy.name, 'Testador');
  assert.ok(passed.json.executedAt);

  await call('PATCH', url, { as: admin, body: { status: 'failed', notes: 'Falhou no iOS 17' } });

  const history = (await call('GET', `${url}/history`)).json;
  assert.deepEqual(
    history.map((h: { fromStatus: string; toStatus: string; user: { name: string } }) => [
      h.fromStatus,
      h.toStatus,
      h.user.name,
    ]),
    [
      ['passed', 'failed', 'Admin'],
      ['not_executed', 'passed', 'Testador'],
    ],
  );

  const reloaded = (await call('GET', `/api/runs/${run.id}`)).json;
  assert.equal(reloaded.items[0].notes, 'Falhou no iOS 17');
  assert.equal(reloaded.items[0].executedBy.name, 'Admin');
});

test('editar o TC ou o plano depois não altera execuções já criadas', async () => {
  const env = setup();
  const { call, tester, admin } = env;
  const { plan, armar } = await planWithCases(env);
  const run = (await startRun(env, plan.id, ['android'])).json;

  await call('PATCH', `/api/cases/${armar}`, { as: tester, body: { title: 'Título editado' } });
  await call('PUT', `/api/plans/${plan.id}/cases`, { as: tester, body: { caseIds: [armar] } });

  const reloaded = (await call('GET', `/api/runs/${run.id}`)).json;
  assert.equal(reloaded.items.length, 3);
  assert.equal(reloaded.items[0].snapshot.title, 'Armar central');

  // Mesmo apagando o plano e o TC, o histórico da execução continua.
  await call('DELETE', `/api/plans/${plan.id}`, { as: admin });
  await call('DELETE', `/api/cases/${armar}`, { as: admin });
  const afterDelete = (await call('GET', `/api/runs/${run.id}`)).json;
  assert.equal(afterDelete.items.length, 3);
  assert.equal(afterDelete.planName, 'Smoke');
});

test('um plano é reaproveitado em execuções de versões futuras', async () => {
  const env = setup();
  const { plan } = await planWithCases(env);
  const first = (await startRun(env, plan.id, ['android'])).json;
  const second = (await startRun(env, plan.id, ['android'])).json;
  assert.notEqual(first.id, second.id);
  assert.equal(second.items.length, first.items.length);
});

test('o painel ao vivo lista execuções abertas e quem está testando o quê', async () => {
  const env = setup();
  const { call, tester } = env;
  const { plan } = await planWithCases(env);
  const run = (await startRun(env, plan.id, ['android'])).json;
  await call('PATCH', `/api/runs/${run.id}/items/${run.items[0].id}`, {
    as: tester,
    body: { status: 'in_progress' },
  });

  const live = (await call('GET', '/api/live')).json;
  assert.equal(live.runs.length, 1);
  assert.equal(live.runs[0].inProgress[0].executedBy.name, 'Testador');
  assert.equal(live.activity[0].toStatus, 'in_progress');
});

test('mudanças publicam eventos para o painel ao vivo', async () => {
  const env = setup();
  const events: string[] = [];
  const hubModule = await import('../src/events');
  const hub = new hubModule.EventHub();
  const { buildApp } = await import('../src/app');
  const { openDb, exec } = await import('../src/db');
  const db = openDb();
  const userId = Number(
    exec(db, 'INSERT INTO users (name, role) VALUES (?, ?)', 'T', 'tester').lastInsertRowid,
  );
  const { app } = buildApp({ db, hub });
  hub.subscribe((e) => events.push(e.type));

  await app.inject({
    method: 'POST',
    url: '/api/cases',
    headers: { 'x-user-id': String(userId) },
    payload: { title: 'TC' },
  });
  assert.ok(events.includes('data-changed'));
  void env;
});

test('histórico do TC mostra as 5 últimas versões, com o resultado mais recente de cada plataforma', async () => {
  const env = setup();
  const { call, tester } = env;
  const { plan, armar } = await planWithCases(env);

  const run = async (buildVersion: string, android?: string, ios?: string) => {
    const created = (
      await call('POST', '/api/runs', {
        as: tester,
        body: { planId: plan.id, name: `Smoke ${buildVersion}`, buildVersion },
      })
    ).json;
    const items = created.items.filter((i: { caseId: number }) => i.caseId === armar);
    for (const [index, status] of [android, ios].entries()) {
      if (!status) continue;
      await call('PATCH', `/api/runs/${created.id}/items/${items[index].id}`, {
        as: tester,
        body: { status },
      });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
  };
  const history = async () =>
    (await call('GET', `/api/cases/${armar}/history`)).json.map(
      (v: { version: string; results: { platform: string; status: string }[] }) => [
        v.version,
        ...v.results.map((r) => `${r.platform}:${r.status}`),
      ],
    );

  assert.deepEqual(await history(), []);

  await run('1.0', 'passed', 'passed');
  await run('2.0', 'failed', 'passed');
  await run('2.0', 'passed'); // reteste na mesma versão: troca só o Android
  await run('3.0', 'blocked', 'skipped'); // pulado não é resultado
  await run('', 'failed'); // sem versão: aparece com o nome da execução
  await run('4.0', 'in_progress'); // ainda sem resultado: não ocupa uma das 5 vagas
  await run('5.0', 'passed');
  assert.deepEqual(await history(), [
    ['5.0', 'android:passed'],
    ['Smoke', 'android:failed'],
    ['3.0', 'android:blocked'],
    ['2.0', 'android:passed', 'ios:passed'],
    ['1.0', 'android:passed', 'ios:passed'],
  ]);

  await run('6.0', 'failed');
  const latest = await history();
  assert.equal(latest.length, 5);
  assert.deepEqual(latest[0], ['6.0', 'android:failed']);
  assert.ok(!latest.some(([version]: string[]) => version === '1.0'));

  assert.equal((await call('GET', '/api/cases/999/history')).status, 404);
});
