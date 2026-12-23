import { LIMITS, type Asset } from '../model/project';
import { readPng } from '../model/png';
import type { AssetImages } from '../persistence/assetImages';
import { base64FromBytes } from '../persistence/base64';
import { newId, uniqueName } from './composition';

/**
 * Turns a PNG file into an asset with a single frame, keeping its bytes untouched.
 * Rejects with a message for the user.
 */
export async function importImage(file: File, assets: readonly Asset[], images: AssetImages): Promise<Asset> {
  if (file.size > LIMITS.assetBytes) throw new Error(`o arquivo passa de ${LIMITS.assetBytes / 2 ** 20} MB`);
  const data = base64FromBytes(new Uint8Array(await file.arrayBuffer()));
  const png = readPng(data);
  if (!png) throw new Error('o arquivo não é um PNG');
  const { width, height } = png;
  if (Math.max(width, height) > LIMITS.assetSidePx) {
    throw new Error(`a imagem passa de ${LIMITS.assetSidePx} px de lado`);
  }
  const base = file.name.replace(/\.png$/i, '').trim().slice(0, 70) || 'Imagem';
  const asset: Asset = {
    id: newId('img', assets),
    name: uniqueName(base, assets),
    author: '',
    license: '',
    filter: 'nearest',
    width,
    height,
    mime: 'image/png',
    frames: [{ x: 0, y: 0, width, height }],
    data,
  };
  await images.load([asset]); // proves that it can be decoded
  return asset;
}
