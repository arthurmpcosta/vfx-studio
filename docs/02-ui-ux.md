# VFX-UI-001 — wireframe e comportamento

Proposta conceitual, ainda não homologada. A ferramenta deverá ser desktop-first no MVP e usar texto PT-BR inicial com strings centralizadas para futura localização.

```text
+--------------------------------------------------------------------------+
| VFX STUDIO     Projeto    Editar    Exibir                   Exportar   |
+----------------+----------------------------------+----------------------+
| BIBLIOTECA     | PREVIEW                          | INSPECTOR            |
| Presets        | Fundo checkerboard / grelha      | Básico | Avançado    |
| Plasma         | Zoom / origem                    | Intensidade          |
| Impacto        |                                  | Cor                  |
| Recursos       |         EFEITO REAL               | Velocidade          |
|----------------|                                  | Vida útil            |
| CAMADAS        |                                  | Dispersão            |
| Visível/ordem  |                                  | Tamanho / Opacidade  |
| Seleção        | Play / Pause / Reset / Step       | Blend               |
+----------------+----------------------------------+----------------------+
| TIMELINE / TRANSPORTE — tempo, trilhas, cursor                            |
+--------------------------------------------------------------------------+
```

V0.1A: barra superior, presets, painel de camada, preview, inspector e controles temporais funcionais. Recursos importados, timeline com tracks completos e export final pertencem a B/C. Não criar botões que aleguem ação não implementada; esconder ou indicar explicitamente indisponível.

Fluxo rápido: preset → ajustes principais → reprodução → salvar JSON. Modo composição: camadas e parâmetros próprios. Modo avançado: opções reveladas progressivamente; não exigir grafo de nós.

Requisitos: sliders e campos numéricos sincronizados, foco e seleção preservados durante playback, scroll restrito ao painel, arraste agrupado em uma entrada de histórico, undo/redo e dirty claros, validação de campos, feedback de erro, teclado, contraste legível, nomes claros, zoom sem alterar resolução lógica, opção de movimento reduzido (pausa de autoplay/preview quando aplicável). Evitar depender só da cor. Painéis recolhíveis quando pertinente.
