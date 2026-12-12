# Botão da Vez

Jogo de reação para jogar em família: o organizador cria um jogo, cada pessoa entra pelo celular e, quando o botão fica verde, quem apertar mais rápido leva a vez.

**Status:** em reconstrução (versão 2.1.0 em andamento). O código anterior está na tag [`legado-v1`](https://github.com/natanjunior/botaodavez/tree/legado-v1).

## Estrutura

| Pacote | O que é |
|---|---|
| `packages/domain` | Regras do jogo em TypeScript puro, sem rede nem tela |
| `packages/server` | Servidor do jogo (Node) |
| `packages/web` | Aplicativo web (Vite + React) |
| `e2e` | Testes de ponta a ponta (Playwright) |

## Como rodar

Requisitos: Node 24 e pnpm 11.

```bash
pnpm install
pnpm dev
```

## Verificações

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium webkit   # só na primeira vez
pnpm e2e                                       # precisa do pnpm build antes
```
