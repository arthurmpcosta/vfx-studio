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

## VFX-STUDIO-CP-002 (V0.1B)

- Composição com pelo menos três camadas independentes; editar uma não altera as outras; adicionar, remover, renomear, duplicar, reordenar e ocultar.
- Importar PNG, sprite estático e animado com frames explícitos, âncora, escala, rotação, nearest e suavizado. O projeto salvo não depende de arquivos externos.
- Curvas de tamanho e opacidade, rampa de cor e rastro com limites de recurso.
- Alterar início e duração, reproduzir e navegar pela timeline sem afetar foco ou rolagem.
- Comparar A e B com mesma seed, escala, instante e apresentação, sem modificar a referência.
- Salvar e reabrir com conteúdo equivalente; abrir projetos V0.1A com o mesmo resultado; undo/redo e determinismo.
- Testes automatizados em headless, WebGL real, console limpo e build de produção verificada.
- Documentação pública atualizada, sem declarar funções futuras. Avaliação humana do Diretor.

## Testes sugeridos

Core: PRNG, emissão, tempo, pause/reset/step, vida e limite, seed independente, validação de dados. UI: presets, edição, histórico, round-trip, arquivo inválido, foco/scroll, console. Renderer: ciclo de vida e composição com captura. Não exigir pixel-exact entre GPUs. Separar smoke do scaffold de testes reais. Use fixtures originais e sintéticas.

## VFX-STUDIO-CP-003 (V0.1C, MVP)

- Criar um efeito com três ou mais camadas, sprite e curva; salvar e reabrir `.vfxproj` sem perda de recursos, com a mesma reprodução.
- Abrir projetos da V0.1A e da V0.1B com o mesmo resultado.
- Pacote inválido, alterado, malicioso ou acima dos limites é recusado sem tocar no projeto aberto.
- Exportar quadro, sequência e spritesheet com dimensões, transparência, ordem temporal, âncora e metadados conferidos no arquivo gerado; pixels iguais aos do preview.
- Exportar receita versionada, distinta do projeto editável e sem alegar compatibilidade com engines.
- Diferenças entre mistura normal e aditiva, sobre fundos claros e escuros, medidas e documentadas.
- Exportação com estimativas, prévia, progresso e cancelamento; não modifica projeto, histórico ou dirty.
- Licença MIT aplicada, com direitos sobre as criações e material de terceiros distinguidos.
- Testes em headless, WebGL real, console limpo, build de produção e instalação a partir de clone limpo.
- Avaliação humana do Diretor antes de qualquer merge ou expansão.

## VFX-STUDIO-CP-004 (V0.2A, Starter Library)

- 24 presets novos e originais, em 12 famílias com duas variações que diferem em pelo menos duas dimensões além de cor e seed.
- Cada preset abre, desenha, termina, fica dentro do canvas, pode ser editado, salvo, reaberto e exportado. Camadas com nomes claros e notas de construção.
- Biblioteca com categorias, pesquisa, famílias, miniaturas reais, descrição e preview sob demanda, sem dezenas de animações simultâneas.
- Abrir protege o trabalho não salvo e cria uma cópia independente. Adicionar ao projeto é uma só alteração, que pode ser desfeita.
- Os seis presets do MVP e os projetos de versões anteriores continuam com o mesmo resultado.
- Avisos sobre mistura aditiva e exportação preservados. Nenhuma alegação de fidelidade em engines.
- Galeria comparativa gerada pelo próprio editor.
- Documentação pública atualizada, sem anunciar presets que não existem.
- Testes em headless, WebGL real, console limpo, build de produção e instalação a partir de clone limpo.
- Avaliação artística e homologação humana do Diretor antes de qualquer merge ou expansão.

## CP-INT-P01A (P01.A, contrato de interoperabilidade)

- Leitor de receita validado, sem DOM, React ou PixiJS, que recusa versões, algoritmos, campos e capacidades desconhecidos.
- Os 30 presets simulados pela receita dão o mesmo estado que pelo projeto, em todos os passos. Receitas da V0.1C continuam legíveis.
- Núcleo copiável com lista de arquivos e hashes; a cópia compila sozinha e reproduz os vetores de conformidade.
- Publicação com fonte, receita, imagens e manifesto coerentes entre si; pacote inválido é recusado inteiro e nunca é gerado.
- Identidade e revisão independentes do projeto; `oneShot` independente do `loop` do preview.
- Fixture original e neutra, sem referência a jogos.
- Projeto, histórico e dirty intactos ao publicar. V0.2A, formatos e projetos anteriores preservados.
- Homologação conjunta com o primeiro consumidor antes de qualquer merge ou etapa seguinte.

## VFX-STUDIO-CP-005 (V0.3, autoria avançada)

- Rastro com cor, opacidade, largura, mistura, ordem, pontas e faixas próprias, independente da partícula, sobre fundos claros e escuros.
- Keyframes de transformação, opacidade e medidas, com o mesmo valor ao reproduzir, voltar, repetir e saltar.
- Nove primitivas com gradiente e contorno; forma livre editável; casos degenerados sem erro.
- Grupos com herança de transformação e opacidade, matriz completa, ordem preservada e pontos de composição.
- Revisão do movimento sem alterar projeto, histórico, dirty ou duração exportada.
- Limites explícitos para vértices, triângulos, keyframes, gradientes, faixas e profundidade, conferidos ao abrir.
- Contrato v2 com capacidades declaradas e conferidas; contrato v1 preservado e testado com o código original de `a69cd16`; nenhum downgrade silencioso.
- Projetos anteriores com os mesmos estados e pixels.
- Desempenho comparado com o da versão anterior e medido nos novos limites.
- Seis exemplos públicos originais, abertos, exportados e desenhados sobre os dois fundos.
- Testes em headless, WebGL real, console limpo, build de produção, cópia isolada do núcleo e clone limpo.
- Avaliação artística e homologação humana do Diretor antes de qualquer merge ou etapa seguinte.
