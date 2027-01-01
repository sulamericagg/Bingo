"""Recorta passos e barulhinhos de gravacoes livres (CC0, ver jogo/LICENCAS.txt). Uso: sons_reais.py <pasta com os mp3>"""
import subprocess,sys,numpy as np
P,S=sys.argv[1],'/home/user/Bingo/jogo/assets/som/';sr=44100
le=lambda n:np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{P}/{n}.mp3','-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout,np.float32).copy()
def poe(n,a,pico=.8,fi=.003,fo=.06,k='80k'):
    a=a*pico/np.abs(a).max();i,o=int(fi*sr),int(fo*sr);a[:i]*=np.linspace(0,1,i);a[-o:]*=np.linspace(1,0,o)**2
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-b:a',k,S+n+'.mp3'],input=a.astype(np.float32).tobytes(),check=True)
def picos(a,dist,lim):
    n=441;e=np.array([np.abs(a[i:i+n]).max() for i in range(0,len(a)-n,n)]);r=[];i=0;q=lim*e.max()
    while i<len(e):
        if e[i]>q: r.append(i*n);i+=int(dist*100)
        else: i+=1
    return r
a=le('pt');p=picos(a,.33,.35);print('piso',len(p))
# quatro passos diferentes e limpos
q=[i for i in p if i>sr*.02 and i+int(.34*sr)<len(a)];q=q[1::max(1,len(q)//5)][:4]
for k,i in enumerate(q): poe(f'passo_piso{k}',a[i-int(.018*sr):i+int(.30*sr)],.7)
a=le('pm');p=picos(a,.9,.4);print('metal',len(p))
for k,i in enumerate(p[1:5]): poe(f'passo_metal{k}',a[max(0,i-int(.018*sr)):i+int(.62*sr)],.62,fo=.2)
def corte(n,ini,d,saida,pico): a=le(n);poe(saida,a[int(ini*sr):int((ini+d)*sr)],pico,fo=.25)
for n,pico,d in (('sininho',.8,2.6),('fone',.8,1.1),('mic',.8,1.2),('bala',.8,1.5)):
    a=le(n);e=picos(a,9,.25)[0];poe(n,a[max(0,e-int(.02*sr)):e+int(d*sr)],pico,fo=.3);print(n,round(len(a)/sr,2),'comeca',round(e/sr,2))
