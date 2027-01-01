"""folha de contato: python folha.py saida anim n [az] [altura] [centro x,y,z]"""
import sys,json
from tira import *
I=json.load(open(SAI+'anim.json'));a=sys.argv[2:];F=[];cols=int(a[1].split('/')[0])
for i in range(0,len(a),5):
    n,k,az,alt,c=a[i:i+5];k=int(k);c=[float(x) for x in c.split(',')];T=I[n]['duracao_s']
    F+=[dict(w=230,h=330,anim=n,t=T*j/(k-1),az=float(az),alt=float(alt),alvo=c,piso=1,el=6) for j in range(k)]
faz(sys.argv[1],F,cols=cols)
