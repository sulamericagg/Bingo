import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from './platform';
import { save } from './storage';

/** Espelho da vibração (o controle físico vibra junto — src/ui/input/gamepad.ts). força 0..1, ms. */
let mirror: ((strength: number, ms: number) => void) | null = null;
export function setHapticsMirror(f: ((strength: number, ms: number) => void) | null): void {
  mirror = f;
}

export function tap(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
  if (!save.haptics) return;
  mirror?.(strength === 'heavy' ? 0.9 : strength === 'medium' ? 0.55 : 0.3, strength === 'heavy' ? 120 : strength === 'medium' ? 70 : 40);
  if (isNative) {
    const style = strength === 'heavy' ? ImpactStyle.Heavy : strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
    Haptics.impact({ style }).catch(() => {});
  } else if (navigator.vibrate) {
    navigator.vibrate(strength === 'heavy' ? 40 : strength === 'medium' ? 18 : 8);
  }
}

export function success(): void {
  if (!save.haptics) return;
  mirror?.(0.6, 180);
  if (isNative) Haptics.notification({ type: NotificationType.Success }).catch(() => {});
  else navigator.vibrate?.([10, 40, 20]);
}
