/* MÚSICA: o Ouro Truck ainda não tem a dele (o dono vai compor). Nada de tema do outro aplicativo aqui.
 * Quando a música chegar, é este arquivo que toca. Mesmas chamadas de src/audio/music/index.ts. */
export const music = {
  theme: null as string | null,
  state: 'calm' as const,
  play(): void {},
  setState(): void {},
  onState: (): (() => void) => () => {},
  setIntensity(): void {},
  sting(): void {},
  pause(): void {},
  resume(): void {},
};
export const renderTheme = async (): Promise<null> => null;
