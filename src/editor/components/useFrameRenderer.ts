import { useEffect, useState } from 'react';
import type { DecodedImages } from '../../renderer/assetTextures';
import { FrameRenderer } from '../../renderer/frameRenderer';

/** Renderer that lives as long as the dialog; `null` while starting. */
export function useFrameRenderer(images: DecodedImages): FrameRenderer | 'unavailable' | null {
  const [renderer, setRenderer] = useState<FrameRenderer | 'unavailable' | null>(null);
  useEffect(() => {
    let closed = false;
    let created: FrameRenderer | null = null;
    FrameRenderer.create(images).then(
      (ready) => {
        if (closed) return ready.destroy();
        created = ready;
        setRenderer(ready);
      },
      (error: unknown) => {
        console.error('Falha ao iniciar o WebGL da exportação', error);
        if (!closed) setRenderer('unavailable');
      },
    );
    return () => {
      closed = true;
      setRenderer(null);
      created?.destroy();
    };
  }, [images]);
  return renderer;
}
