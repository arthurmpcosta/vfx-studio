# VFX Studio

Editor independente de efeitos visuais 2D para jogos. **Simples para começar. Profundo para dominar.**

Pacote de preparação | 22/12/2026

**Estado:** estrutura inicial preparada. A aplicação funcional ainda não foi implementada. O primeiro trabalho do Claude Code é V0.1A; VFX-STUDIO-CP-001 ainda não foi atingido.

## Começar (Windows / VS Code)

1. Extraia o ZIP em uma pasta de trabalho.
2. Abra a pasta `vfx-studio` no VS Code (Arquivo > Abrir Pasta). A raiz deve conter `CLAUDE.md` e `package.json`.
3. Abra Claude Code no VS Code (ou terminal integrado). Confira que o diretório de trabalho é esta raiz.
4. Envie a missão ao Claude Code. Ele deve fazer o pre-flight, validar versões, inicializar Git localmente se necessário, instalar dependências e implementar a missão.
5. Após o retorno do agente, use os comandos indicados no relatório e faça a homologação humana. Não inicie a próxima etapa automaticamente.

Não é necessário instalar dependências antes de enviar o prompt. Não há `.git`, `node_modules` ou lockfile neste ZIP. O executor deve gerar e versionar o lockfile após validar as versões; não usar `npm ci` antes disso. Não há scripts de instalação automática ao abrir a pasta.

## Comandos previstos (depois do pre-flight)

```sh
npm install
npm run dev
npm run typecheck
npm run build
npm test
npm run test:e2e
npm run validate
```

O servidor de desenvolvimento usa 127.0.0.1:5176 por padrão, com porta estrita para evitar colisões silenciosas; se ocupada, o agente deve escolher e registrar outra porta livre. O scaffold inicial mostra somente uma tela de estado; não é um editor funcional. Os testes de funcionalidade serão implementados pelo agente. Sem instalação, não se afirma que build ou testes passaram.

## Documentação local

- `CLAUDE.md`: instruções permanentes e fronteiras do projeto.
- `docs/01-especificacao.md`: requisitos, arquitetura, modelo e roadmap.
- `docs/02-ui-ux.md`: wireframe textual e comportamento.
- `docs/03-criterios-aceitacao.md`: gates e metodologia de testes.
- `docs/adr/ADR-001-stack.md`: proposta a validar.
- `docs/checkpoints/VFX-STUDIO-CP-001.md`: checklist inicial, não homologado.
- `docs/model/schema-notes.md`: semântica candidata do modelo, não contrato definitivo.

## Isolamento

Nenhuma integração com jogos autorizada nesta missão. Nenhum asset comercial incluído. Nenhum remoto Git, licença pública ou publicação presumida. O nome `vfx-studio` é provisório até confirmação do Diretor.
