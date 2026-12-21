# Hardwood Coach — Regras de Arquitetura & Anti-Monólito

Este projeto segue uma estrutura modular estrita para evitar arquivos gigantes, regressões silenciosas e acoplamento entre regras de negócio e interface.

## 1. Limites de Tamanho de Arquivo
- **Componentes de UI (`src/components/**`, `src/App.tsx`):** alvo **< 350 linhas** (limite duro: **450 linhas**). Se passar disso, fatiar em subcomponentes ou abas.
- **Motores de domínio (`src/engine/**`):** responsabilidade única por módulo:
  - `playerUtils.ts` — cálculos puros de atributo, OVR, salário e valor de troca.
  - `chemistry.ts` — entrosamento, combos de sinergia e cálculo de `FIT`.
  - `matchEngine.ts` — simulação posse-a-posse, 4 quartos, timeout e auto-subs.
  - `generator.ts` — geração de jogadores, elencos, classes de Draft e calendário.
  - `recordsEngine.ts` — recordes de jogo único, carreira e All-League 1st/2nd Team.
  - `tradeEngine.ts` — 5 regras reais de troca, IA cíclica e trocas pré-Deadline.
  - `tradeFinder.ts` — geração proativa de ofertas válidas da IA.
  - `leagueEngine.ts` — orquestração de temporada, playoffs, loteria, draft, contratos e I/O.
  - `dataPack.ts` — import/export e validação estrita de Data Packs JSON.
- **Zero lógica de simulação em React:** componentes só disparam funções puras/controladas de `src/engine/` e exibem o estado resultante.

## 2. Regras de Qualidade & Segurança de Estado
- **Testes obrigatórios antes de qualquer mudança de motor:** rodar `npm test` (`vitest run`) e manter o stress test de **30 temporadas** verde.
- **Zero erros silenciosos:** falhas de validação (Data Pack, Save, Troca, Contrato, Infraestrutura) sempre retornam motivo explícito (`reasonKey` / `error`).
- **Migração de save:** qualquer novo campo em `LeagueState` deve ser migrado com valor padrão seguro em `loadLeague()`.
- **Build estrito:** `tsc -b && vite build` deve fechar com zero erros e zero imports mortos (`noUnusedLocals` ativo).
- **Bilíngue por padrão:** todo texto novo visível ao usuário deve suportar `pt-BR` e `en`.

## 3. Fluxo de Adição de Feature
1. Atualizar tipos em `src/types/game.ts`.
2. Implementar regra pura em `src/engine/`.
3. Escrever teste unitário em `src/engine/__tests__/`.
4. Conectar na aba/componente correspondente em `src/components/tabs/`.
5. Rodar `npm test && npm run build`.
