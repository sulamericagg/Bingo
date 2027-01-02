"""Cabeca e maos do Victor Blackwood, refeitas do zero a partir das pranchas do autor.

uso: python3 tools/victor_cabeca.py --pranchas PASTA --base PASTA/mpfb/data --pecas PASTA/assets [--saida jogo/assets/modelos] [--trab PASTA]

  --pranchas  pasta com 20-cabeca-frente, 21-cabeca-perfil-esq, 22-cabeca-perfil-dir, 24-cabeca-costas e 27-maos-palma-dorso (.jpg) (ficam fora do repositorio)
  --base      src/mpfb/data do MPFB2 (malha e alvos CC0)
  --pecas     makehuman_system_assets_cc0.zip aberto (dentes, lingua e pele CC0)

precisa de: pip install bpy numpy scipy opencv-python-headless
As medidas lidas nas pranchas (contorno de olho, boca, orelha, perfil, rugas) estao em tools/victor/medidas.py, forma.py e textura.py.
Os 478 pontos do rosto ja detectados estao em pontos_prancha.json e pontos_base.json; pontos.py os refaz se a prancha mudar.
Licencas em tools/victor_cabeca.LICENCAS.txt."""
import argparse,os,shutil,subprocess,sys,tempfile,time
AQUI=os.path.dirname(os.path.abspath(__file__))
def main():
    a=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    for n in('pranchas','base','pecas'): a.add_argument('--'+n,required=True)
    a.add_argument('--saida',default=os.path.join(AQUI,'../jogo/assets/modelos'));a.add_argument('--trab');a.add_argument('--so',choices=['cabeca','maos']);o=a.parse_args()
    t=os.path.abspath(o.trab or tempfile.mkdtemp(prefix='victor_'));[os.makedirs(os.path.join(t,p),exist_ok=True) for p in('ref','w')];os.makedirs(o.saida,exist_ok=True)
    for f in('20-cabeca-frente','21-cabeca-perfil-esq','22-cabeca-perfil-dir','24-cabeca-costas','27-maos-palma-dorso'): shutil.copy(os.path.join(o.pranchas,f+'.jpg'),os.path.join(t,'ref'))
    shutil.copy(AQUI+'/victor/pontos_prancha.json',t+'/w/foto.json');shutil.copy(AQUI+'/victor/pontos_base.json',t+'/w/neutro.json');shutil.copy(AQUI+'/victor/pontos_02.json',t+'/w/foto02.json')
    e=dict(os.environ,VICTOR_TRAB=t,VICTOR_BASE=os.path.abspath(o.base),VICTOR_PECAS=os.path.abspath(o.pecas),VICTOR_SAIDA=os.path.abspath(o.saida),PYTHONDONTWRITEBYTECODE='1')
    # neutro: malha base | ajuste: casa com a prancha | uv | textura: cor, normal e rugosidade | depois as pecas e a exportacao
    for p in(['neutro','ajuste','uv','textura','olho','cabelo','gel','dentes','exporta'] if o.so!='maos' else ['neutro','ajuste','uv'])+(['mao'] if o.so!='cabeca' else []):
        i=time.time();r=subprocess.run([sys.executable,f'{AQUI}/victor/{p}.py'],env=e,cwd=t,capture_output=True,text=True)
        if r.returncode: sys.exit(f'{p} falhou:\n{r.stdout[-1500:]}\n{r.stderr[-3000:]}')
        print(f'{p}: {time.time()-i:.0f} s',*[l for l in r.stdout.splitlines() if 'triangulos' in l or ' tri ' in l],sep='\n  ' if 0 else '  ',flush=True)
if __name__=='__main__': main()
