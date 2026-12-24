# ADR-004 — Contrato de interoperabilidade

Estado: IMPLEMENTADO em 24/12/2026, na branch `feat/vfx-int-p01a-contract`. Aguarda a homologação CP-INT-P01A.

A stack não mudou e nenhuma dependência foi acrescentada. O schema do projeto continua na versão 2.

## Decisões

| Decisão | Motivo | Custo aceito |
|---|---|---|
| A receita é o contrato com outros programas; o projeto editável, não | O schema do editor continua livre para mudar | Um leitor a mais, com uma tabela entre os nomes dos dois formatos |
| O leitor recusa tudo o que não conhece | Um campo ignorado desenharia o efeito errado sem avisar | Qualquer campo novo exige nova versão |
| O leitor converte a receita e usa a validação do projeto | Uma só definição de limites | As imagens passam por base64 na leitura, uma vez por carregamento |
| Consumidores copiam arquivos de um commit fixo | Resultado idêntico, sem publicar e manter um SDK | Atualização manual; hashes e vetores acusam divergência |
| Fórmulas das formas fora do renderer | Sem elas, ninguém desenha círculos e brilhos iguais | Nenhum: os pixels das seis formas têm o mesmo hash de antes |
| `effectId` e revisão no manifesto, fora do projeto | A identidade é do catálogo de quem usa; o mesmo projeto pode servir a vários | Precisam ser digitados ao publicar e se perdem ao recarregar a página |
| Número de revisão nunca reutilizado, nem após rollback | Um número sempre indica o mesmo conteúdo | O Studio não vê o catálogo: a garantia é do consumidor |
| `oneShot` no manifesto prevalece sobre `loop` | `loop` é conforto do preview e está ligado em todos os presets | — |
| Fonte e receita no mesmo pacote, conferidas uma contra a outra | A receita nunca se separa do que a gerou | Imagens gravadas duas vezes |
| O pacote é relido antes de ser entregue | Nunca sai um pacote que o consumidor recusaria | Validação em dobro ao publicar |

## Alternativas descartadas

- **Pacote npm ou SDK:** compromisso de manutenção antes de existir um consumidor real.
- **Ignorar campos desconhecidos:** era a recomendação anterior da receita; falha em silêncio.
- **Guardar a identidade no projeto:** mudaria o schema e se duplicaria nas cópias do arquivo.
- **Ponte HTTP ou pasta conectada:** o pacote convencional basta para validar o ciclo.
- **Exigir `revision = baseRevision + 1`:** impediria publicar depois de um rollback sem reutilizar números.
