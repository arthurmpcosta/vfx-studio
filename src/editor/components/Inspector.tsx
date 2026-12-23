import { useState } from 'react';
import type { FieldTable, HexColor } from '../../model/fields';
import {
  CANVAS_FIELDS,
  EMITTER_FIELDS,
  HALO_FIELDS,
  LAYER_FIELDS,
  PROJECT_FIELDS,
  type EmitterProperties,
  type HaloProperties,
  type Layer,
  type Project,
} from '../../model/project';
import type { EditorState, EditorStore } from '../store';
import { EMITTER_TEXT, HALO_TEXT, LAYER_TEXT, t, type FieldText } from '../strings';
import {
  CheckField,
  ColorField,
  NumberField,
  SelectField,
  TextField,
  type GestureHandlers,
  type SliderRange,
} from './fields';

type Tab = 'basic' | 'advanced' | 'project';
const TABS: readonly Tab[] = ['basic', 'advanced', 'project'];

/** Practical slider ranges, narrower than the valid ones where that helps precision. */
const SLIDERS: Readonly<Record<string, SliderRange>> = {
  x: { min: -256, max: 256, step: 1 },
  y: { min: -256, max: 256, step: 1 },
  startMs: { min: 0, max: 6000, step: 10 },
  durationMs: { min: 10, max: 6000, step: 10 },
  ratePerSecond: { min: 0, max: 500, step: 1 },
  burstCount: { min: 0, max: 300, step: 1 },
  maxParticles: { min: 1, max: 2000, step: 1 },
  spawnRadiusPx: { min: 0, max: 200, step: 1 },
  lifeMs: { min: 10, max: 4000, step: 10 },
  speedPxPerS: { min: 0, max: 800, step: 1 },
  directionDeg: { min: -180, max: 180, step: 1 },
  spreadDeg: { min: 0, max: 360, step: 1 },
  accelXPxPerS2: { min: -1500, max: 1500, step: 10 },
  accelYPxPerS2: { min: -1500, max: 1500, step: 10 },
  sizeStartPx: { min: 0, max: 200, step: 1 },
  sizeEndPx: { min: 0, max: 400, step: 1 },
  radiusStartPx: { min: 0, max: 300, step: 1 },
  radiusEndPx: { min: 0, max: 300, step: 1 },
  fadeInMs: { min: 0, max: 3000, step: 10 },
  fadeOutMs: { min: 0, max: 3000, step: 10 },
  pulseHz: { min: 0, max: 15, step: 0.1 },
};
const UNIT_SLIDER: SliderRange = { min: 0, max: 1, step: 0.01 };

type LayerKey = keyof typeof LAYER_TEXT;
const LAYER_ADVANCED: readonly LayerKey[] = ['x', 'y', 'startMs', 'durationMs'];

function emitterKeys(tab: 'basic' | 'advanced', p: EmitterProperties): readonly (keyof EmitterProperties)[] {
  return tab === 'basic'
    ? [
        'emissionMode',
        p.emissionMode === 'burst' ? 'burstCount' : 'ratePerSecond',
        'colorStart',
        'speedPxPerS',
        'lifeMs',
        'spreadDeg',
        'sizeStartPx',
        'opacityStart',
      ]
    : [
        'shape',
        'directionDeg',
        'accelXPxPerS2',
        'accelYPxPerS2',
        'spawnRadiusPx',
        'maxParticles',
        'sizeEndPx',
        'colorEnd',
        'opacityEnd',
        'lifeVariation',
        'speedVariation',
        'sizeVariation',
      ];
}

function haloKeys(tab: 'basic' | 'advanced'): readonly (keyof HaloProperties)[] {
  return tab === 'basic'
    ? ['opacity', 'color', 'radiusStartPx', 'radiusEndPx']
    : ['fadeInMs', 'fadeOutMs', 'pulseAmount', 'pulseHz'];
}

function PropertyField(props: {
  name: string;
  table: FieldTable;
  text: FieldText;
  value: unknown;
  gesture: GestureHandlers;
  onApply: (value: unknown) => ReturnType<EditorStore['dispatch']>;
}) {
  const { name, text, value, gesture, onApply } = props;
  const spec = props.table[name]!;
  switch (spec.kind) {
    case 'number':
      return (
        <NumberField
          text={text}
          value={value as number}
          spec={spec}
          slider={SLIDERS[name] ?? UNIT_SLIDER}
          gesture={gesture}
          onApply={onApply}
        />
      );
    case 'color':
      return <ColorField text={text} value={value as HexColor} gesture={gesture} onApply={onApply} />;
    case 'enum':
      return <SelectField text={text} value={value as string} options={spec.values} onApply={onApply} />;
    default:
      return null;
  }
}

function LayerFields(props: { layer: Layer; tab: 'basic' | 'advanced'; store: EditorStore; gesture: GestureHandlers }) {
  const { layer, tab, store, gesture } = props;
  const layerId = layer.id;
  const isEmitter = layer.type === 'emitter';
  const propertyKeys: readonly string[] = isEmitter ? emitterKeys(tab, layer.properties) : haloKeys(tab);
  const values = layer.properties as unknown as Record<string, unknown>;
  const texts: Readonly<Record<string, FieldText>> = isEmitter ? EMITTER_TEXT : HALO_TEXT;
  const commonKeys: readonly LayerKey[] = tab === 'basic' ? ['blend'] : LAYER_ADVANCED;

  return (
    // Keyed by layer so unfinished typing never leaks into another layer.
    <div key={layerId} className="fields">
      {tab === 'basic' && (
        <TextField
          label={t.layerName}
          value={layer.name}
          onApply={(name) => store.dispatch({ type: 'layer', layerId, patch: { name } })}
        />
      )}
      {propertyKeys.map((key) => (
        <PropertyField
          key={key}
          name={key}
          table={isEmitter ? EMITTER_FIELDS : HALO_FIELDS}
          text={texts[key]!}
          value={values[key]}
          gesture={gesture}
          onApply={(value) => store.dispatch({ type: 'layerProperties', layerId, patch: { [key]: value } })}
        />
      ))}
      {commonKeys.map((key) => (
        <PropertyField
          key={key}
          name={key}
          table={LAYER_FIELDS}
          text={LAYER_TEXT[key]}
          value={layer[key]}
          gesture={gesture}
          onApply={(value) => store.dispatch({ type: 'layer', layerId, patch: { [key]: value } })}
        />
      ))}
    </div>
  );
}

function ProjectFields({ project, store, gesture }: { project: Project; store: EditorStore; gesture: GestureHandlers }) {
  return (
    <div className="fields">
      <TextField
        label={t.projectName}
        value={project.metadata.name}
        onApply={(name) => store.dispatch({ type: 'metadata', patch: { name } })}
      />
      <TextField
        label={t.author}
        value={project.metadata.author}
        onApply={(author) => store.dispatch({ type: 'metadata', patch: { author } })}
      />
      <NumberField
        text={{ label: t.duration, unit: 'ms' }}
        value={project.durationMs}
        spec={PROJECT_FIELDS.durationMs}
        slider={{ min: 100, max: 10_000, step: 100 }}
        gesture={gesture}
        onApply={(durationMs) => store.dispatch({ type: 'project', patch: { durationMs } })}
      />
      <CheckField
        label={t.loop}
        checked={project.loop}
        onApply={(loop) => store.dispatch({ type: 'project', patch: { loop } })}
      />
      <NumberField
        text={{ label: t.seed }}
        value={project.seed}
        spec={PROJECT_FIELDS.seed}
        gesture={gesture}
        onApply={(seed) => store.dispatch({ type: 'project', patch: { seed } })}
      />
      <button
        type="button"
        onClick={() => {
          const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
          store.dispatch({ type: 'project', patch: { seed } });
        }}
      >
        {t.newSeed}
      </button>
      <NumberField
        text={{ label: t.canvasWidth, unit: 'px' }}
        value={project.canvas.width}
        spec={CANVAS_FIELDS.width}
        gesture={gesture}
        onApply={(width) => store.dispatch({ type: 'canvas', patch: { width } })}
      />
      <NumberField
        text={{ label: t.canvasHeight, unit: 'px' }}
        value={project.canvas.height}
        spec={CANVAS_FIELDS.height}
        gesture={gesture}
        onApply={(height) => store.dispatch({ type: 'canvas', patch: { height } })}
      />
    </div>
  );
}

export function Inspector({ state, store }: { state: EditorState; store: EditorStore }) {
  const [tab, setTab] = useState<Tab>('basic');
  const layer = state.project.layers.find((item) => item.id === state.selectedLayerId)!;
  const gesture: GestureHandlers = {
    begin: () => store.beginGesture(),
    end: () => store.endGesture(),
  };
  return (
    <section className="panel inspector" aria-label={t.inspector}>
      <div className="tabs" role="group" aria-label={t.inspector}>
        {TABS.map((item) => (
          <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>
            {t[item]}
          </button>
        ))}
      </div>
      <div className="panel-scroll" data-testid="inspector-scroll">
        {tab === 'project' ? (
          <ProjectFields key={state.loadCount} project={state.project} store={store} gesture={gesture} />
        ) : (
          <LayerFields
            key={`${state.loadCount}-${layer.id}`}
            layer={layer}
            tab={tab}
            store={store}
            gesture={gesture}
          />
        )}
      </div>
    </section>
  );
}
