import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers';

test('o ID do TC é gerado pelo sistema', async () => {
  const { call, tester } = setup();
  const first = await call('POST', '/api/cases', { as: tester, body: { title: 'Login válido' } });
  const second = await call('POST', '/api/cases', {
    as: tester,
    body: { title: 'Login inválido' },
  });
  assert.equal(first.status, 201);
  assert.equal(first.json.code, 'TC-0001');
  assert.equal(second.json.code, 'TC-0002');
  assert.equal(first.json.priority, 'medium');
});

test('busca por ID e por título, filtros por prioridade, tag e pasta', async () => {
  const { call, tester } = setup();
  const root = (await call('POST', '/api/folders', { as: tester, body: { name: 'Alarme' } })).json;
  const child = (
    await call('POST', '/api/folders', { as: tester, body: { name: 'Zonas', parentId: root.id } })
  ).json;
  const tag = (await call('POST', '/api/tags', { as: tester, body: { name: 'CFTV' } })).json;

  await call('POST', '/api/cases', {
    as: tester,
    body: { title: 'Armar central', priority: 'highest', folderId: child.id, tagIds: [tag.id] },
  });
  await call('POST', '/api/cases', {
    as: tester,
    body: { title: 'Ver gravação', priority: 'low' },
  });

  const byId = await call('GET', '/api/cases?q=TC-0002');
  assert.deepEqual(
    byId.json.map((c: { title: string }) => c.title),
    ['Ver gravação'],
  );

  const byTitle = await call('GET', '/api/cases?q=armar');
  assert.equal(byTitle.json.length, 1);

  const byPriority = await call('GET', '/api/cases?priority=highest,high');
  assert.equal(byPriority.json.length, 1);

  const byTag = await call('GET', `/api/cases?tagId=${tag.id}`);
  assert.equal(byTag.json.length, 1);

  // Filtrar pela pasta raiz inclui as subpastas.
  const byFolder = await call('GET', `/api/cases?folderId=${root.id}`);
  assert.equal(byFolder.json.length, 1);
});

test('tags podem ser criadas, renomeadas e removidas por testadores', async () => {
  const { call, tester } = setup();
  const tag = (await call('POST', '/api/tags', { as: tester, body: { name: 'Camera IP' } })).json;
  const created = await call('POST', '/api/cases', {
    as: tester,
    body: { title: 'Adicionar câmera', tagIds: [tag.id] },
  });
  await call('PATCH', `/api/tags/${tag.id}`, { as: tester, body: { name: 'Câmera IP' } });

  const after = await call('GET', `/api/cases/${created.json.id}`);
  assert.equal(after.json.tags[0].name, 'Câmera IP');

  const duplicate = await call('POST', '/api/tags', { as: tester, body: { name: 'câmera ip' } });
  assert.equal(duplicate.status, 409);

  assert.equal((await call('DELETE', `/api/tags/${tag.id}`, { as: tester })).status, 204);
});

test('permissões: espectador só lê, testador não apaga, admin apaga', async () => {
  const { call, admin, tester, viewer } = setup();
  const created = await call('POST', '/api/cases', { as: tester, body: { title: 'TC' } });
  const url = `/api/cases/${created.json.id}`;

  assert.equal((await call('POST', '/api/cases', { body: { title: 'x' } })).status, 401);
  assert.equal(
    (await call('POST', '/api/cases', { as: viewer, body: { title: 'x' } })).status,
    403,
  );
  assert.equal((await call('GET', url)).status, 200);
  assert.equal((await call('DELETE', url, { as: tester })).status, 403);
  assert.equal((await call('DELETE', url, { as: admin })).status, 204);
  assert.equal((await call('GET', url)).status, 404);
});

test('editar parcialmente um TC não zera os outros campos', async () => {
  const { call, tester } = setup();
  const created = await call('POST', '/api/cases', {
    as: tester,
    body: { title: 'Original', priority: 'highest', steps: 'passo 1' },
  });
  const patched = await call('PATCH', `/api/cases/${created.json.id}`, {
    as: tester,
    body: { title: 'Novo título' },
  });
  assert.equal(patched.json.title, 'Novo título');
  assert.equal(patched.json.priority, 'highest');
  assert.equal(patched.json.steps, 'passo 1');
});

test('validação rejeita dados inválidos', async () => {
  const { call, tester } = setup();
  const response = await call('POST', '/api/cases', {
    as: tester,
    body: { title: '', priority: 'urgentissimo' },
  });
  assert.equal(response.status, 400);
});
