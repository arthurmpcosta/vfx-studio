import type { Bytes } from './bytes';

export function bytesFromBase64(base64: string): Bytes {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

export function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  // Argument lists are limited, so convert in blocks.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
