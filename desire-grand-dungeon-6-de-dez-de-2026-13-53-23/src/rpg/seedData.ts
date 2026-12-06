import type {
  Announcement,
  BuckleItem,
  CalendarEvent,
  DgpRuleChapter,
  EnemyTemplate,
  Mission,
} from './types';

export const SEED_DGP_RULES: DgpRuleChapter[] = [
  {
    id: 'rule-1',
    orderIndex: 1,
    title: '01. Sistema Básico e Testes (D12)',
    summary: 'Atributos de 0 a 6, rolagens com 1d12 + Atributo e tabela de dificuldades.',
    content: `O sistema utiliza o dado de 12 lados (D12) como dado principal. Não existem perícias nem pontos de experiência ou níveis — a evolução dos Riders ocorre através de Drivers, Raise Buckles, novas formas e equipamentos do Desire Grand Prix.

Atributos (escala natural de 0 a 6):
• Mental: inteligência, raciocínio, investigação e estratégia.
• Físico: força corporal, resistência e impacto em combate corpo a corpo.
• Agilidade: velocidade, reflexos, esquiva e precisão.
• Foco: concentração, força de vontade e controle de energia.

Classificação: 0 Inexperiente · 1 Básico · 2 Competente · 3 Experiente · 4 Especialista · 5 Extraordinário · 6 Sobre-Humano.

Fórmula de Teste: 1d12 + Atributo contra a Dificuldade (ou Defesa do alvo em ataques).
Dificuldades: Muito Fácil (5) · Fácil (7) · Normal (9) · Difícil (11) · Muito Difícil (13) · Extrema (15).`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule-2',
    orderIndex: 2,
    title: '02. Criação de Personagem e Fórmulas',
    summary: 'Rolagem inicial 1d6 - 1 e cálculo automático de PV, PE e Defesa.',
    content: `Na criação inicial do personagem, role quatro vezes 1d6 - 1 (gerando valores entre 0 e 5) e distribua os resultados entre Mental, Físico, Agilidade e Foco.

Recursos derivados (recalculados dinamicamente conforme a forma ativa):
• PV (Pontos de Vida) = 10 + (Físico × 2)
• PE (Pontos de Energia) = 5 + (Foco × 2)
• Defesa = 7 + Físico

Todo Rider jogador inicia obrigatoriamente com a técnica Rider Kick na forma base e registra seu Desejo secreto no Cartão de Desejo (Desire Card). Após o envio, o desejo torna-se confidencial perante o jogador e demais participantes.`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule-3',
    orderIndex: 3,
    title: '03. Transformação (Henshin!) e Limite de +4',
    summary: 'Ativação da forma Rider, bônus temporários de até +4 por atributo e reversão.',
    content: `Para assumir a identidade Rider, o participante deve ativar seu Driver declarando "Henshin!".

Durante a transformação:
• Os atributos do Rider partem dos atributos civis somados aos bônus temporários da forma ou dos Buckles acoplados.
• Limite máximo: cada atributo pode receber no máximo +4 de bônus de transformação.
• Os valores de PV Máximo, PE Máximo e Defesa são recalculados automaticamente para a forma Rider.
• Ao retornar à forma civil, todos os atributos e defesas retornam imediatamente aos valores naturais.`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule-4',
    orderIndex: 4,
    title: '04. Regras de Combate e Recuperação de PE',
    summary: 'Ordem de turnos por Agilidade, três tipos de ação, dano fixo e +1 PE por turno.',
    content: `Ordem de Turnos (Iniciativa): os combatentes agem em ordem decrescente de Agilidade. Em caso de empate, vence quem possuir maior Mental.

Tipos de Ação no Turno:
• Ação Principal: realizar um ataque, ativar habilidade ativa ou técnica especial.
• Ação de Movimento: reposicionar-se na arena ou avançar/recuar.
• Ação Rápida: sacar equipamento, trocar item ou ativar recurso simples.
• Passiva: efeito contínuo sem consumo de ação.

Dano Fixo: armas, técnicas e Rider Kicks possuem dano fixo (não somam atributo no dano).
Recuperação: todo personagem ativo recupera +1 PE no início/virada do seu turno em combate.
Acertos e Erros Críticos (12 ou 1 no D12) seguem o modificador configurado pelo Mestre para esta campanha.`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule-5',
    orderIndex: 5,
    title: '05. Drivers do Desire Grand Prix',
    summary: 'Desire Driver para jogadores, Vision/Zillion para administradores e Drivers especiais.',
    content: `• Desire Driver (Jogadores): Driver oficial dos participantes do DGP. Possui 1 encaixe central para ID Core e 2 encaixes laterais para Raise Buckles. Jogadores comuns utilizam exclusivamente este Driver.
• Vision Driver (Administradores): Driver administrativo de alta autoridade operado por administradores e Game Masters, compatível com Providence Cards.
• Zillion Driver (Administradores): Versão suprema de controle administrativo e combate de elite, operado via Sirius Card.
• Laser Raise Riser / Laser Raise Driver (Mestre & NPCs): Drivers de suporte e controle gravitacional controlados pelo Mestre.`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'rule-6',
    orderIndex: 6,
    title: '06. Raise Buckles, Rider Kick e Missões DGP',
    summary: 'Large e Small Buckles, técnica finalizadora e estrutura de rodadas do torneio.',
    content: `Raise Buckles dividem-se em:
• Large Buckles: fornecem armadura principal, bônus de atributos (respeitando o teto de +4 por atributo) e armamentos poderosos (ex.: Magnum, Boost, Fever Slot).
• Small Buckles: concedem armas auxiliares ou ferramentas táticas sem alterar completamente a forma (ex.: Arrow).

Rider Kick: técnica assinada obrigatória para todo Rider (Categoria: Técnica de Combate · Ação: Principal · Alcance: Perto · Teste: 1d12 + Físico vs Defesa · Custo: 2 PE).

Ciclo das Missões do DGP:
1. Anúncio · 2. Preparação · 3. Início · 4. Desenvolvimento · 5. Encerramento.
Tipos de missão: Caçada aos Jyamatos, Proteção, Recuperação, Sobrevivência, Investigação, Derrota do Chefe e Competição. O grande vencedor realiza seu desejo e torna-se o Desire God (DesiGod).`,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

export const SEED_BUCKLES: BuckleItem[] = [
  {
    id: 'buckle-magnum',
    name: 'Magnum Raise Buckle',
    category: 'Large Buckle',
    imageUrl: '',
    description: 'Large Buckle de armamento de precisão equipado com a Magnum Shooter 40X.',
    effects: '+1 em Agilidade enquanto acoplado. Libera disparos táticos à distância.',
    attributeBonuses: { mental: 0, fisico: 0, agilidade: 1, foco: 0 },
    unlockedAbilities: [
      {
        id: 'ab-magnum-shot',
        name: 'Magnum Shooter 40X',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 5,
        range: 'Médio / Longo',
        testAttribute: 'agilidade',
        description: 'Disparo preciso com a Magnum Shooter 40X. Teste 1d12 + Agilidade vs Defesa (Dano fixo 5).',
      },
    ],
    peCost: 0,
    restrictions: 'Compatível com Desire Driver',
    compatibleDrivers: ['Desire Driver'],
    createdBy: 'Sistema DGP',
  },
  {
    id: 'buckle-boost',
    name: 'Boost Raise Buckle',
    category: 'Large Buckle',
    imageUrl: '',
    description: 'Large Buckle de alta propulsão que amplifica força e velocidade em rajadas explosivas.',
    effects: '+1 Físico e +1 Agilidade enquanto acoplado. Libera o golpe Boost Strike.',
    attributeBonuses: { mental: 0, fisico: 1, agilidade: 1, foco: 0 },
    unlockedAbilities: [
      {
        id: 'ab-boost-strike',
        name: 'Boost Strike',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 2,
        damage: 7,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Investida propulsada a jato. Teste 1d12 + Físico vs Defesa (Custo 2 PE, Dano fixo 7).',
      },
    ],
    peCost: 2,
    restrictions: 'Compatível com Desire Driver (uso consumível após finalizador a critério do Mestre)',
    compatibleDrivers: ['Desire Driver'],
    createdBy: 'Sistema DGP',
  },
  {
    id: 'buckle-arrow',
    name: 'Arrow Raise Buckle',
    category: 'Small Buckle',
    imageUrl: '',
    description: 'Small Buckle auxiliar que conjura um arco de energia tático para combate à distância.',
    effects: 'Concede ataque à distância sem alterar o slot principal da armadura.',
    attributeBonuses: { mental: 0, fisico: 0, agilidade: 0, foco: 0 },
    unlockedAbilities: [
      {
        id: 'ab-arrow-shot',
        name: 'Disparo Raise Arrow',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 4,
        range: 'Longo',
        testAttribute: 'agilidade',
        description: 'Disparo rápido de flecha energética. Teste 1d12 + Agilidade vs Defesa (Dano fixo 4).',
      },
    ],
    peCost: 0,
    restrictions: 'Compatível com Desire Driver',
    compatibleDrivers: ['Desire Driver'],
    createdBy: 'Sistema DGP',
  },
  {
    id: 'buckle-fever',
    name: 'Fever Slot Raise Buckle',
    category: 'Especial',
    imageUrl: '',
    description: 'Buckle de roleta dourada que sorteia um poder de Large Buckle aleatório durante o combate.',
    effects: 'Se sortear o mesmo Buckle já equipado no outro slot, dobra os bônus (respeitando o teto de +4 por atributo).',
    attributeBonuses: { mental: 0, fisico: 1, agilidade: 1, foco: 0 },
    unlockedAbilities: [
      {
        id: 'ab-fever-jackpot',
        name: 'Golden Fever Roll',
        category: 'Habilidade Especial',
        actionType: 'Rápida',
        peCost: 1,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'foco',
        description: 'Gira a roleta dourada para replicar um Large Buckle disponível na rodada.',
      },
    ],
    peCost: 1,
    restrictions: 'Compatível com Desire Driver',
    compatibleDrivers: ['Desire Driver'],
    createdBy: 'Sistema DGP',
  },
  {
    id: 'buckle-jyamato',
    name: 'Jyamato Buckle',
    category: 'Especial',
    imageUrl: '',
    description: 'Buckle orgânico corrompido utilizado por Jyamato Riders e ameaças da DGP.',
    effects: 'Concede armadura vegetal assimétrica e adaptação agressiva em campo.',
    attributeBonuses: { mental: 0, fisico: 2, agilidade: 1, foco: 1 },
    unlockedAbilities: [
      {
        id: 'ab-jyamato-thorns',
        name: 'Vinhas Corrompidas',
        category: 'Habilidade Especial',
        actionType: 'Principal',
        peCost: 2,
        damage: 6,
        range: 'Perto / Médio',
        testAttribute: 'fisico',
        description: 'Ataque com gavinhas sombrias. Teste 1d12 + Físico vs Defesa (Dano fixo 6).',
      },
    ],
    peCost: 2,
    restrictions: 'Uso restrito a Jyamato Riders e NPCs autorizados pelo Mestre',
    compatibleDrivers: ['Desire Driver', 'Custom Driver'],
    createdBy: 'Sistema DGP',
  },
];

export const SEED_ENEMIES: EnemyTemplate[] = [
  {
    id: 'enemy-pawn-jyamato',
    name: 'Pawn Jyamato',
    category: 'Jyamato',
    pvMax: 10,
    peMax: 7,
    defense: 8,
    attributes: { mental: 1, fisico: 2, agilidade: 2, foco: 1 },
    abilities: [
      {
        id: 'en-ab-pawn-1',
        name: 'Golpe Vegetal',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 3,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Ataque direto com garras vegetais (1d12 + Físico, Dano fixo 3).',
      },
      {
        id: 'en-ab-pawn-2',
        name: 'Ataque em Grupo',
        category: 'Habilidade Especial',
        actionType: 'Passiva',
        peCost: 0,
        damage: 0,
        range: 'Perto',
        testAttribute: 'none',
        description: 'Ganha vantagem tática ao cercar um Rider com outros Pawn Jyamatos.',
      },
    ],
    notes: 'Inimigo básico das hordas do DGP.',
    imageUrl: '',
  },
  {
    id: 'enemy-rook-jyamato',
    name: 'Rook Jyamato',
    category: 'Jyamato',
    pvMax: 20,
    peMax: 9,
    defense: 10,
    attributes: { mental: 2, fisico: 4, agilidade: 3, foco: 2 },
    abilities: [
      {
        id: 'en-ab-rook-1',
        name: 'Golpe Pesado',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 5,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Impacto esmagador de armadura pesada (1d12 + Físico, Dano fixo 5).',
      },
      {
        id: 'en-ab-rook-2',
        name: 'Resistência Vegetal',
        category: 'Habilidade Física',
        actionType: 'Passiva',
        peCost: 0,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'none',
        description: 'Casca reforçada com alta durabilidade frontal.',
      },
    ],
    notes: 'Unidade blindada de linha de frente.',
    imageUrl: '',
  },
  {
    id: 'enemy-bishop-jyamato',
    name: 'Bishop Jyamato',
    category: 'Jyamato',
    pvMax: 16,
    peMax: 13,
    defense: 10,
    attributes: { mental: 4, fisico: 2, agilidade: 3, foco: 4 },
    abilities: [
      {
        id: 'en-ab-bishop-1',
        name: 'Golpe Especial',
        category: 'Habilidade de Energia',
        actionType: 'Principal',
        peCost: 1,
        damage: 4,
        range: 'Médio',
        testAttribute: 'agilidade',
        description: 'Projeção veloz à meia distância (1d12 + Agilidade, Dano fixo 4).',
      },
      {
        id: 'en-ab-bishop-2',
        name: 'Disfarce',
        category: 'Habilidade Especial',
        actionType: 'Rápida',
        peCost: 1,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'mental',
        description: 'Mimetiza civis ou altera sua silhueta na área da missão.',
      },
    ],
    notes: 'Especialista em infiltração e emboscadas.',
    imageUrl: '',
  },
  {
    id: 'enemy-knight-jyamato',
    name: 'Knight Jyamato',
    category: 'Jyamato',
    pvMax: 26,
    peMax: 11,
    defense: 11,
    attributes: { mental: 3, fisico: 5, agilidade: 4, foco: 3 },
    abilities: [
      {
        id: 'en-ab-knight-1',
        name: 'Golpe de Cavaleiro',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 6,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Corte preciso com lâmina orgânica (1d12 + Físico, Dano fixo 6).',
      },
      {
        id: 'en-ab-knight-2',
        name: 'Investida',
        category: 'Habilidade Física',
        actionType: 'Movimento',
        peCost: 1,
        damage: 0,
        range: 'Médio',
        testAttribute: 'agilidade',
        description: 'Avança rapidamente fechando distância contra o alvo.',
      },
    ],
    notes: 'Guerreiro de elite dos Jyamatos.',
    imageUrl: '',
  },
  {
    id: 'enemy-fortress-jyamato',
    name: 'Fortress Jyamato',
    category: 'Chefe Jyamato',
    pvMax: 40,
    peMax: 11,
    defense: 9,
    attributes: { mental: 1, fisico: 6, agilidade: 1, foco: 3 },
    abilities: [
      {
        id: 'en-ab-fortress-1',
        name: 'Golpe Gigante',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 8,
        range: 'Perto / Médio',
        testAttribute: 'fisico',
        description: 'Esmagamento colossais que abala o terreno (1d12 + Físico, Dano fixo 8).',
      },
      {
        id: 'en-ab-fortress-2',
        name: 'Grande Porte',
        category: 'Habilidade Física',
        actionType: 'Passiva',
        peCost: 0,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'none',
        description: 'Estrutura titânica difícil de derrubar ou deslocar.',
      },
    ],
    notes: 'Chefe de rodada de grande porte.',
    imageUrl: '',
  },
  {
    id: 'enemy-ancient-jyamato',
    name: 'Ancient Jyamato',
    category: 'Chefe Jyamato',
    pvMax: 32,
    peMax: 13,
    defense: 11,
    attributes: { mental: 4, fisico: 5, agilidade: 3, foco: 4 },
    abilities: [
      {
        id: 'en-ab-ancient-1',
        name: 'Investida Primitiva',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 1,
        damage: 6,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Ataque ancestral feroz (1d12 + Físico, Dano fixo 6).',
      },
      {
        id: 'en-ab-ancient-2',
        name: 'Adaptação',
        category: 'Habilidade Especial',
        actionType: 'Rápida',
        peCost: 2,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'foco',
        description: 'Ajusta sua defesa contra o último tipo de ataque sofrido.',
      },
    ],
    notes: 'Chefe especial ancestral.',
    imageUrl: '',
  },
  {
    id: 'enemy-jyamato-rider',
    name: 'Jyamato Rider',
    category: 'Jyamato',
    pvMax: 26,
    peMax: 11,
    defense: 11,
    attributes: { mental: 2, fisico: 5, agilidade: 4, foco: 3 },
    abilities: [
      {
        id: 'en-ab-jr-1',
        name: 'Golpe Rider',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 6,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Combate marcial corrompido pelo Jyamato Buckle (Dano fixo 6).',
      },
      {
        id: 'en-ab-jr-2',
        name: 'Evolução Jyamato',
        category: 'Habilidade Especial',
        actionType: 'Passiva',
        peCost: 0,
        damage: 0,
        range: 'Pessoal',
        testAttribute: 'none',
        description: 'Aprende padrões táticos dos participantes do DGP.',
      },
    ],
    notes: 'Inimigo especial portador do Jyamato Buckle.',
    imageUrl: '',
  },
  {
    id: 'enemy-gm-rider',
    name: 'GM Rider',
    category: 'GM Rider',
    pvMax: 20,
    peMax: 9,
    defense: 10,
    attributes: { mental: 2, fisico: 3, agilidade: 3, foco: 2 },
    abilities: [
      {
        id: 'en-ab-gm-1',
        name: 'Golpe de Combate',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 0,
        damage: 5,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Golpe disciplinado de contenção do Game Master (Dano fixo 5).',
      },
      {
        id: 'en-ab-gm-2',
        name: 'Formação',
        category: 'Habilidade Especial',
        actionType: 'Passiva',
        peCost: 0,
        damage: 0,
        range: 'Perto',
        testAttribute: 'none',
        description: 'Coordena ações com outros GM Riders em arena.',
      },
    ],
    notes: 'Unidade executora da administração do DGP.',
    imageUrl: '',
  },
  {
    id: 'enemy-gm-rider-elite',
    name: 'GM Rider de Elite',
    category: 'GM Rider',
    pvMax: 25,
    peMax: 11,
    defense: 11,
    attributes: { mental: 3, fisico: 4, agilidade: 4, foco: 3 },
    abilities: [
      {
        id: 'en-ab-gme-1',
        name: 'Golpe Aprimorado',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 1,
        damage: 6,
        range: 'Perto',
        testAttribute: 'fisico',
        description: 'Impacto de alta precisão da guarda de elite (Dano fixo 6).',
      },
      {
        id: 'en-ab-gme-2',
        name: 'Interceptação',
        category: 'Habilidade Especial',
        actionType: 'Rápida',
        peCost: 1,
        damage: 0,
        range: 'Perto',
        testAttribute: 'agilidade',
        description: 'Bloqueia o avanço de um Rider adversário.',
      },
    ],
    notes: 'Guarda pessoal avançada do Game Master.',
    imageUrl: '',
  },
];

export const SEED_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    title: 'Boas-vindas ao Desire Grand Dungeon',
    category: 'Oficial DGP',
    content:
      'Participantes selecionados: verifiquem suas fichas no Spider Phone, mantenham seus Desire Drivers prontos e aguardem o sinal para a primeira missão do Desire Grand Prix.',
    isPinned: true,
    authorName: 'Game Master (DGP)',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
];

export const SEED_MISSIONS: Mission[] = [
  {
    id: 'mission-1',
    title: 'Rodada 01: Caçada na Zona de Quarentena',
    type: 'Caçada aos Jyamatos',
    description:
      'Uma fenda vegetal surgiu no setor comercial. Contenham os Pawn Jyamatos antes que a barreira seja rompida e protejam os civis na área.',
    objectives: [
      'Derrotar a vanguarda de Pawn Jyamatos',
      'Evitar baixas civis no perímetro',
      'Sobreviver até o encerramento do temporizador',
    ],
    deadline: '2026-12-12 20:00',
    rewards: '+100 Pontos DGP · 1 Raise Buckle surpresa para o MVP',
    scoreReward: 100,
    status: 'disponivel',
    assignedCharacterIds: [],
    acceptedByCharacterIds: [],
    revealedToPlayers: true,
    createdAt: '2026-12-01T11:00:00.000Z',
  },
];

export const SEED_CALENDAR: CalendarEvent[] = [
  {
    id: 'cal-1',
    title: 'Sessão 01 — Cerimônia de Abertura do DGP',
    eventType: 'Sessão',
    dateIso: '2026-12-12T20:00:00.000Z',
    description: 'Apresentação dos participantes, entrega dos ID Cores e primeira rodada oficial.',
    rsvps: {},
  },
];
