# VFX Studio

Editor independente de efeitos visuais 2D para jogos. **Simples para começar. Profundo para dominar.**

V0.1A

**Estado:** V0.1A implementada e testada, aguardando homologação humana no VFX-STUDIO-CP-001. V0.1B e seguintes não foram iniciadas.

## Começar

Requer Node 22.12 ou superior e Chrome ou Edge com aceleração gráfica.

```sh
npm ci
npm run dev
```

Abra http://127.0.0.1:5176. A porta é fixa: se estiver ocupada, o servidor avisa em vez de trocar de porta.

## O que já funciona

- Presets originais Plasma e Impacto, com todas as camadas editáveis.
- Emissão contínua e burst, seis formas de partícula, halo, mistura normal e aditiva.
- Reproduzir, pausar, reiniciar e avançar 1 ou 10 passos, sempre com o mesmo resultado para a mesma seed.
- Inspector Básico, Avançado e Projeto; desfazer e refazer; aviso de alterações não salvas.
- Salvar e abrir JSON. Arquivos inválidos são recusados sem afetar o projeto aberto.
- Zoom de 25% a 800%, fundo, suavização e marca de origem no preview.

Ainda não há adicionar, duplicar, ocultar ou reordenar camadas, importar imagens, curvas, scrubbing nem exportação de imagens.

| Atalho | Ação |
|---|---|
| Espaço | Reproduzir ou pausar |
| Ctrl+Z / Ctrl+Shift+Z ou Ctrl+Y | Desfazer / refazer |
| Ctrl+S / Ctrl+O | Salvar / abrir JSON |
| Enter / Esc em um campo | Aplicar / descartar o valor digitado |

## Comandos

| Comando | Função |
|---|---|
| `npm run dev` | Servidor de desenvolvimento, porta 5176 |
| `npm run typecheck` | Tipos do projeto e do core sem DOM |
| `npm test` | Testes unitários |
| `npm run build` | Typecheck e build de produção |
| `npm run preview` | Serve o build, porta 4176 |
| `npm run test:e2e` | Testes no Chrome e no Edge instalados, **sem janelas** (headless), 2 navegadores por vez |
| `npm run test:e2e:headed` | Os mesmos testes **com janelas**, um por vez, para depurar ou homologar |
| `npm run validate` | Unitários, build e E2E |
| `npm run evidence` | Refaz as capturas em `docs/evidence/`, sem janelas |
| `npm run measure` | Mede o desempenho **com janelas visíveis**; deixe o computador ocioso durante a medição |

Para reduzir ainda mais a carga: `npm run test:e2e -- --workers=1`. Para um só navegador: `-- --project=chrome`. Os navegadores de teste usam perfis temporários próprios, nunca o seu.

## Organização do código

```text
src/model        projeto, limites e validação (puro)
src/core         simulação determinística (puro)
src/presets      Plasma e Impacto (puro)
src/persistence  JSON e acesso a arquivos
src/renderer     PixiJS/WebGL: desenha snapshots
src/editor       comandos, histórico, reprodução e interface React
```

## Documentação

- `docs/01-especificacao.md`, `docs/02-ui-ux.md`, `docs/03-criterios-aceitacao.md`: requisitos.
- `docs/model/schema-v1.md`: formato do projeto e regras da simulação.
- `docs/adr/ADR-001-stack.md`: stack, versões e licenças.
- `docs/checkpoints/VFX-STUDIO-CP-001.md`: situação do checkpoint.
- `docs/handoffs/VFX-RET-CC-001.md`: relatório de retorno e roteiro de teste humano.
- `docs/evidence/`: capturas e medições reais.

## Isolamento

Nenhuma integração com jogos autorizada nesta missão. Nenhum asset comercial incluído. Nenhum remoto Git, licença pública ou publicação presumida. O nome `vfx-studio` é provisório até confirmação do Diretor.
