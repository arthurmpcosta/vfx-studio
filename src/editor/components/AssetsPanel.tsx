import type { ValidationIssue } from '../../model/fields';
import { gridOf, sliceGrid, type FrameGrid } from '../../model/frames';
import { ASSET_FILTERS, LIMITS, type Asset } from '../../model/project';
import { createLayer } from '../composition';
import type { AssetPatch } from '../commands';
import type { EditorState, EditorStore } from '../store';
import { t } from '../strings';
import { NumberField, SelectField, TextField, type GestureHandlers } from './fields';

export function AssetsPanel(props: {
  state: EditorState;
  store: EditorStore;
  run: EditorStore['dispatch'];
  onImport: () => void;
}) {
  const { state, store, run } = props;
  const { project, selectedLayerId } = state;
  return (
    <details open>
      <summary>{t.assets}</summary>
      <p className="hint">{t.assetsHint}</p>
      <button type="button" onClick={props.onImport}>
        {t.importImage}
      </button>
      <ul className="assets" aria-label={t.assets}>
        {project.assets.map((asset) => (
          <li key={asset.id}>
            <details>
              <summary>
                <Thumbnail asset={asset} />
                <span>
                  <strong>{asset.name}</strong>
                  <small>{t.frameInfo(asset.frames.length, asset.frames[0]!.width, asset.frames[0]!.height)}</small>
                </span>
              </summary>
              <AssetFields asset={asset} store={store} />
              <div className="group wrap">
                <button
                  type="button"
                  onClick={() =>
                    run({
                      type: 'addLayer',
                      layer: createLayer(project, { type: 'sprite', asset }),
                      aboveId: selectedLayerId,
                    })
                  }
                >
                  {t.useAsset}
                </button>
                <button type="button" onClick={() => run({ type: 'removeAsset', assetId: asset.id })}>
                  {t.removeAsset}
                </button>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}

function imageUrl(asset: Asset): string {
  return `data:image/png;base64,${asset.data}`;
}

/** First frame only. */
function Thumbnail({ asset }: { asset: Asset }) {
  const { x, y, width, height } = asset.frames[0]!;
  return (
    <svg className="thumbnail" viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
      <image href={imageUrl(asset)} width={asset.width} height={asset.height} />
    </svg>
  );
}

function AssetFields({ asset, store }: { asset: Asset; store: EditorStore }) {
  const { frames, width, height } = asset;
  const grid = gridOf(asset);
  const gesture: GestureHandlers = { begin: () => store.beginGesture(), end: () => store.endGesture() };
  const update = (patch: AssetPatch) => store.dispatch({ type: 'asset', assetId: asset.id, patch });

  const slice = (change: Partial<FrameGrid>, count?: number): readonly ValidationIssue[] => {
    const next = sliceGrid(width, height, { ...grid, ...change }, count);
    return next.length > 0 ? update({ frames: next }) : [{ path: '', message: t.gridDoesNotFit }];
  };
  const field = (label: string, value: number, min: number, max: number, apply: (value: number) => readonly ValidationIssue[]) => (
    <NumberField
      text={{ label }}
      value={value}
      spec={{ kind: 'number', integer: true, min, max }}
      gesture={gesture}
      onApply={apply}
    />
  );

  return (
    <div className="fields">
      <svg className="frame-map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t.frameInfo(frames.length, frames[0]!.width, frames[0]!.height)}>
        <image href={imageUrl(asset)} width={width} height={height} />
        {frames.map((frame, index) => (
          <rect key={index} {...frame} />
        ))}
      </svg>
      <div className="pair">
        {field(t.columns, grid.columns, 1, LIMITS.framesPerAsset, (columns) => slice({ columns }))}
        {field(t.rows, grid.rows, 1, LIMITS.framesPerAsset, (rows) => slice({ rows }))}
        {field(t.margin, grid.margin, 0, LIMITS.assetSidePx, (margin) => slice({ margin }, frames.length))}
        {field(t.spacing, grid.spacing, 0, LIMITS.assetSidePx, (spacing) => slice({ spacing }, frames.length))}
      </div>
      {field(t.frameCount, frames.length, 1, Math.min(LIMITS.framesPerAsset, grid.columns * grid.rows), (count) =>
        slice({}, count),
      )}
      <SelectField
        text={{ label: t.assetFilter }}
        value={asset.filter}
        options={ASSET_FILTERS}
        onApply={(filter) => update({ filter })}
      />
      <TextField label={t.assetName} value={asset.name} onApply={(name) => update({ name })} />
      <TextField label={t.assetAuthor} value={asset.author} onApply={(author) => update({ author })} />
      <TextField label={t.assetLicense} value={asset.license} onApply={(license) => update({ license })} />
    </div>
  );
}
