import type { CaseInput, Platform, Priority, Role, User } from '@test-hub/shared';
import { exec, get, type Db } from './db';
import type { EventHub } from './events';
import { createCase, createFolder, createTag, listCases } from './services/catalog';
import { createPlan } from './services/plans';
import { createRun, updateItem } from './services/runs';

/** Dados fictícios para demonstrar o sistema. Só roda em banco sem usuários. */

const USERS: { name: string; role: Role }[] = [
  { name: 'Ana (admin)', role: 'admin' },
  { name: 'Bruno (testador)', role: 'tester' },
  { name: 'Carla (testador)', role: 'tester' },
  { name: 'Diego (espectador)', role: 'viewer' },
];

const TAGS = ['CFTV', 'Câmera IP', 'Alarme', 'Controle de acesso', 'Login', 'Notificação'];

/** Pasta raiz > subpastas */
const FOLDERS: Record<string, string[]> = {
  'Conta e acesso': ['Login e cadastro'],
  Dispositivos: ['Adicionar dispositivo', 'Configurações'],
  Alarme: ['Armar e desarmar', 'Zonas e partições'],
  CFTV: ['Visualização ao vivo', 'Gravações'],
  'Controle de acesso': [],
  Notificações: [],
};

interface Seed {
  folder: string;
  title: string;
  priority: Priority;
  platform: Platform;
  tags: string[];
  scenario: string;
  steps: string;
  expected: string;
  pre?: string;
}

const CASES: Seed[] = [
  {
    folder: 'Login e cadastro',
    title: 'Login com e-mail e senha válidos',
    priority: 'highest',
    platform: 'both',
    tags: ['Login'],
    scenario: 'Usuário já cadastrado abre o app deslogado.',
    pre: 'Conta ativa e conexão com a internet.',
    steps: '1. Abrir o app\n2. Informar e-mail e senha\n3. Tocar em Entrar',
    expected: 'O app abre a tela inicial com a lista de dispositivos.',
  },
  {
    folder: 'Login e cadastro',
    title: 'Login com senha incorreta',
    priority: 'high',
    platform: 'both',
    tags: ['Login'],
    scenario: 'Usuário erra a senha.',
    steps: '1. Informar e-mail válido e senha errada\n2. Tocar em Entrar',
    expected: 'Mensagem de erro clara e o usuário continua na tela de login.',
  },
  {
    folder: 'Login e cadastro',
    title: 'Recuperar senha por e-mail',
    priority: 'medium',
    platform: 'both',
    tags: ['Login'],
    scenario: 'Usuário esqueceu a senha.',
    steps: '1. Tocar em Esqueci a senha\n2. Informar o e-mail\n3. Confirmar',
    expected: 'O app informa que o e-mail de recuperação foi enviado.',
  },
  {
    folder: 'Login e cadastro',
    title: 'Login com biometria',
    priority: 'low',
    platform: 'both',
    tags: ['Login'],
    scenario: 'Biometria ativada nas configurações do app.',
    steps: '1. Fechar e reabrir o app\n2. Autenticar com biometria',
    expected: 'O app abre sem pedir a senha.',
  },
  {
    folder: 'Adicionar dispositivo',
    title: 'Adicionar câmera IP por QR code',
    priority: 'highest',
    platform: 'both',
    tags: ['CFTV', 'Câmera IP'],
    scenario: 'Câmera ligada na mesma rede Wi-Fi do celular.',
    pre: 'Permissão de câmera concedida ao app.',
    steps:
      '1. Tocar em Adicionar dispositivo\n2. Escanear o QR code da câmera\n3. Confirmar o nome',
    expected: 'A câmera aparece na lista como online.',
  },
  {
    folder: 'Adicionar dispositivo',
    title: 'Adicionar central de alarme pelo número de série',
    priority: 'highest',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Central de alarme conectada à internet.',
    steps:
      '1. Tocar em Adicionar dispositivo\n2. Escolher Central de alarme\n3. Digitar o número de série e a senha',
    expected: 'A central aparece na lista com o estado atual.',
  },
  {
    folder: 'Adicionar dispositivo',
    title: 'Adicionar controlador de acesso',
    priority: 'high',
    platform: 'both',
    tags: ['Controle de acesso'],
    scenario: 'Controlador na mesma rede do celular.',
    steps:
      '1. Tocar em Adicionar dispositivo\n2. Escolher Controle de acesso\n3. Seguir o assistente',
    expected: 'O controlador é listado e responde ao teste de conexão.',
  },
  {
    folder: 'Adicionar dispositivo',
    title: 'Adicionar dispositivo com número de série inválido',
    priority: 'medium',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Usuário digita o número de série errado.',
    steps: '1. Escolher Central de alarme\n2. Digitar um número de série inexistente',
    expected: 'O app mostra erro e não cria o dispositivo.',
  },
  {
    folder: 'Adicionar dispositivo',
    title: 'Adicionar câmera na rede 5 GHz',
    priority: 'low',
    platform: 'android',
    tags: ['Câmera IP'],
    scenario: 'Celular Android conectado a uma rede 5 GHz.',
    steps: '1. Iniciar a adição da câmera\n2. Seguir o assistente de rede',
    expected: 'O app orienta o usuário a usar a rede 2.4 GHz.',
  },
  {
    folder: 'Configurações',
    title: 'Renomear dispositivo',
    priority: 'low',
    platform: 'both',
    tags: [],
    scenario: 'Dispositivo já adicionado.',
    steps: '1. Abrir o dispositivo\n2. Editar o nome\n3. Salvar',
    expected: 'O novo nome aparece na lista e na tela do dispositivo.',
  },
  {
    folder: 'Configurações',
    title: 'Remover dispositivo',
    priority: 'medium',
    platform: 'both',
    tags: [],
    scenario: 'Dispositivo já adicionado.',
    steps: '1. Abrir o dispositivo\n2. Tocar em Remover\n3. Confirmar',
    expected: 'O dispositivo some da lista.',
  },
  {
    folder: 'Armar e desarmar',
    title: 'Armar central de alarme',
    priority: 'highest',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Central online e desarmada.',
    steps: '1. Abrir a central\n2. Tocar em Armar\n3. Informar a senha',
    expected: 'A central muda para Armada e o app mostra a confirmação.',
  },
  {
    folder: 'Armar e desarmar',
    title: 'Desarmar central de alarme',
    priority: 'highest',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Central online e armada.',
    steps: '1. Abrir a central\n2. Tocar em Desarmar\n3. Informar a senha',
    expected: 'A central muda para Desarmada.',
  },
  {
    folder: 'Armar e desarmar',
    title: 'Armar com zona aberta',
    priority: 'high',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Uma zona (sensor) está aberta.',
    steps: '1. Tentar armar a central',
    expected: 'O app avisa qual zona está aberta e pede confirmação.',
  },
  {
    folder: 'Armar e desarmar',
    title: 'Armar central sem internet',
    priority: 'medium',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Celular sem conexão.',
    steps: '1. Desligar Wi-Fi e dados móveis\n2. Tentar armar a central',
    expected: 'O app informa que está sem conexão e não altera o estado.',
  },
  {
    folder: 'Zonas e partições',
    title: 'Anular (bypass) uma zona',
    priority: 'medium',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Central desarmada com zonas cadastradas.',
    steps: '1. Abrir Zonas\n2. Anular uma zona\n3. Armar a central',
    expected: 'A zona anulada é ignorada e a central arma.',
  },
  {
    folder: 'Zonas e partições',
    title: 'Armar apenas uma partição',
    priority: 'medium',
    platform: 'both',
    tags: ['Alarme'],
    scenario: 'Central com duas partições.',
    steps: '1. Selecionar a partição A\n2. Armar',
    expected: 'Só a partição A fica armada.',
  },
  {
    folder: 'Visualização ao vivo',
    title: 'Abrir imagem ao vivo de uma câmera',
    priority: 'highest',
    platform: 'both',
    tags: ['CFTV', 'Câmera IP'],
    scenario: 'Câmera online na lista de dispositivos.',
    steps: '1. Tocar na câmera',
    expected: 'A imagem ao vivo abre em até alguns segundos.',
  },
  {
    folder: 'Visualização ao vivo',
    title: 'Visualizar 4 câmeras ao mesmo tempo',
    priority: 'high',
    platform: 'both',
    tags: ['CFTV'],
    scenario: 'Quatro câmeras online.',
    steps: '1. Abrir a visualização em grade 2x2',
    expected: 'As quatro imagens carregam sem travar o app.',
  },
  {
    folder: 'Visualização ao vivo',
    title: 'Girar o celular na imagem ao vivo',
    priority: 'low',
    platform: 'ios',
    tags: ['CFTV'],
    scenario: 'Imagem ao vivo aberta em tela cheia.',
    steps: '1. Girar o celular para horizontal',
    expected: 'A imagem se ajusta à orientação.',
  },
  {
    folder: 'Gravações',
    title: 'Reproduzir gravação por data e hora',
    priority: 'high',
    platform: 'both',
    tags: ['CFTV'],
    scenario: 'Dispositivo de gravação com vídeos do dia anterior.',
    steps: '1. Abrir Gravações\n2. Escolher data e hora\n3. Reproduzir',
    expected: 'O vídeo do horário escolhido é reproduzido.',
  },
  {
    folder: 'Gravações',
    title: 'Baixar um trecho de gravação',
    priority: 'low',
    platform: 'both',
    tags: ['CFTV'],
    scenario: 'Gravação disponível.',
    steps: '1. Selecionar um trecho\n2. Tocar em Baixar',
    expected: 'O arquivo é salvo no celular.',
  },
  {
    folder: 'Controle de acesso',
    title: 'Abrir porta pelo app',
    priority: 'highest',
    platform: 'both',
    tags: ['Controle de acesso'],
    scenario: 'Controlador de acesso online.',
    steps: '1. Abrir o controlador\n2. Tocar em Abrir porta',
    expected: 'A porta abre e o app registra o evento.',
  },
  {
    folder: 'Controle de acesso',
    title: 'Consultar histórico de acessos',
    priority: 'medium',
    platform: 'both',
    tags: ['Controle de acesso'],
    scenario: 'Controlador com eventos registrados.',
    steps: '1. Abrir Histórico',
    expected: 'A lista mostra os acessos em ordem do mais recente.',
  },
  {
    folder: 'Notificações',
    title: 'Receber notificação de disparo de alarme',
    priority: 'highest',
    platform: 'both',
    tags: ['Alarme', 'Notificação'],
    scenario: 'Central armada, app em segundo plano.',
    steps: '1. Abrir uma zona para disparar o alarme',
    expected: 'O celular recebe a notificação de disparo em poucos segundos.',
  },
  {
    folder: 'Notificações',
    title: 'Desativar notificações de um dispositivo',
    priority: 'low',
    platform: 'both',
    tags: ['Notificação'],
    scenario: 'Notificações ativadas.',
    steps: '1. Abrir Configurações do dispositivo\n2. Desativar notificações',
    expected: 'Nenhuma notificação chega para aquele dispositivo.',
  },
];

export function seedDemo(db: Db, hub: EventHub): void {
  if (get(db, 'SELECT id FROM users LIMIT 1')) return;

  for (const user of USERS)
    exec(db, 'INSERT INTO users (name, role) VALUES (?, ?)', user.name, user.role);
  const [ana, bruno, carla] = USERS.map(
    (_, i) => get<User>(db, 'SELECT id, name, role FROM users WHERE id = ?', i + 1) as User,
  ) as [User, User, User];

  const tagIds = new Map(TAGS.map((name) => [name, createTag(db, name).id]));

  const folderIds = new Map<string, number>();
  for (const [root, children] of Object.entries(FOLDERS)) {
    const rootId = createFolder(db, { name: root, parentId: null }).id;
    folderIds.set(root, rootId);
    for (const child of children) {
      folderIds.set(child, createFolder(db, { name: child, parentId: rootId }).id);
    }
  }

  for (const seed of CASES) {
    const input: CaseInput = {
      folderId: folderIds.get(seed.folder) ?? null,
      title: seed.title,
      scenario: seed.scenario,
      preconditions: seed.pre ?? '',
      steps: seed.steps,
      expected: seed.expected,
      priority: seed.priority,
      platform: seed.platform,
      status: 'approved',
      tagIds: seed.tags
        .map((name) => tagIds.get(name))
        .filter((id): id is number => id !== undefined),
    };
    createCase(db, input, ana);
  }

  const all = listCases(db);
  const smoke = createPlan(db, {
    name: 'Smoke',
    description: 'Fluxos principais do app: precisam funcionar sempre.',
    caseIds: all.filter((c) => c.priority === 'highest').map((c) => c.id),
  });
  createPlan(db, {
    name: 'Regressão',
    description: 'Cobertura completa antes de liberar uma versão.',
    caseIds: all.map((c) => c.id),
  });

  // Uma execução em andamento para o painel ao vivo ter o que mostrar.
  const run = createRun(
    db,
    { planId: smoke.id, name: 'Smoke 2.4.0 (RC1)', buildVersion: '2.4.0-rc1', mode: 'separate' },
    ana,
    hub,
  );
  const step = (
    index: number,
    status: Parameters<typeof updateItem>[3]['status'],
    user: User,
    extra = {},
  ) => {
    const item = run.items[index];
    if (item) updateItem(db, run.id, item.id, { status, ...extra }, user, hub);
  };
  step(0, 'passed', bruno);
  step(1, 'passed', carla);
  step(2, 'passed', bruno);
  step(3, 'failed', carla, {
    notes: 'Botão Entrar não responde após o primeiro toque.',
    bugRef: 'BUG-142',
  });
  step(4, 'blocked', bruno, { notes: 'Câmera de teste sem energia.' });
  step(5, 'in_progress', carla);
  step(6, 'in_progress', bruno);
}
