/* Lens Hubb — dados FICTÍCIOS para a demonstração.
   Nenhuma pessoa, evento, senha, pedido ou pagamento aqui é real.
   As imagens vêm do Unsplash (licença gratuita) e são só ilustrativas. */

const PHOTOS = {
  wedding: [
    '1465495976277-4387d4b0b4c6', '1469371670807-013ccf25f16a', '1511285560929-80b456fea0bc',
    '1511795409834-ef04bbd61622', '1515934751635-c81c6bc9a2d8', '1519225421980-715cb0215aed',
    '1519741497674-611481863552', '1520854221256-17451cc331bf', '1522673607200-164d1b6ce486',
    '1523438885200-e635ba2c371e', '1537633552985-df8429e8048b', '1583939003579-730e3918a45a',
    '1591604466107-ec97de577aff', '1606216794074-735e91aa2c92'
  ],
  party: [
    '1464366400600-7168b8af9bc3', '1492684223066-81342ee5ff30', '1501281668745-f7f57925c3b4',
    '1505236858219-8359eb29e329', '1514525253161-7a46d19cd819', '1527529482837-4698179dc6ce',
    '1530103862676-de8c9debad1d', '1541339907198-e08756dedf3f', '1529626455594-4ff0802cfb7e',
    '1517841905240-472988babdf9', '1438761681033-6461ffad8d80', '1520857014576-2c4f4c972b57'
  ],
  show: ['1470229722913-7c0e2dbbafd3', '1501281668745-f7f57925c3b4', '1514525253161-7a46d19cd819', '1492684223066-81342ee5ff30', '1505236858219-8359eb29e329'],
  run: [
    '1452626038306-9aae5e071dd3', '1461896836934-ffe607ba8211', '1476480862126-209bfaa8edc8',
    '1483721310020-03333e577078', '1486218119243-13883505764c', '1502904550040-7534597429ae',
    '1513593771513-7b58b6c4af38', '1525026198548-4baa812f1183', '1530143311094-34d807799e8f',
    '1532444458054-01a7dd3e9fca', '1552674605-db6ffd4facb5', '1571008887538-b36bb32f4571'
  ],
  soccer: ['1431324155629-1a6deb1dec8d', '1517466787929-bc90951d0974', '1517927033932-b3d18e61fb3a', '1574629810360-7efbbe195018'],
  volley: ['1592656094267-764a45160876', '1612872087720-bb876e2e67d1'],
  tennis: ['1554068865-24cecd4e34b8', '1595435934249-5df7ed86e1c0', '1622279457486-62dcc4a431d6'],
  swim: ['1519315901367-f34ff9154487', '1530549387789-4c1017266635'],
  bike: ['1541625602330-2277a4c46182'],
  fitness: ['1518611012118-696072aa579a', '1571019613454-1cb2f99b2d8b'],
  portrait: [
    '1494790108377-be9c29b29330', '1500648767791-00dcc994a43e', '1507003211169-0a1dd7228f2d',
    '1534528741775-53994a69daeb', '1544005313-94ddf0286df2', '1531746020798-e6953c6e8e04'
  ]
};

/* URL da imagem já reduzida. Na versão real, o servidor entregaria só a versão pequena com marca d'água. */
function photoUrl(id, w, h, variant) {
  const v = variant || 0;
  const fx = [0.5, 0.35, 0.65, 0.45, 0.55, 0.3, 0.7][v % 7];
  const fy = [0.5, 0.4, 0.55, 0.35, 0.6, 0.45, 0.5][v % 7];
  const fz = [1, 1.25, 1.4, 1.15, 1.3, 1.5, 1.2][v % 7];
  return `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&crop=focalpoint&fp-x=${fx}&fp-y=${fy}&fp-z=${fz}&q=60&auto=format`;
}

function buildGallery(ids, count, offset) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const k = i + (offset || 0);
    list.push({ n: i + 1, id: ids[k % ids.length], variant: Math.floor(k / ids.length) });
  }
  return list;
}

const FIRST = ['Mariana', 'João', 'Camila', 'Lucas', 'Fernanda', 'Rafael', 'Juliana', 'Thiago', 'Patrícia', 'Gustavo',
  'Aline', 'Bruno', 'Larissa', 'Diego', 'Renata', 'André', 'Carolina', 'Felipe', 'Vanessa', 'Rodrigo'];
const LAST = ['Costa', 'Pereira', 'Almeida', 'Souza', 'Lima', 'Gonçalves', 'Barbosa', 'Rocha', 'Martins', 'Carvalho',
  'Teixeira', 'Moreira', 'Cardoso', 'Ribeiro', 'Araújo', 'Mendes', 'Freitas', 'Castro', 'Pinto', 'Vieira'];

/* Atletas fictícios com número de peito/camisa e as fotos em que aparecem. */
function buildPublic(seed, total, ids) {
  const runners = [];
  for (let i = 0; i < 40; i++) {
    runners.push({
      bib: String(1000 + ((i * 37 + seed * 11) % 900)),
      name: `${FIRST[(i + seed) % FIRST.length]} ${LAST[(i * 3 + seed) % LAST.length]}`
    });
  }
  runners[0] = { bib: '1287', name: 'Mariana Costa' };
  const photos = [];
  for (let i = 0; i < total; i++) {
    const who = [runners[(i * 7) % runners.length], runners[(i * 13 + 5) % runners.length]];
    if (i % 6 === 1) who[0] = runners[0];
    photos.push({ n: i + 1, id: ids[i % ids.length], variant: Math.floor(i / ids.length),
      km: ['Largada', 'Percurso', 'Percurso', 'Chegada', 'Pódio'][i % 5], runners: who });
  }
  return { runners, photos };
}

const CATEGORIES = ['Corrida', 'Futebol', 'Vôlei', 'Tênis', 'Natação', 'Ciclismo', 'Show', 'Festa', 'Casamento', 'Formatura'];

/* type: 'publico' = fotos à venda | 'privado' = galeria com senha (o cliente escolhe as fotos) */
const BASE_EVENTS = [
  { id: 'corrida-araucarias-10k', owner: 'u-ana', title: 'Corrida das Araucárias 10K', place: 'Parque Barigui', city: 'Curitiba', uf: 'PR', date: '2026-11-22', category: 'Corrida', type: 'publico', pool: 'run', count: 36, seed: 1, price: 19.9, packPrice: 59.9, indexed: 1248 },
  { id: 'natal-bosque-0612', owner: 'u-estudio', title: 'Natal no Bosque Encantado (06.12)', place: 'Bosque Alemão', city: 'Curitiba', uf: 'PR', date: '2026-12-06', category: 'Festa', type: 'publico', pool: 'party', count: 24, seed: 2, price: 24.9, packPrice: 69.9, indexed: 860 },
  { id: 'copa-pinhais-volei', owner: 'u-arena', title: 'Copa Pinhais de Vôlei de Praia', place: 'Arena Beira Lago', city: 'Pinhais', uf: 'PR', date: '2026-12-05', category: 'Vôlei', type: 'publico', pool: 'volley', count: 20, seed: 3, price: 17.9, packPrice: 54.9, indexed: 540 },
  { id: 'show-rock-parque', owner: 'u-estudio', title: 'Rock no Parque 2026', place: 'Pedreira Paulo Leminski', city: 'Curitiba', uf: 'PR', date: '2026-12-05', category: 'Show', type: 'publico', pool: 'show', count: 25, seed: 4, price: 14.9, packPrice: 44.9, indexed: 2210 },
  { id: 'formatura-arquitetura-2026', owner: 'u-ana', title: 'Formatura Arquitetura e Urbanismo 2026', place: 'Espaço Jardim Botânico', city: 'Curitiba', uf: 'PR', date: '2026-11-28', category: 'Formatura', type: 'privado', pool: 'party' },
  { id: 'copa-futsal-infantil', owner: 'u-arena', title: 'Copa Infantil de Futsal', place: 'Ginásio do Tarumã', city: 'Curitiba', uf: 'PR', date: '2026-11-29', category: 'Futebol', type: 'publico', pool: 'soccer', count: 24, seed: 5, price: 16.9, packPrice: 49.9, indexed: 980 },
  { id: 'torneio-beach-tennis', owner: 'u-arena', title: 'Torneio de Tênis Litoral Open', place: 'Clube de Campo Caiobá', city: 'Matinhos', uf: 'PR', date: '2026-11-21', category: 'Tênis', type: 'publico', pool: 'tennis', count: 18, seed: 6, price: 18.9, packPrice: 54.9, indexed: 410 },
  { id: 'casamento-helena-rafael', owner: 'u-estudio', title: 'Casamento Helena e Rafael', place: 'Villa das Hortênsias', city: 'Campo Largo', uf: 'PR', date: '2026-11-14', category: 'Casamento', type: 'privado', pool: 'wedding' },
  { id: 'meia-maratona-serra-azul', owner: 'u-arena', title: 'Meia Maratona Serra Azul', place: 'Centro Histórico', city: 'Morretes', uf: 'PR', date: '2026-11-08', category: 'Corrida', type: 'publico', pool: 'run', count: 30, seed: 4, price: 17.9, packPrice: 54.9, indexed: 3112 },
  { id: 'travessia-lago-azul', owner: 'u-arena', title: 'Travessia Aquática Lago Azul', place: 'Lago Azul', city: 'Joinville', uf: 'SC', date: '2026-11-07', category: 'Natação', type: 'publico', pool: 'swim', count: 16, seed: 7, price: 19.9, packPrice: 59.9, indexed: 380 },
  { id: 'quinze-anos-sofia', owner: 'u-estudio', title: '15 anos da Sofia', place: 'Salão Ipê Branco', city: 'São José dos Pinhais', uf: 'PR', date: '2026-11-07', category: 'Festa', type: 'privado', pool: 'party' },
  { id: 'pedal-serra-do-mar', owner: 'u-ana', title: 'Pedal Serra do Mar', place: 'Estrada da Graciosa', city: 'Quatro Barras', uf: 'PR', date: '2026-10-25', category: 'Ciclismo', type: 'publico', pool: 'bike', count: 14, seed: 8, price: 19.9, packPrice: 59.9, indexed: 620 },
  { id: 'corrida-noturna-rio-negro', owner: 'u-arena', title: 'Corrida Noturna Rio Negro', place: 'Avenida Beira Rio', city: 'Mafra', uf: 'SC', date: '2026-10-24', category: 'Corrida', type: 'publico', pool: 'run', count: 28, seed: 9, price: 17.9, packPrice: 54.9, indexed: 1530 },
  { id: 'festival-fitness-sul', owner: 'u-estudio', title: 'Festival Fitness Sul', place: 'Expotrade', city: 'Pinhais', uf: 'PR', date: '2026-10-17', category: 'Festa', type: 'publico', pool: 'fitness', count: 14, seed: 10, price: 14.9, packPrice: 44.9, indexed: 300 },
  { id: 'copa-amadores-futebol', owner: 'u-arena', title: 'Copa dos Amadores de Futebol 7', place: 'Arena Society Bacacheri', city: 'Curitiba', uf: 'PR', date: '2026-10-11', category: 'Futebol', type: 'publico', pool: 'soccer', count: 20, seed: 11, price: 16.9, packPrice: 49.9, indexed: 760 },
  { id: 'circuito-corridas-etapa4', owner: 'u-ana', title: '4ª Etapa Circuito Paranaense de Corridas', place: 'Parque Tingui', city: 'Curitiba', uf: 'PR', date: '2026-10-04', category: 'Corrida', type: 'publico', pool: 'run', count: 30, seed: 12, price: 17.9, packPrice: 54.9, indexed: 2040 }
];

/* Galerias privadas: cada cliente do fotógrafo recebe uma senha. */
const BASE_PEOPLE = [
  { id: 'laura-andrade', name: 'Laura Andrade', event: 'formatura-arquitetura-2026', password: 'laura2026', count: 24, offset: 0, pool: 'partyPortrait' },
  { id: 'pedro-nogueira', name: 'Pedro Nogueira', event: 'formatura-arquitetura-2026', password: 'pedro2026', count: 18, offset: 5, pool: 'partyPortrait' },
  { id: 'helena-rafael', name: 'Helena e Rafael Monteiro', event: 'casamento-helena-rafael', password: 'hr1411', count: 28, offset: 0, pool: 'wedding' },
  { id: 'familia-duarte', name: 'Família Duarte', event: 'casamento-helena-rafael', password: 'duarte', count: 14, offset: 6, pool: 'wedding' },
  { id: 'sofia-ribeiro', name: 'Sofia Ribeiro', event: 'quinze-anos-sofia', password: 'sofia15', count: 20, offset: 0, pool: 'party' }
];

const SAMPLE_SELFIES = [
  { id: PHOTOS.portrait[3], label: 'Exemplo 1', match: 'Mariana Costa' },
  { id: PHOTOS.portrait[1], label: 'Exemplo 2', match: null },
  { id: PHOTOS.portrait[4], label: 'Exemplo 3', match: null }
];

/* Contas de demonstração. As senhas são transformadas em código (hash) na primeira vez que o site abre.
   role: 'admin' = dono da plataforma | 'fotografo' = quem hospeda e vende | 'cliente' = quem compra */
const SEED_USERS = [
  { id: 'u-admin', name: 'Administração Lens Hubb', email: 'admin@exemplo.com', phone: '(41) 90000-0000', role: 'admin', demoPassword: 'lenshubb2026', createdAt: '2026-10-01T10:00:00' },
  { id: 'u-ana', name: 'Ana Prado', email: 'ana@exemplo.com', phone: '(41) 90000-0001', role: 'fotografo', demoPassword: 'fotos2026', createdAt: '2026-10-02T09:00:00',
    brand: 'Ana Prado Fotografia', slug: 'ana-prado', city: 'Curitiba', uf: 'PR', bio: 'Corridas de rua, ciclismo e formaturas em Curitiba e região.', status: 'ativo', mp: true, price: 19.9, packPrice: 59.9 },
  { id: 'u-estudio', name: 'Caio Menezes', email: 'caio@exemplo.com', phone: '(41) 90000-0002', role: 'fotografo', demoPassword: 'fotos2026', createdAt: '2026-10-10T14:20:00',
    brand: 'Estúdio Luz Norte', slug: 'estudio-luz-norte', city: 'Campo Largo', uf: 'PR', bio: 'Casamentos, festas de 15 anos e shows.', status: 'ativo', mp: true, price: 24.9, packPrice: 69.9 },
  { id: 'u-arena', name: 'Lívia Torres', email: 'livia@exemplo.com', phone: '(47) 90000-0003', role: 'fotografo', demoPassword: 'fotos2026', createdAt: '2026-10-05T16:45:00',
    brand: 'Arena Clique', slug: 'arena-clique', city: 'Joinville', uf: 'SC', bio: 'Fotografia esportiva: quadra, areia, piscina e rua.', status: 'ativo', mp: true, price: 17.9, packPrice: 54.9 },
  { id: 'u-bruno', name: 'Bruno Sato', email: 'bruno@exemplo.com', phone: '(43) 90000-0004', role: 'fotografo', demoPassword: 'fotos2026', createdAt: '2026-12-15T11:30:00',
    brand: 'Bruno Sato Fotos', slug: 'bruno-sato', city: 'Londrina', uf: 'PR', bio: 'Campeonatos amadores de futebol e futsal.', status: 'pendente', mp: false, price: 16.9, packPrice: 49.9 },
  { id: 'u-mariana', name: 'Mariana Costa', email: 'mariana@exemplo.com', phone: '(41) 90000-1287', role: 'cliente', demoPassword: 'mariana123', createdAt: '2026-11-22T12:10:00' },
  { id: 'u-joao', name: 'João Pereira', email: 'joao@exemplo.com', phone: '(41) 90000-2310', role: 'cliente', demoPassword: 'joao1234', createdAt: '2026-12-02T08:05:00' }
];

/* Vendas fictícias: [código, comprador, conta, dias atrás, hora, pagamento, [[evento, fotos], ...]].
   Os valores são calculados pelos preços dos eventos, para os painéis sempre fecharem. */
const SEED_SALES = [
  ['V-2310', 'João Pereira', 'u-joao', 0, 8, 'Pix', [['corrida-araucarias-10k', [4, 9, 22]]]],
  ['V-2309', 'Carla Mendes', null, 1, 20, 'Cartão de crédito', [['show-rock-parque', [3, 7, 8, 12, 15]]]],
  ['V-2308', 'Bruno Rocha', null, 1, 12, 'Pix', [['copa-pinhais-volei', [2, 6]]]],
  ['V-2307', 'Renata Lima', null, 2, 19, 'Pix', [['corrida-araucarias-10k', [5, 11, 17, 23, 29]]]],
  ['V-2306', 'Diego Martins', null, 3, 21, 'Cartão de crédito', [['circuito-corridas-etapa4', [1, 8]], ['meia-maratona-serra-azul', [3, 10, 14]]]],
  ['V-2305', 'Aline Freitas', null, 3, 10, 'Pix', [['natal-bosque-0612', [2, 3, 9, 14]]]],
  ['V-2304', 'Felipe Castro', null, 4, 15, 'Pix', [['corrida-araucarias-10k', [12]]]],
  ['V-2303', 'Vanessa Pinto', null, 5, 9, 'Pix', [['copa-futsal-infantil', [1, 4, 5, 6, 18]]]],
  ['V-2302', 'Gustavo Moreira', null, 5, 22, 'Cartão de crédito', [['pedal-serra-do-mar', [2, 5, 7, 9]]]],
  ['V-2301', 'João Pereira', 'u-joao', 6, 18, 'Pix', [['circuito-corridas-etapa4', [6, 13]]]],
  ['V-2300', 'Larissa Araújo', null, 9, 13, 'Pix', [['natal-bosque-0612', [6, 7]]]]
];
/* Seleções enviadas pelas galerias privadas: [código, pessoa, galeria, evento, fotos, recado, dias atrás, hora, situação] */
const SEED_PICKS = [
  ['P-1041', 'Pedro Nogueira', 'pedro-nogueira', 'formatura-arquitetura-2026', [1, 4, 9], '', 1, 17, 'novo'],
  ['P-1040', 'Família Duarte', 'familia-duarte', 'casamento-helena-rafael', [2, 5, 6, 11], 'Queremos a 5 impressa em 20x30, se possível.', 2, 19, 'novo']
];
