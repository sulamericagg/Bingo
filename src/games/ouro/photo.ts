/* OURO TRUCK — foto da tela 3D sem os botões: no celular abre o "enviar para" do aparelho; no computador baixa.
 *   snap(canvas, tela)      (chame logo depois de desenhar o quadro) */
import { sfx } from '../../3d/common/sfx';
import { isNative } from '../../core/platform';

const NAME = 'ouro-truck.jpg';
const b64 = (b: Blob): Promise<string> =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });
export async function manda(b: Blob): Promise<void> {
  if (isNative) {
    // o WebView não sabe baixar nem enviar arquivo: passa pelo cache do aplicativo
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: NAME, data: await b64(b), directory: Directory.Cache });
    return void (await Share.share({ title: 'Ouro Truck', files: [uri] }));
  }
  const f = new File([b], NAME, { type: 'image/jpeg' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [f] })) return nav.share({ files: [f], title: 'Ouro Truck' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = NAME;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export function snap(cv: HTMLCanvasElement, wrap: HTMLElement): void {
  // desistir do envio também cai aqui: não é erro
  cv.toBlob((b) => b && void manda(b).catch(() => {}), 'image/jpeg', 0.92);
  const fl = document.createElement('div');
  fl.className = 'ot-flash';
  wrap.appendChild(fl);
  setTimeout(() => fl.remove(), 500);
  sfx.click();
}
