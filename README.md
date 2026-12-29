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

Requisitos: Node 24, pnpm 11, [Docker Desktop](https://www.docker.com/products/docker-desktop/) e a [Supabase CLI](https://supabase.com/docs/guides/cli/getting-started).

```bash
pnpm install
pnpm local            # sobe o ambiente local inteiro
pnpm local --build    # o mesmo, com o build do web e o vite preview (conferência de cada leva)
pnpm local:parar      # derruba servidor, web e o Supabase local
```

O `pnpm local` abre o Docker Desktop se ele estiver fechado (no Windows), gera as chaves ES256 se faltarem, sobe o Supabase local e aplica as migrações, gera o `.env.servidor` e o `packages/web/.env.local` (guarda um `.bak` de um arquivo escrito à mão), cria a conta de organizador local (e-mail e senha em `.env.conta-local`) e sobe o servidor e o web. No fim, imprime o endereço da mesa (`http://localhost:5173/mesa`), o endereço para o celular na mesma rede (`http://<ip>:5173`) e um QR desse endereço. `BDV_IP` troca o IP escolhido. Ctrl+C derruba servidor e web e deixa o Supabase de pé. Nenhum segredo vai para o terminal.

**Celular pela rede:** no Windows, o Defender Firewall barra a porta 5173 na primeira vez, sem aviso se a rede estiver marcada como Pública. Marque a rede Wi-Fi como **Privada** e, se o celular não abrir o endereço, rode num terminal de administrador o comando que o `pnpm local` imprime (`netsh advfirewall firewall add rule name="Botao da Vez 5173" ...`). O script só confere a regra, nunca muda o firewall. Pelo IP não há HTTPS: sem service worker, INSTALAR, Wake Lock e área de transferência.

**Não rode `pnpm test:integracao` enquanto estiver testando:** os testes de integração usam o mesmo Supabase local e apagam os jogos.

Só o web, sem servidor nem Supabase: `pnpm dev`.

## Verificações

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium webkit   # só na primeira vez
pnpm e2e                                       # precisa do pnpm build antes
```
