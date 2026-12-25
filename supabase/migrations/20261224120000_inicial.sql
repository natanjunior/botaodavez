-- Esquema inicial do Botão da Vez (spec E3 §6.7). Só o servidor grava, pela conexão direta:
-- RLS ligado em todas as tabelas, sem políticas.

create table jogos (
  codigo text primary key,
  nome text not null,
  organizador_id uuid not null references auth.users(id),
  config jsonb not null,
  escalacao text[] not null default '{}',
  segredo_telao text not null,
  encerrado_em timestamptz,
  apagado_em timestamptz,
  criado_em timestamptz not null default now()
);

create table participacoes (
  id text primary key,
  jogo text not null references jogos(codigo),
  ordem bigserial,
  identidade text not null,
  nome text not null,
  avatar jsonb not null,
  estado text not null check (estado in ('pendente','ativo','recusado','saiu','removido')),
  pedido_em timestamptz not null,
  ja_participou boolean not null,
  criado_em timestamptz not null default now()
);

create table sessoes (
  id bigserial primary key,
  participacao text not null references participacoes(id),
  inicio timestamptz not null,
  fim timestamptz,
  criado_em timestamptz not null default now()
);

create table presenca (
  id bigserial primary key,
  participacao text not null references participacoes(id),
  para text not null check (para in ('online','offline')),
  em timestamptz not null,
  criado_em timestamptz not null default now()
);

create table rodadas (
  id text primary key,
  jogo text not null references jogos(codigo),
  numero int not null,
  escalados text[] not null,
  duracao_amarelo_ms int not null,
  iniciada_em timestamptz not null,
  estado text not null check (estado in ('emAndamento','fechada','parada')),
  fechada_em timestamptz,
  resultado jsonb,
  desempate_de text references rodadas(id),
  criado_em timestamptz not null default now(),
  unique (jogo, numero)
);

create table respostas (
  rodada text not null references rodadas(id),
  participacao text not null references participacoes(id),
  tipo text not null check (tipo in ('tempo','queimou','naoApertou')),
  ms int check ((tipo = 'tempo') = (ms is not null)),
  criado_em timestamptz not null default now(),
  primary key (rodada, participacao)
);

create index participacoes_jogo_ordem on participacoes (jogo, ordem);
create index rodadas_jogo_numero on rodadas (jogo, numero);
create index presenca_participacao_em on presenca (participacao, em);
create index sessoes_participacao on sessoes (participacao);

alter table jogos enable row level security;
alter table participacoes enable row level security;
alter table sessoes enable row level security;
alter table presenca enable row level security;
alter table rodadas enable row level security;
alter table respostas enable row level security;
