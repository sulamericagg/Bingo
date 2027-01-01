"""Empilha sacos ja simulados (tools/sacos.py) num palete: cada saco assenta no relevo dos de baixo. Grava tools/arte/sacos_pilha4.npz (3 camadas) e pilha5 (4 camadas)."""
import numpy as np,math,random,os
from scipy.ndimage import gaussian_filter
D=os.path.dirname(os.path.abspath(__file__))+'/arte/';Z={n:np.load(D+f'sacos_{n}.npz') for n in ('cheio','pilha1','pilha2','pilha3')}
base=[Z['cheio']['v'][0]]+[Z[n]['v'][i] for n in ('pilha1','pilha3') for i in (0,1)]
def limpa(v):   # centra, alinha o comprido em x e apoia em z=0
    v=v.copy();v[:,:2]-=(v[:,:2].min(0)+v[:,:2].max(0))/2;w,e=np.linalg.eigh(np.cov(v[:,:2].T));a=math.atan2(e[1,1],e[0,1]);c,s=math.cos(-a),math.sin(-a);v[:,:2]=v[:,:2]@np.array([[c,s],[-s,c]]);v[:,2]-=v[:,2].min();r=np.ptp(v,0);return v*np.array([.77/r[0],.475/r[1],1])
base=[limpa(v) for v in base];G=.015;N=128;F=Z['cheio']['f']
def relevo(v):   # altura de cima do saco numa grade
    h=np.zeros((N,N));p=v[F].reshape(len(F),4,3)
    for a in np.linspace(0,1,7):
        for b in np.linspace(0,1,7):
            q=(p[:,0]*(1-a)+p[:,1]*a)*(1-b)+(p[:,3]*(1-a)+p[:,2]*a)*b;i=np.clip((q[:,0]/G+N/2).astype(int),0,N-1);j=np.clip((q[:,1]/G+N/2).astype(int),0,N-1);np.maximum.at(h,(i,j),q[:,2])
    return h
def le(h,v): i=np.clip((v[:,0]/G+N/2).astype(int),0,N-1);j=np.clip((v[:,1]/G+N/2).astype(int),0,N-1);return h[i,j]
for nome,n,s in (('pilha4',3,3),('pilha5',4,8)):
    g=random.Random(s);H=np.zeros((N,N));S=[]
    for k in range(n):
        m=-1 if k%2 else 1;HC=H.copy()
        for x,y,a in ((m*-.215,-.235,0),(m*-.215,.235,0),(m*.395,0,90)):
            if k==n-1 and g.random()<.34 and nome=='pilha5': continue
            b=g.choice(base)*np.array([g.choice((-1,1)),g.choice((-1,1)),g.uniform(1.15,1.42)]);fl=b.copy();t=math.radians(a+g.uniform(-5,5)*(1+k*.6));c,si=math.cos(t),math.sin(t);e=.012*k
            v=fl.copy();v[:,0]=fl[:,0]*c-fl[:,1]*si+x+g.uniform(-e,e)-.01*m;v[:,1]=fl[:,0]*si+fl[:,1]*c+y+g.uniform(-e,e)
            # embaixo copia o relevo; em cima so um eco suave dele
            lb=le(gaussian_filter(HC,1.6),v);h0=np.percentile(lb,70) if k else 0;lo=np.maximum(lb,h0-.045);al=h0+(np.maximum(le(gaussian_filter(HC,6),v),h0-.10)-h0)*.45
            alt=np.clip(v[:,2]/max(.01,v[:,2].max()),0,1);v[:,2]=v[:,2]*.96+lo*(1-alt)+al*alt-(.014 if k else 0)
            S.append(v.astype(np.float32));H=np.maximum(H,relevo(v))
    Z0=Z['cheio'];np.savez_compressed(D+f'sacos_{nome}.npz',v=np.array(S),f=Z0['f'],uv=Z0['uv'],b=Z0['b']);q=np.concatenate(S);print(nome,len(S),q.min(0).round(2),q.max(0).round(2))
