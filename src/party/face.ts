/** O Bloop de um jogador (skin ou avatar montado) num <canvas> parado — usado pelas telas online. */
import { save } from '../core/storage';
import { drawAvatar, type AvatarData } from '../game/avatar';
import { drawPlayer, type PlayerPose } from '../game/character';
import { SKINS } from '../game/skins';

const pose: PlayerPose = { t: 0, blink: 0, lookX: 0.15, lookY: 0.1, sx: 1, sy: 1, mood: 'happy', lx: -0.5, ly: -0.7, still: true };

export function bloopFace(skin: string, avatar: unknown, size = 64): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const d = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(size * d);
  cv.style.width = cv.style.height = size + 'px';
  const c = cv.getContext('2d')!;
  c.scale((size * d) / 64, (size * d) / 64);
  c.translate(32, 36);
  try {
    if (skin === 'custom' && avatar && typeof avatar === 'object') drawAvatar(c, avatar as AvatarData, 21, pose);
    else drawPlayer(c, SKINS.find((s) => s.id === skin && s.id !== 'custom') ?? SKINS[0], 21, pose);
  } catch {
    /* visual desconhecido */
  }
  return cv;
}
export const myFace = (size = 64): HTMLCanvasElement => bloopFace(save.skin, save.skin === 'custom' ? save.avatar : undefined, size);
