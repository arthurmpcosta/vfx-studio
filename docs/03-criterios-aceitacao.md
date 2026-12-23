# Critérios de aceitação e validação

## VFX-STUDIO-CP-001 (V0.1A)

- Repositório local independente; README, ADR, schema e lockfile. Build/typecheck/test passam após instalação. `npm ci` reproduz dependências.
- Dois presets originais, Plasma e Impacto, editáveis e visualmente diferentes. Efeitos reais, não imagens estáticas.
- Seed igual + parâmetros + passos iguais reproduzem snapshot; seed distinta muda dispersão. Burst e contínuo verificados. Pause, reset, step e avanço temporal coerentes; documentar comportamento de seek caso exposto.
- Normal/add e halo visualmente demonstrados; zoom e nearest neighbor; recursos liberados no ciclo de vida.
- Inspector e camada editáveis; undo/redo básico; arraste agrupado; dirty correto; playback não altera foco/scroll.
- Salvar/reabrir JSON mínimo; equivalência semântica, validação de schema/valores/limites; inválido não destrói estado atual.
- Teste em Chrome/Edge real com WebGL: captura da interface, efeitos, ausência de erros relevantes de console; caso não disponível, registrar bloqueio sem afirmar homologação.
- Medição inicial: 1.000 partículas simples em canvas lógico 512×512, 60 fps; registrar hardware, browser, backend, pixel ratio, quantidade viva, duração, aquecimento, frame time p50/p95 e custo de sim/render se mensurável. Alvo candidato p95 ≤16,7 ms, não orçamento homologado nem garantia. Não falsificar medições, nem reduzir qualidade silenciosamente. Se indisponível, registrar.
- Nenhuma mudança externa, sem assets comerciais, sem integração. Relatório de retorno e commit local, avaliação humana do Diretor.

## Testes sugeridos

Core: PRNG, emissão, tempo, pause/reset/step, vida e limite, seed independente, validação de dados. UI: presets, edição, histórico, round-trip, arquivo inválido, foco/scroll, console. Renderer: ciclo de vida e composição com captura. Não exigir pixel-exact entre GPUs. Separar smoke do scaffold de testes reais. Use fixtures originais e sintéticas.

## MVP V0.1C (futuro)

Criar efeito híbrido ≥3 camadas, sprite e curva; salvar/reabrir sem perda de recursos; export raster e receita, metadados/alpha/frame/âncora conferidos, reimportar pacote editável, comparar reprodução. Validar ZIP/path/limites, versões, erros atômicos, export não modifica fonte ou dirty. Avaliação humana antes de expansão.
