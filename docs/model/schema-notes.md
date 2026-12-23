# Modelo v1 — notas de contrato candidato

Não é schema implementado. Claude Code deverá formalizar o subconjunto necessário à V0.1A e validar os dados. Evitar campos futuros sem semântica real.

Projeto: `schemaVersion`, `projectId`, `metadata`, `canvas` (width/height; fundo de preview não integra export), `durationMs`, `seed`, `simulationHz`, `assets`, `layers`, `markers`, `exportSettings`. Asset futuro: ID, path, mime, hash, autoria/licença. Camada: ID estável, tipo discriminado, nome, enabled, locked, order, transform, blend, startMs, durationMs, properties, curves.

Convenções: pixels locais, +x direita, +y baixo, graus horário, tempo ms, velocidades px/s, aceleração px/s², vida normalizada 0–1, âncora explícita px, cor e alpha com convenção única documentada. RNG isolado por emissor e ID; seed explícita. Distinguir duração de emissão e cauda de partículas, duração do projeto e comportamento de loop. Definir ordem de integração e emissão por passo, limites e políticas de descarte. Reset/seek reproduzíveis. Propriedades por vida são diferentes de keyframes de timeline.

JSON: aceitar apenas valores finitos e intervalos válidos, IDs únicos, tipos conhecidos, versão suportada. Sem execução de expressões, sem imports remotos. Importar atomicamente. Formato futuro ZIP requer limites, paths seguros e hashes. Não armazenar objetos PixiJS, React ou contratos de jogos.
