"""Deixa todas as falas na mesma altura (-14 LUFS). Uso: nivela_voz.py [nomes...]  (sem nomes, todas)"""
import glob,json,re,subprocess,sys
from concurrent.futures import ThreadPoolExecutor as E
def um(f):
    r=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','loudnorm=I=-14:TP=-1.2:LRA=7:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;m=json.loads(r[r.rindex('{'):]);i=float(m['input_i'])
    if abs(i+14)<.7: return f,i,'ok'
    t=f+'.t.mp3';subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-af',f'volume={-14-i}dB,alimiter=limit=0.87:level=0','-ar','24000','-b:a','72k',t],check=True);subprocess.run(['mv',t,f]);return f,i,'nivelado'
for r in E(4).map(um,[f for f in sorted(glob.glob('/home/user/Bingo/jogo/assets/voz/*.mp3')) if len(sys.argv)<2 or f.split('/')[-1][:-4] in sys.argv[1:]]): print(r[0].split('/')[-1],*r[1:])
