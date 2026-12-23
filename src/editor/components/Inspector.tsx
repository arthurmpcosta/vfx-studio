import { useState, type ReactNode } from 'react';
import type { FieldTable, HexColor, ValidationIssue, ValueCurve } from '../../model/fields';
import {
  CANVAS_FIELDS,
  EMITTER_FIELDS,
  HALO_FIELDS,
  LAYER_FIELDS,
  PROJECT_FIELDS,
  SPRITE_FIELDS,
  type EmitterProperties,
  type HaloProperties,
  type Layer,
  type Project,
  type SpriteProperties,
} from '../../model/project';
import type { EditorState, EditorStore } from '../store';
import { EMITTER_TEXT, HALO_TEXT, LAYER_TEXT, SPRITE_TEXT, t, type FieldText } from '../strings';
import { CurveField } from './CurveField';
import {
  CheckField,
  ColorField,
  NumberField,
  SelectField,
  TextField,
  type GestureHandlers,
  type SliderRange,
} from './fields';
import { RampField } from './RampField';

type Tab = 'basic' | 'advanced' | 'project';
const TABS: readonly Tab[] = ['basic', 'advanced', 'project'];

/** Practical slider ranges, narrower than the valid ones where that helps precision. */
const SLIDERS: Readonly<Record<string, SliderRange>> = {
  x: { min: -256, max: 256, step: 1 },
  y: { min: -256, max: 256, step: 1 },
  rotationDeg: { min: -180, max: 180, step: 1 },
  scaleX: { min: -4, max: 4, step: 0.05 },
  scaleY: { min: -4, max: 4, step: 0.05 },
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
  framesPerSecond: { min: 0, max: 60, step: 1 },
  rotationVariationDeg: { min: 0, max: 360, step: 1 },
  spinDegPerS: { min: -720, max: 720, step: 5 },
  spinVariation: { min: 0, max: 2, step: 0.01 },
  sizeOverLife: { min: 0, max: 200, step: 1 },
  trailMs: { min: 20, max: 1000, step: 10 },
  trailLengthPx: { min: 1, max: 400, step: 1 },
  trailWidth: { min: 0, max: 2, step: 0.01 },
  firstFrame: { min: 0, max: 31, step: 1 },
  lastFrame: { min: 0, max: 31, step: 1 },
  radiusStartPx: { min: 0, max: 300, step: 1 },
  radiusEndPx: { min: 0, max: 300, step: 1 },
  fadeInMs: { min: 0, max: 3000, step: 10 },
  fadeOutMs: { min: 0, max: 3000, step: 10 },
  pulseHz: { min: 0, max: 15, step: 0.1 },
};
const UNIT_SLIDER: SliderRange = { min: 0, max: 1, step: 0.01 };

type Dispatched = readonly ValidationIssue[];
type AnyProperties = EmitterProperties | HaloProperties | SpriteProperties;

const TABLES: Readonly<Record<Layer['type'], FieldTable>> = {
  emitter: EMITTER_FIELDS,
  halo: HALO_FIELDS,
  sprite: SPRITE_FIELDS,
};
const TEXTS: Readonly<Record<Layer['type'], Readonly<Record<string, FieldText>>>> = {
  emitter: EMITTER_TEXT,
  halo: HALO_TEXT,
  sprite: SPRITE_TEXT,
};

/** Main settings, in the order they are shown. */
function basicKeys(layer: Layer): readonly string[] {
  if (layer.type === 'halo') return ['opacity', 'color', 'radiusStartPx', 'radiusEndPx'];
  if (layer.type === 'sprite') return ['assetId', 'opacity', 'tint', 'playback', 'framesPerSecond'];
  const p = layer.properties;
  return [
    'shape',
    ...(p.shape === 'image' ? ['assetId'] : []),
    'emissionMode',
    p.emissionMode === 'burst' ? 'burstCount' : 'ratePerSecond',
    'colorOverLife',
    'speedPxPerS',
    'lifeMs',
    'spreadDeg',
    'sizeOverLife',
    'opacityOverLife',
  ];
}

type GroupId = keyof typeof t.groups;

/** The remaining settings, by subject. */
function advancedGroups(layer: Layer): readonly (readonly [GroupId, readonly string[]])[] {
  if (layer.type === 'halo') return [['fades', ['fadeInMs', 'fadeOutMs', 'pulseAmount', 'pulseHz']]];
  if (layer.type === 'sprite') {
    return [['anim', ['firstFrame', 'lastFrame', 'anchorX', 'anchorY', 'fadeInMs', 'fadeOutMs']]];
  }
  const p = layer.properties;
  return [
    ['life', ['sizeOverLife', 'opacityOverLife', 'colorOverLife', 'lifeVariation', 'sizeVariation']],
    [
      'motion',
      ['directionDeg', 'accelXPxPerS2', 'accelYPxPerS2', 'spawnRadiusPx', 'speedVariation', 'maxParticles'],
    ],
    ['trail', p.trailEnabled ? TRAIL_KEYS : TRAIL_KEYS.slice(0, 1)],
    [
      'look',
      [
        ...(p.shape === 'image' ? ['frameMode', ...(p.frameMode === 'fps' ? ['framesPerSecond'] : [])] : []),
        'orientation',
        'rotationDeg',
        'rotationVariationDeg',
        'spinDegPerS',
        'spinVariation',
      ],
    ],
  ];
}

const TRAIL_KEYS = [
  'trailEnabled',
  'trailMs',
  'trailLengthPx',
  'trailOpacity',
  'trailWidth',
  'trailTaper',
  'trailFade',
] as const;
const TRANSFORM_KEYS = ['x', 'y', 'rotationDeg', 'scaleX', 'scaleY'] as const;
const TIME_KEYS = ['startMs', 'durationMs'] as const;

function PropertyField(props: {
  name: string;
  table: FieldTable;
  text: FieldText;
  value: unknown;
  project: Project;
  gesture: GestureHandlers;
  onApply: (value: unknown) => Dispatched;
}) {
  const { name, text, value, project, gesture, onApply } = props;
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
      return (
        <SelectField
          text={text}
          value={value as string}
          options={spec.values}
          unavailable={name === 'shape' && project.assets.length === 0 ? ['image'] : []}
          onApply={onApply}
        />
      );
    case 'boolean':
      return <CheckField label={text.label} checked={value as boolean} onApply={onApply} />;
    case 'asset':
      return (
        <SelectField
          text={text}
          value={value as string}
          options={project.assets.map((asset) => asset.id)}
          labels={Object.fromEntries(project.assets.map((asset) => [asset.id, asset.name]))}
          onApply={onApply}
        />
      );
    case 'curve':
      return (
        <CurveField
          text={text}
          value={value as ValueCurve}
          min={spec.min}
          max={spec.max}
          gesture={gesture}
          onApply={onApply}
        />
      );
    case 'ramp':
      return <RampField text={text} value={value as EmitterProperties['colorOverLife']} gesture={gesture} onApply={onApply} />;
    case 'text':
      return null;
  }
}

/**
 * The simple face of a curve. With two points, its start and end. With more, one
 * control for the highest value that scales the whole curve and keeps its shape.
 */
function SimpleCurve(props: {
  name: string;
  text: FieldText;
  value: ValueCurve;
  min: number;
  max: number;
  gesture: GestureHandlers;
  onApply: (value: ValueCurve) => Dispatched;
}) {
  const { name, text, value, min, max, gesture, onApply } = props;
  const { keys, interpolation } = value;
  const field = (label: string, shown: number, apply: (next: number) => ValueCurve['keys']) => (
    <NumberField
      text={{ ...text, label }}
      value={shown}
      spec={{ kind: 'number', min, max }}
      slider={SLIDERS[name] ?? UNIT_SLIDER}
      gesture={gesture}
      onApply={(next) => onApply({ interpolation, keys: apply(next) })}
    />
  );
  if (keys.length > 2) {
    const peak = Math.max(...keys.map((key) => key.value));
    const scaled = (next: number) =>
      keys.map((key) => ({ ...key, value: peak > 0 ? Math.min(max, (key.value / peak) * next) : next }));
    return field(t.peak(text.label), peak, scaled);
  }
  const [first, last] = [keys[0]!, keys[1]!];
  return (
    <>
      {field(text.label, first.value, (next) => [{ ...first, value: next }, last])}
      {field(t.final(text.label), last.value, (next) => [first, { ...last, value: next }])}
    </>
  );
}

function Group(props: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="field-group" open={props.open}>
      <summary>{props.title}</summary>
      <div className="fields">{props.children}</div>
    </details>
  );
}

function LayerFields(props: {
  layer: Layer;
  project: Project;
  tab: 'basic' | 'advanced';
  store: EditorStore;
  gesture: GestureHandlers;
}) {
  const { layer, project, tab, store, gesture } = props;
  const layerId = layer.id;
  const table = TABLES[layer.type];
  const texts = TEXTS[layer.type];
  const values = layer.properties as unknown as Record<string, unknown>;
  const setProperties = (patch: Partial<AnyProperties>) => store.dispatch({ type: 'layerProperties', layerId, patch });
  const setLayer = (patch: Partial<Layer>) => store.dispatch({ type: 'layer', layerId, patch });

  const applyProperty = (key: string, value: unknown): Dispatched => {
    if (key !== 'shape' || layer.type !== 'emitter') return setProperties({ [key]: value });
    const shape = value as EmitterProperties['shape'];
    const { shape: old, assetId } = layer.properties;
    return setProperties({
      shape,
      // Sparks only make sense along their motion; other shapes start upright.
      ...(shape === 'spark' && { orientation: 'velocity' }),
      ...(old === 'spark' && shape !== 'spark' && { orientation: 'fixed' }),
      ...(shape === 'image' && { assetId: assetId ?? project.assets[0]?.id ?? null }),
    });
  };

  const property = (key: string) => (
    <PropertyField
      key={key}
      name={key}
      table={table}
      text={texts[key]!}
      value={values[key]}
      project={project}
      gesture={gesture}
      onApply={(value) => applyProperty(key, value)}
    />
  );
  const common = (key: keyof typeof LAYER_TEXT) => (
    <PropertyField
      key={`layer-${key}`}
      name={key}
      table={LAYER_FIELDS}
      text={LAYER_TEXT[key]}
      value={layer[key]}
      project={project}
      gesture={gesture}
      onApply={(value) => setLayer({ [key]: value })}
    />
  );

  const simple = (key: string) => {
    const spec = table[key]!;
    if (spec.kind === 'curve') {
      return (
        <SimpleCurve
          key={key}
          name={key}
          text={texts[key]!}
          value={values[key] as ValueCurve}
          min={spec.min}
          max={spec.max}
          gesture={gesture}
          onApply={(value) => setProperties({ [key]: value })}
        />
      );
    }
    if (spec.kind !== 'ramp') return property(key);
    const ramp = values[key] as EmitterProperties['colorOverLife'];
    const recolor = (index: number) => (color: HexColor) =>
      setProperties({ [key]: { ...ramp, keys: ramp.keys.map((item, i) => (i === index ? { ...item, color } : item)) } });
    const last = ramp.keys.length - 1;
    const text = texts[key]!;
    return [
      <ColorField key={key} text={text} value={ramp.keys[0]!.color} gesture={gesture} onApply={recolor(0)} />,
      <ColorField
        key={`${key}-end`}
        text={{ label: t.final(text.label) }}
        value={ramp.keys[last]!.color}
        gesture={gesture}
        onApply={recolor(last)}
      />,
    ];
  };

  if (tab === 'basic') {
    return (
      <div className="fields">
        <TextField label={t.layerName} value={layer.name} onApply={(name) => setLayer({ name })} />
        {basicKeys(layer).map(simple)}
        {layer.type === 'sprite' && <UniformScale layer={layer} gesture={gesture} onApply={setLayer} />}
        {common('blend')}
      </div>
    );
  }
  return (
    <div className="groups">
      {advancedGroups(layer).map(([id, keys], index) => (
        <Group key={id} title={t.groups[id]} open={index < 2}>
          {id === 'life' && <p className="hint">{t.lifeHint}</p>}
          {keys.map(property)}
          {id === 'anim' && (
            <div className="group">
              <button type="button" onClick={() => setProperties({ anchorX: 0.5, anchorY: 0.5 })}>
                {t.anchorCentre}
              </button>
              <button type="button" onClick={() => setProperties({ anchorX: 0.5, anchorY: 1 })}>
                {t.anchorBase}
              </button>
            </div>
          )}
        </Group>
      ))}
      <Group title={t.groups.transform} open={layer.type !== 'emitter'}>
        {TRANSFORM_KEYS.map(common)}
      </Group>
      <Group title={t.groups.time} open={layer.type !== 'emitter'}>
        {TIME_KEYS.map(common)}
      </Group>
    </div>
  );
}

/** One control for both axes; keeps proportion and mirroring. */
function UniformScale(props: {
  layer: Layer;
  gesture: GestureHandlers;
  onApply: (patch: Pick<Layer, 'scaleX' | 'scaleY'>) => Dispatched;
}) {
  const { scaleX, scaleY } = props.layer;
  const size = Math.max(Math.abs(scaleX), Math.abs(scaleY));
  return (
    <NumberField
      text={{ label: t.scale, unit: '×' }}
      value={size}
      spec={{ kind: 'number', min: 0.01, max: LAYER_FIELDS.scaleX.max }}
      slider={{ min: 0.1, max: 8, step: 0.1 }}
      gesture={props.gesture}
      onApply={(next) =>
        props.onApply(
          size === 0
            ? { scaleX: next, scaleY: next }
            : { scaleX: (scaleX / size) * next, scaleY: (scaleY / size) * next },
        )
      }
    />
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
  const { project } = state;
  const layer = project.layers.find((item) => item.id === state.selectedLayerId)!;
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
          <ProjectFields key={state.loadCount} project={project} store={store} gesture={gesture} />
        ) : (
          <LayerFields
            // By layer, so unfinished typing never leaks into another one.
            key={`${state.loadCount}-${layer.id}`}
            layer={layer}
            project={project}
            tab={tab}
            store={store}
            gesture={gesture}
          />
        )}
      </div>
    </section>
  );
}
