import { isLocked, layerGroups } from '../../model/hierarchy';
import { visibleLayers, type Layer } from '../../model/project';
import { createGroup, createLayer, duplicateCommand } from '../composition';
import { possibleParents, treeRows } from '../layerTree';
import type { EditorState, EditorStore } from '../store';
import { t } from '../strings';

export function LayersPanel(props: {
  state: EditorState;
  store: EditorStore;
  /** Dispatches and reports refusals to the user. */
  run: EditorStore['dispatch'];
  /** Asks for a PNG and puts it in a new layer. */
  onAddSprite: () => void;
  /** Groups whose layers are not listed. */
  collapsed: ReadonlySet<string>;
  onCollapsed: (collapsed: ReadonlySet<string>) => void;
}) {
  const { state, store, run, collapsed } = props;
  const { project, selectedLayerId, selection } = state;
  const { layers } = project;
  const selected = layers.find((layer) => layer.id === selectedLayerId)!;
  const siblings = layers.filter((layer) => layer.parentId === selected.parentId);
  const place = siblings.indexOf(selected);
  const several = selection.length > 1;
  const shown = new Set(visibleLayers(layers));
  const add = (type: 'emitter' | 'halo' | 'shape') =>
    run({ type: 'addLayer', layer: createLayer(project, { type }), aboveId: selectedLayerId });
  const patch = (layer: Layer, change: Partial<Pick<Layer, 'visible' | 'locked'>>) =>
    run({ type: 'layer', layerId: layer.id, patch: change });
  const toggleGroup = (group: Layer, closed: boolean) => {
    const next = new Set(collapsed);
    if (closed) next.delete(group.id);
    else {
      next.add(group.id);
      // The selected layer never disappears from the list.
      if (layerGroups(layers, selected).includes(group)) store.selectLayer(group.id);
    }
    props.onCollapsed(next);
  };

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
        <button type="button" title={t.addShapeHint} onClick={() => add('shape')}>
          {t.addShape}
        </button>
        <button type="button" title={t.addSpriteHint} onClick={props.onAddSprite}>
          {t.addSprite}
        </button>
      </div>
      <p className="hint">{t.layersHint}</p>
      <ul className="layers" aria-label={t.layers}>
        {treeRows(layers, collapsed, selectedLayerId).map(({ layer, depth, collapsed: closed }) => (
          <li key={layer.id} className={shown.has(layer) ? undefined : 'layer-hidden'} style={{ marginLeft: depth * 12 }}>
            {layer.type === 'group' && (
              <button
                type="button"
                className="icon toggle"
                aria-expanded={!closed}
                aria-label={closed ? t.expandGroup(layer.name) : t.collapseGroup(layer.name)}
                onClick={() => toggleGroup(layer, closed)}
              >
                {closed ? '▸' : '▾'}
              </button>
            )}
            <button
              type="button"
              className="layer-name"
              aria-pressed={selection.includes(layer.id)}
              onClick={(event) => store.selectLayer(layer.id, event.ctrlKey || event.metaKey)}
            >
              <strong>{layer.name}</strong>
              <span>
                {t.layerTypes[layer.type]}
                {layer.type === 'group' && layer.properties.slot !== null && ` · ${t.slot(layer.properties.slot)}`}
                {!layer.visible && ` · ${t.hidden}`}
                {layer.locked && ` · ${t.locked}`}
              </span>
            </button>
            <button
              type="button"
              className="icon"
              aria-pressed={layer.locked}
              aria-label={layer.locked ? t.unlockLayer(layer.name) : t.lockLayer(layer.name)}
              title={layer.locked ? t.unlockLayer(layer.name) : t.lockLayer(layer.name)}
              onClick={() => patch(layer, { locked: !layer.locked })}
            >
              <LockIcon closed={layer.locked} />
            </button>
            <button
              type="button"
              className="icon"
              aria-pressed={layer.visible}
              aria-label={layer.visible ? t.hideLayer(layer.name) : t.showLayer(layer.name)}
              title={layer.visible ? t.hideLayer(layer.name) : t.showLayer(layer.name)}
              onClick={() => patch(layer, { visible: !layer.visible })}
            >
              <EyeIcon open={layer.visible} />
            </button>
          </li>
        ))}
      </ul>
      {several && <p className="muted">{t.selectedCount(selection.length)}</p>}
      <div className="group wrap" role="group" aria-label={several ? t.selectedCount(selection.length) : selected.name}>
        <button
          type="button"
          className="icon"
          aria-label={t.layerUp}
          title={t.layerUp}
          disabled={several || place === siblings.length - 1}
          onClick={() => run({ type: 'moveLayer', layerId: selected.id, by: 1 })}
        >
          ↑
        </button>
        <button
          type="button"
          className="icon"
          aria-label={t.layerDown}
          title={t.layerDown}
          disabled={several || place === 0}
          onClick={() => run({ type: 'moveLayer', layerId: selected.id, by: -1 })}
        >
          ↓
        </button>
        <button type="button" disabled={several} onClick={() => run(duplicateCommand(project, selected))}>
          {t.duplicateLayer}
        </button>
        <button
          type="button"
          disabled={several || layers.length === 1}
          onClick={() => run({ type: 'removeLayer', layerId: selected.id })}
        >
          {t.removeLayer}
        </button>
        <button
          type="button"
          title={t.groupButtonHint}
          onClick={() => run({ type: 'group', layerIds: selection, group: createGroup(project) })}
        >
          {t.group}
        </button>
        {selected.type === 'group' && !several && (
          <button type="button" title={t.ungroupHint} onClick={() => run({ type: 'ungroup', layerId: selected.id })}>
            {t.ungroup}
          </button>
        )}
      </div>
      {!several && layers.some((layer) => layer.type === 'group' && layer !== selected) && (
        <MoveTo layers={layers} layer={selected} onMove={(parentId) => run({ type: 'reparent', layerId: selected.id, parentId })} />
      )}
    </details>
  );
}

/** Acts on choosing, and goes back to the prompt. */
function MoveTo(props: { layers: readonly Layer[]; layer: Layer; onMove: (parentId: string | null) => void }) {
  const { layers, layer, onMove } = props;
  const parents = possibleParents(layers, layer);
  const outside = layer.parentId !== null;
  return (
    <label className="field field-inline move-to">
      {t.moveTo}
      <select
        value=""
        disabled={isLocked(layers, layer) || (parents.length === 0 && !outside)}
        onChange={(event) => onMove(event.target.value === '/' ? null : event.target.value)}
      >
        <option value="" disabled>
          {t.moveToChoose}
        </option>
        {outside && <option value="/">{t.outsideGroups}</option>}
        {parents.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </select>
    </label>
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

function LockIcon({ closed }: { closed: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor">
      <rect x="3.5" y="7.5" width="9" height="6" rx="1" fill={closed ? 'currentColor' : 'none'} />
      <path d={closed ? 'M5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5' : 'M5.5 7.5V5a2.5 2.5 0 0 1 4.8-1'} />
    </svg>
  );
}
