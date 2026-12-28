/** O grupo está na tela de "todos prontos?" / 3-2-1 / abertura (start.ts)? Leve: o duelo espera isso acabar para começar. */
let busy = 0;
export const syncBusy = (): boolean => busy > 0;
export function holdSync(): () => void {
  busy++;
  let on = true;
  return () => {
    if (on) busy--;
    on = false;
  };
}
