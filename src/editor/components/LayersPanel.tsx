import type { Layer } from '../../model/project';
import { createLayer, duplicateLayer } from '../composition';
import type { EditorState, EditorStore } from '../store';
import { t } from '../strings';

export function LayersPanel(props: {
  state: EditorState;
  store: EditorStore;
  /** Dispatches and reports refusals to the user. */
  run: EditorStore['dispatch'];
  /** Asks for a PNG and puts it in a new layer. */
  onAddSprite: () => void;
}) {
  const { state, store, run } = props;
  const { project, selectedLayerId } = state;
  const { layers } = project;
  const index = layers.findIndex((layer) => layer.id === selectedLayerId);
  const selected = layers[index]!;
  const add = (type: 'emitter' | 'halo') =>
    run({ type: 'addLayer', layer: createLayer(project, { type }), aboveId: selectedLayerId });
  const toggle = (layer: Layer) => run({ type: 'layer', layerId: layer.id, patch: { visible: !layer.visible } });

  return (
    <details open>
      <summary>{t.layers}</summary>
      <div className="group wrap" role="group" aria-label={t.addLayer}>
        <button type="button" onClick={() => add('emitter')}>
          {t.addEmitter}
        </button>
        <button type="button" onClick={() => add('halo')}>
          {t.addHalo}
        </button>
        <button type="button" title={t.addSpriteHint} onClick={props.onAddSprite}>
          {t.addSprite}
        </button>
      </div>
      <p className="hint">{t.layersHint}</p>
      <ul className="layers" aria-label={t.layers}>
        {layers.toReversed().map((layer) => (
          <li key={layer.id} className={layer.visible ? undefined : 'layer-hidden'}>
            <button
              type="button"
              className="layer-name"
              aria-pressed={layer.id === selectedLayerId}
              onClick={() => store.selectLayer(layer.id)}
            >
              <strong>{layer.name}</strong>
              <span>
                {t.layerTypes[layer.type]}
                {!layer.visible && ` · ${t.hidden}`}
              </span>
            </button>
            <button
              type="button"
              className="icon"
              aria-pressed={layer.visible}
              aria-label={layer.visible ? t.hideLayer(layer.name) : t.showLayer(layer.name)}
              title={layer.visible ? t.hideLayer(layer.name) : t.showLayer(layer.name)}
              onClick={() => toggle(layer)}
            >
              <EyeIcon open={layer.visible} />
            </button>
          </li>
        ))}
      </ul>
      <div className="group wrap" role="group" aria-label={selected.name}>
        <button
          type="button"
          className="icon"
          aria-label={t.layerUp}
          title={t.layerUp}
          disabled={index === layers.length - 1}
          onClick={() => run({ type: 'moveLayer', layerId: selected.id, by: 1 })}
        >
          ↑
        </button>
        <button
          type="button"
          className="icon"
          aria-label={t.layerDown}
          title={t.layerDown}
          disabled={index === 0}
          onClick={() => run({ type: 'moveLayer', layerId: selected.id, by: -1 })}
        >
          ↓
        </button>
        <button
          type="button"
          onClick={() => run({ type: 'addLayer', layer: duplicateLayer(project, selected), aboveId: selected.id })}
        >
          {t.duplicateLayer}
        </button>
        <button
          type="button"
          disabled={layers.length === 1}
          onClick={() => run({ type: 'removeLayer', layerId: selected.id })}
        >
          {t.removeLayer}
        </button>
      </div>
    </details>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
      {open ? <circle cx="8" cy="8" r="2" /> : <path d="M2.5 13.5l11-11" />}
    </svg>
  );
}
