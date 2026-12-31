/* Importe primeiro num teste de node: um documento de mentira, para o código que desenha textura montar sem tela. */
const nada = (): unknown =>
  new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 256 : k === 'data' ? new Uint8ClampedArray(256 * 256 * 4) : k === 'then' ? undefined : nada()),
    apply: () => nada(),
    construct: () => nada() as object,
    set: () => true,
  });
const g = globalThis as unknown as Record<string, unknown>;
g.document = { createElement: nada, createElementNS: nada, documentElement: nada(), head: nada(), body: nada(), querySelector: () => null };
g.window ??= globalThis;
g.addEventListener ??= () => undefined;
g.location ??= { search: '' };
g.localStorage ??= { getItem: () => null, setItem: () => undefined };
g.ImageData ??= class {
  data: Uint8ClampedArray;
  constructor(public width: number, public height: number) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
};
export {};
