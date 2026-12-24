import { useEffect, useRef, useState } from 'react';
import { blendingOf } from '../../export/metadata';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  groupByFamily,
  searchPresets,
  type Category,
  type Preset,
} from '../../presets/catalog';
import { PRESETS } from '../../presets/presets';
import { t } from '../strings';
import { LibraryPreview } from './LibraryPreview';

const thumbnailOf = (preset: Preset) => `${import.meta.env.BASE_URL}presets/${preset.id}.webp`;
const seconds = (ms: number) => String(ms / 1000).replace('.', ',');

/**
 * Library of presets: static thumbnails, and one animated preview for the chosen entry.
 * Loaded on demand, because the presets carry their images.
 */
export function LibraryDialog(props: {
  reducedMotion: boolean;
  onOpen: (preset: Preset) => void;
  /** Resolves to the reason when the project cannot take the preset. */
  onAdd: (preset: Preset) => Promise<string | null>;
  onClose: () => void;
}) {
  const { onOpen, onAdd, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const found = searchPresets(PRESETS, query, category);
  const sections = CATEGORIES.map((id) => ({
    id,
    families: groupByFamily(found.filter((preset) => preset.category === id)),
  })).filter(({ families }) => families.length > 0);
  /** What is on the list is what the details show, even while typing. */
  const chosen = found.find((preset) => preset.id === chosenId) ?? sections[0]?.families[0]?.presets[0] ?? null;

  const choose = (preset: Preset) => {
    setChosenId(preset.id);
    setProblem(null);
  };

  return (
    <dialog
      ref={dialogRef}
      className="library"
      aria-labelledby="library-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="library-head">
        <h2 id="library-title">{t.library.title}</h2>
        <input
          type="search"
          autoFocus
          value={query}
          aria-label={t.library.search}
          placeholder={t.library.searchHint}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="group" role="group" aria-label={t.library.categories}>
          <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)}>
            {t.library.all}
          </button>
          {CATEGORIES.map((id) => (
            <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>
              {CATEGORY_LABELS[id]}
            </button>
          ))}
        </div>
        <span className="muted" role="status">
          {t.library.results(found.length)}
        </span>
      </div>

      <div className="library-body">
        <div className="library-list">
          {sections.map(({ id, families }) => (
            <section key={id} aria-label={CATEGORY_LABELS[id]}>
              <h3>{CATEGORY_LABELS[id]}</h3>
              <div className="library-families">
                {families.map(({ family, presets }) => (
                  <div key={family} role="group" aria-label={family}>
                    <h4>{family}</h4>
                    <ul>
                      {presets.map((preset) => (
                        <li key={preset.id}>
                          <button
                            type="button"
                            className="library-card"
                            title={preset.description}
                            aria-pressed={preset === chosen}
                            onClick={() => choose(preset)}
                            onDoubleClick={() => onOpen(preset)}
                          >
                            <img src={thumbnailOf(preset)} alt="" loading="lazy" width={160} height={100} />
                            <strong>{preset.name}</strong>
                            <span className="muted">{preset.variation}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {!chosen && (
            <div className="library-empty">
              <p>{t.library.empty(query.trim())}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory(null);
                }}
              >
                {t.library.clear}
              </button>
            </div>
          )}
        </div>

        {chosen && (
          <section className="library-details" aria-label={t.library.details}>
            <LibraryPreview preset={chosen} thumbnail={thumbnailOf(chosen)} reducedMotion={props.reducedMotion} />
            <div className="library-text">
              <h3 data-testid="library-name">
                {chosen.name} <span className="muted">{chosen.nameEn}</span>
              </h3>
              <p>{chosen.description}</p>
              <p className="muted">
                {t.library.facts(
                  seconds(chosen.project.durationMs),
                  chosen.project.canvas.width,
                  chosen.project.canvas.height,
                  chosen.project.assets.length,
                )}
              </p>
              <p className="muted">{t.library.blending[blendingOf(chosen.project, false).layers]}</p>
              <h4>{t.library.construction}</h4>
              <p>{chosen.construction}</p>
              <details>
                <summary>{t.library.layers(chosen.project.layers.length)}</summary>
                <ol>
                  {chosen.project.layers.toReversed().map((layer) => (
                    <li key={layer.id}>
                      {layer.name} <span className="muted">{t.layerTypes[layer.type]}</span>
                    </li>
                  ))}
                </ol>
              </details>
              <ul className="library-tags">
                {chosen.tags.map((tag) => (
                  <li key={tag}>
                    <button type="button" onClick={() => setQuery(tag)}>
                      {tag}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="muted">
                {chosen.provenance} · {t.library.version(chosen.version)}
              </p>
            </div>
          </section>
        )}
      </div>

      {problem && (
        <p className="field-error" role="alert">
          {t.library.notAdded(problem)}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          {t.library.close}
        </button>
        <button
          type="button"
          disabled={!chosen}
          title={t.library.addHint}
          onClick={() => chosen && void onAdd(chosen).then(setProblem)}
        >
          {t.library.add}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!chosen}
          title={t.library.openHint}
          onClick={() => chosen && onOpen(chosen)}
        >
          {t.library.open}
        </button>
      </div>
    </dialog>
  );
}
