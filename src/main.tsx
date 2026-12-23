import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './editor/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento root ausente.');

// Deliberately a scaffold status screen, not a working VFX editor.
createRoot(root).render(
  <StrictMode>
    <main>
      <p className="eyebrow">V0.1A · preparação</p>
      <h1>VFX Studio</h1>
      <p>Simples para começar. Profundo para dominar.</p>
      <p className="status">Estrutura inicial — editor ainda não implementado.</p>
      <p>Leia CLAUDE.md e envie PROMPT_CLAUDE_CODE.md ao Claude Code.</p>
    </main>
  </StrictMode>,
);
