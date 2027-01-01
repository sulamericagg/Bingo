# Arredonda a ponta dos dedos da mao (a malha escaneada terminava reta), alisa a unha do polegar e da mais malha ao polegar
# para a carne poder achatar. Roda uma vez sobre mao.bin:  python tools/polegar.py
import struct,json,os,numpy as np
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../jogo/assets/modelos/mao.bin')
b=open(F,'rb').read();n=struct.unpack('<I',b[:4])[0];h=json.loads(b[4:4+n]);o=4+n;nv,ni=h['nv'],h['ni']
if h.get('ponta'): raise SystemExit('ja feito')
def le(k,t,c):
    global o; a=np.frombuffer(b,t,k*c,o).reshape(-1,c).copy(); o+=a.nbytes; return a
P,N,U=le(nv,np.float32,3).astype(float),le(nv,np.float32,3).astype(float),le(nv,np.float32,2).astype(float)
WT,IX,I=le(nv,np.float32,4).astype(float),le(nv,np.uint8,4),le(ni//3,np.uint32,3).astype(int); resto=b[o:]
nm=[x['n'] for x in h['ossos']]
def solda(): return np.unique(np.round(P*1e6).astype(int),axis=0,return_inverse=True)[1].ravel()
def normais(S):
    f=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); A=np.zeros((S.max()+1,3))
    for k in range(3): np.add.at(A,S[I[:,k]],f)
    return (A/(np.linalg.norm(A,axis=1)[:,None]+1e-15))[S]
def peso(i): return (WT*(IX==i)).sum(1)
def local(i): m=np.array(h['ossos'][i]['m']).reshape(4,4).T; return m,(np.linalg.inv(m)@np.c_[P,np.ones(len(P))].T).T[:,:3]
# ---- unha do polegar: sobras do escaneamento viram superficie lisa
S=solda(); t=nm.index('thumb-phalanx-distal'); m,L=local(t); reg=(peso(t)>.6)&(L[:,2]<-.010)&(L[:,1]>-.002); q=S.max()+1; R=np.zeros(q,bool); R[S[reg]]=1
E=np.unique(np.sort(np.vstack([S[I[:,[0,1]]],S[I[:,[1,2]]],S[I[:,[2,0]]]]),axis=1),axis=0); E=E[E[:,0]!=E[:,1]]; X=np.zeros((q,3)); X[S]=P; G=np.bincount(E.ravel(),minlength=q)[:,None]
for it in range(8):
    for l in (.55,-.56):
        A=np.zeros((q,3)); np.add.at(A,E[:,0],X[E[:,1]]); np.add.at(A,E[:,1],X[E[:,0]]); X[R]+=l*(A/np.maximum(G,1)-X)[R]
P=X[S]
# ---- divide os triangulos do polegar, seguindo a curva
for volta in range(2):
    S=solda(); N=normais(S); w=peso(t); _,L=local(t); alvo=(w[I]>.5).all(1)&(L[I][:,:,2].min(1)<-.006); marca=set()
    for a in S[I[alvo]]:
        for k in range(3): marca.add(tuple(sorted((a[k],a[(k+1)%3]))))
    novo={};nP,nU,nW,nX=[],[],[],[]
    def meio(a,c):
        k=(min(a,c),max(a,c))
        if k not in novo:
            a,c=k; d=P[c]-P[a]; nP.append((P[a]+P[c])/2-(d@N[a]*N[a]-d@N[c]*N[c])/8); nU.append((U[a]+U[c])/2); z={}
            for v in (a,c):
                for j in range(4): z[IX[v,j]]=z.get(IX[v,j],0)+WT[v,j]/2
            z=sorted(z.items(),key=lambda e:-e[1])[:4]; z+= [(0,0.)]*(4-len(z)); s=sum(e[1] for e in z); nX.append([e[0] for e in z]); nW.append([e[1]/s for e in z]); novo[k]=len(P)+len(nP)-1
        return novo[k]
    T=[]
    for a in I:
        M=[tuple(sorted((S[a[k]],S[a[(k+1)%3]]))) in marca for k in range(3)]; c=sum(M)
        if c==0: T.append(a); continue
        e=[meio(a[k],a[(k+1)%3]) if M[k] else None for k in range(3)]
        if c==3: T+=[[a[0],e[0],e[2]],[e[0],a[1],e[1]],[e[2],e[1],a[2]],[e[0],e[1],e[2]]]
        else:
            k=M.index(True) if c==1 else (M.index(False)+1)%3; x,y,z=a[k],a[(k+1)%3],a[(k+2)%3]; p=e[k]
            if c==1: T+=[[x,p,z],[p,y,z]]
            else: r=e[(k+1)%3]; T+=[[p,y,r],[x,p,r],[x,r,z]]
    P=np.vstack([P,nP]);U=np.vstack([U,nU]);WT=np.vstack([WT,nW]);IX=np.vstack([IX,np.array(nX,np.uint8)]);I=np.array(T,int)
# ---- ponta redonda: a carne passa da parede reta e faz uma cupula
for f in ['thumb','index-finger','middle-finger','ring-finger','pinky-finger']:
    i=nm.index(f+'-phalanx-distal'); m,L=local(i); w=peso(i); k=w>.5; z0=L[k][:,2].min(); fr=k&(L[:,2]<z0+.003); lo,hi=L[fr][:,1].min(),L[fr][:,1].max(); xl,xh=L[fr][:,0].min(),L[fr][:,0].max(); yc,xc=(lo+hi)/2-.0012,(xl+xh)/2; sy=max((hi-lo)*.55,.0035); sx=max((xh-xl)*.62,.004); e=min((hi-lo)*.48,.0042)
    u=np.clip((z0+.012-L[:,2])/.012,0,1); u=u*u*(3-2*u); d=e*u*w*np.exp(-((L[:,1]-yc)/sy)**2-((L[:,0]-xc)/sx)**2); L[:,2]-=d; P=(m@np.c_[L,np.ones(len(L))].T).T[:,:3]; print(f,'parede mm',round((hi-lo)*1e3,1),'cupula mm',round(d.max()*1e3,1))
S=solda(); N=normais(S); h.update(nv=len(P),ni=I.size,ponta=1); j=json.dumps(h).encode(); j+=b' '*(-len(j)%4)
open(F,'wb').write(struct.pack('<I',len(j))+j+P.astype('<f4').tobytes()+N.astype('<f4').tobytes()+U.astype('<f4').tobytes()+WT.astype('<f4').tobytes()+IX.astype(np.uint8).tobytes()+I.astype('<u4').tobytes()+resto); print('vertices',nv,'->',len(P),'triangulos',ni//3,'->',len(I))
