# Testes

## Comandos

| Comando | Função | Abre janelas |
|---|---|---|
| `npm run typecheck` | Tipos do projeto e do core sem DOM | não |
| `npm test` | Testes unitários (Vitest, em Node) | não |
| `npm run build` | Typecheck e build de produção | não |
| `npm run test:e2e` | Testes no Chrome e no Edge instalados | não |
| `npm run test:build` | Abre a build de produção e confere que ela desenha | não |
| `npm run validate` | Unitários, build, teste da build e E2E | não |
| `npm run evidence` | Refaz as capturas em `docs/evidence/v0.2a/` e os arquivos de `examples/v0.2a/`. São registro da V0.2A: rodar hoje os troca pela interface e pelo formato atuais | não |
| `npm run examples` | Refaz `examples/v0.3/` a partir de `tests/fixtures/advanced.ts` | não |
| `npm run bench -- <arquivo>` | Custos da simulação, do snapshot e da edição, em Node; cerca de 25 segundos | não |
| `npm run gallery` | Refaz as miniaturas da biblioteca, as duas galerias e as capturas da V0.3; exige `ffmpeg`; alguns minutos | não |
| `npm run interop` | Refaz a fixture, os vetores de conformidade e a lista de arquivos em `interop/v2/`; não toca na versão 1 | não |
| `npm run notices` | Refaz os avisos de licença das dependências, após mudar uma delas | não |
| `npm run test:e2e:headed` | Os mesmos E2E, um por vez, para depurar ou homologar | **sim** |
| `npm run measure` | Mede desempenho; deixe o computador ocioso | **sim** |

Um só navegador: `npm run test:e2e -- --project=chrome`. Menos carga: `-- --workers=1`. Investigar uma falha: `-- --trace retain-on-failure`.

## Testes de navegador: OP-BROWSER-01

Durante a V0.1A, janelas de teste abrindo e fechando atrapalharam quem usava o computador. Desde então:

1. **Sem janelas por padrão.** Vale também para scripts temporários de diagnóstico.
2. **Janelas só por comando explícito**, com aviso prévio da duração. Medição de ritmo de quadros exige janela; em headless ela é pulada.
3. **No máximo dois navegadores ao mesmo tempo**; um nos comandos com janela e nas capturas, exceto `npm run gallery`, que usa dois.
4. **Contextos isolados.** Cada teste recebe um contexto novo, em perfil temporário do Playwright. Nunca o perfil ou a sessão de alguém.
5. **Portas próprias.** E2E na 5177; capturas e medição na 4176. A 5176 fica livre para `npm run dev`.
6. **Encerrar só o que o teste iniciou.** O Playwright fecha os próprios processos. Se algo restar, encerrar por PID após conferir a linha de comando, nunca pelo nome do programa.
7. **Sem repetir benchmarks** sem uma mudança que os justifique.

## Biblioteca de presets

- **Todos os presets** passam pelos testes unitários de determinismo, validação, pacote, JSON e receita.
- **Os 24 da Starter Library** são abertos pela janela, no navegador, e percorridos do início ao fim: precisam desenhar, terminar vazios, não descartar partículas e não tocar a borda do canvas (tolerância de 16 em 255). Os instantes conferidos são cerca de 24 por preset.
- **Mudou um preset?** Rode `npm run gallery`. Um teste unitário compara cada projeto com o que gerou a miniatura e falha se ela estiver velha.
- Testes que precisam de um preset usam `openPreset`, de `tests/e2e/support.ts`, que passa pela janela como uma pessoa faria.

## Interoperabilidade

- `tests/unit/interop.test.ts` simula os 30 presets pela receita e pelo projeto, em todos os passos, e testa as recusas do leitor, do manifesto e do pacote.
- Os vetores são gerados em Node e conferidos também no Chrome e no Edge, por `tests/e2e/interop.spec.ts`.
- **Contrato v1 com o código original:** `tests/unit/contract-v1.test.ts` extrai `src/` do commit `a69cd16` pelo Git, para `.cache/`, e executa **aquele** código. Ele precisa instalar as publicações na versão 1 dos 30 presets, com estados iguais em todos os passos, e recusar a versão 2. Exige o histórico do Git: um clone raso não basta.
- `tests/unit/contract-v2.test.ts` cobre receita, `requires`, manifesto e vetores da versão 2.
- **Mudou um arquivo listado em `interop/v2/consumer-files.json`?** O teste falha até rodar `npm run interop`. Antes, confirme que a mudança pode chegar a quem copiou o código. Se `vectors.json` mudar, os números mudaram e o contrato foi quebrado.

## Autoria avançada

- `tests/e2e/authoring.spec.ts` compara formas em grupos girados e achatados com um desenho independente em Canvas 2D, confere rastro próprio sobre os dois fundos, exportação igual ao preview, edição com desfazer, e que revisar o movimento não altera projeto nem histórico.
- `tests/unit/{animation,geometry,hierarchy,trail-material}.test.ts` conferem o núcleo contra valores analíticos.

## Comparar o desempenho de duas versões

1. `npm run bench -- <saída.json> --projects <pasta>` mede em Node e grava os cenários como projetos.
2. Com a build pronta, `BENCH_PROJECTS=<pasta> BENCH_OUTPUT=<saída.json> npx playwright test --config playwright.evidence.config.ts bench --project chrome` mede CPU por quadro, draw calls, texturas e o hash dos pixels em 12 instantes de cada projeto.
3. Repita na outra versão, com a **mesma** pasta e a máquina ociosa. Hashes só são comparáveis na mesma máquina.

Os dois passos rodam sem janelas. Ritmo de quadros exige janela visível: `npm run measure`.

## WebGL

Os testes rodam na GPU real, também em headless. O teste "draws two different, animated presets with WebGL" registra o backend e a GPU no relatório e **falha** se encontrar renderização por software (SwiftShader, llvmpipe, Microsoft Basic Render). Nesse caso, o ambiente não serve para validar o preview: registre o bloqueio em vez de contornar a verificação.

Qualquer erro ou aviso inesperado no console também reprova o teste. As exceções são falhas provocadas de propósito, como a perda simulada do contexto gráfico.

As imagens são comparadas por hash dos pixels lidos da GPU, sempre dentro da mesma execução e navegador. Não há comparação entre máquinas: GPUs diferentes podem arredondar cores de outro modo.

## O que só uma pessoa verifica

- A janela nativa de "salvar como" do navegador.
- O uso dos arquivos exportados em outros programas e engines.
- A qualidade artística dos presets.
- Fluidez percebida em outros computadores.
