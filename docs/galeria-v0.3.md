# Galeria da autoria avançada (V0.3)

Seis efeitos originais feitos com o que a V0.3 trouxe: grupos, keyframes, formas e material de rastro. Nenhum usa imagens. Os projetos estão em [`examples/v0.3/`](../examples/v0.3/); abra-os com **Abrir…** para ver e mudar cada camada.

Tudo foi gerado pelo próprio editor, na build de produção. As animações vêm da exportação de sequência PNG, sobre fundo preto, a 30 quadros por segundo. As folhas mostram os mesmos instantes sobre fundo escuro e claro. Para refazer, com `ffmpeg` no sistema:

```sh
npm run build
npx playwright test --config playwright.evidence.config.ts advanced --project chrome
```

**Fundos claros:** a luz aditiva quase some sobre eles, como em toda a biblioteca. Onde há corpo opaco, como nos fragmentos e nos estilhaços, o efeito continua legível.

## Fragmento com rastro

![Fragmentos escuros voando com rastros azuis](evidence/v0.3/animacoes/fragmento-com-rastro.webp)

Os fragmentos usam mistura normal e cobrem o fundo; o rastro é aditivo, com três faixas e cor própria. O fragmento maior é um grupo de duas faces com keyframes de posição e rotação. O rastro dele vem de uma partícula invisível que voa junto, já que grupos não deixam rastro.

![Folha de quadros](evidence/v0.3/galeria/fragmento-com-rastro.webp)

## Estrela de impacto

![Estrela dourada que abre e fecha](evidence/v0.3/animacoes/estrela-de-impacto.webp)

Duas estrelas de quatro pontas com raio e raio interno animados, e um contorno de oito pontas que se solta do corpo.

![Folha de quadros](evidence/v0.3/galeria/estrela-de-impacto.webp)

## Onda expansiva

![Anéis azuis se abrindo no chão](evidence/v0.3/animacoes/onda-expansiva.webp)

Os raios seguem √t exatamente, com a curva “Expansão em raiz quadrada”. As formas são redondas; quem as achata é o grupo.

![Folha de quadros](evidence/v0.3/galeria/onda-expansiva.webp)

## Impacto energético

![Clarão azul com estilhaços facetados](evidence/v0.3/animacoes/impacto-energetico.webp)

Sete estilhaços, cada um um grupo com face clara e face escura, embaixo do clarão. Os grupos de fora têm os pontos de composição `corpo` e `luz`, para um programa colocá-los em profundidades diferentes.

![Folha de quadros](evidence/v0.3/galeria/impacto-energetico.webp)

## Projétil energético

![Projétil azul pulsando](evidence/v0.3/animacoes/projetil-energetico.webp)

Formas livres com gradiente linear e escala que pulsa em ciclos inteiros, para repetir sem emenda. As centelhas da cauda são contínuas e começam vazias, então a primeira volta tem menos delas.

![Folha de quadros](evidence/v0.3/galeria/projetil-energetico.webp)

## Disparo completo

![Carga, disparo, voo e impacto](evidence/v0.3/animacoes/disparo-completo.webp)

Quatro etapas na mesma timeline, 42 camadas em três grupos principais. Mover a barra de um grupo muda o ritmo da etapa inteira.

![Folha de quadros](evidence/v0.3/galeria/disparo-completo.webp)
