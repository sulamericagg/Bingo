"""Rosto da capa: esculpe a forma 'capa' (sorriso rasgado ate as macas do rosto, orbitas fundas, testa em V) em cima da cabeca do Victor
e grava como mais um alvo de mistura no proprio GLB. Pode rodar de novo: troca a forma antiga.
  python tools/victor/capa.py [previa.jpg]"""
import json,struct,sys,os,numpy as np,cv2
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
M=os.path.join(os.path.dirname(__file__),'../../jogo/assets/modelos/')
TP={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def le(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];return json.loads(b[20:20+n]),bytearray(b[28+n:])
def acc(j,b,i):
    a=j['accessors'][i];t=TP[a['componentType']];c=NC[a['type']];r=np.zeros((a['count'],c),np.float32)
    def rd(bv,off,t,n,c):
        v=j['bufferViews'][bv];o=v.get('byteOffset',0)+off;s=v.get('byteStride',0);z=np.dtype(t).itemsize*c
        if s and s!=z: return np.stack([np.frombuffer(b,t,c,o+k*s) for k in range(n)])
        return np.frombuffer(b,t,c*n,o).reshape(n,c)
    if 'bufferView' in a: r=rd(a['bufferView'],a.get('byteOffset',0),t,a['count'],c).copy()
    if 'sparse' in a:
        s=a['sparse'];ix=rd(s['indices']['bufferView'],s['indices'].get('byteOffset',0),TP[s['indices']['componentType']],s['count'],1)[:,0];r=r.astype(np.float32);r[ix]=rd(s['values']['bufferView'],s['values'].get('byteOffset',0),t,s['count'],c)
    return r
def poe(j,b,x):
    while len(b)%4: b+=b'\0'
    x=x.astype(np.float32);j['bufferViews'].append({'buffer':0,'byteOffset':len(b),'byteLength':x.nbytes});b+=x.tobytes()
    j['accessors'].append({'bufferView':len(j['bufferViews'])-1,'componentType':5126,'count':len(x),'type':'VEC3','min':x.min(0).tolist(),'max':x.max(0).tolist()});return len(j['accessors'])-1
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# frente do rosto como mapa de altura: a pele que sobe pela bochecha acompanha a curva dela
def frente(P,I,n=420,c=.12):
    m=np.full((n,n),-1.,np.float32);q=lambda p:np.c_[(p[:,0]/(2*c)+.5)*n,(.5-(p[:,1]-.12)/(2*c))*n]
    T=P[I];o=np.argsort(T[:,:,2].mean(1))
    for k in o: cv2.fillConvexPoly(m,np.round(q(T[k])).astype(np.int32),float(T[k][:,2].mean()))
    v=m>-1;w=gaussian_filter(v.astype(np.float32),5);g=gaussian_filter(np.where(v,m,0),5)/np.maximum(w,1e-4)
    return lambda p:cv2.remap(g.astype(np.float32),q(p)[:,0].astype(np.float32).reshape(-1,1),q(p)[:,1].astype(np.float32).reshape(-1,1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[:,0]
CX,CY=.0285,.1005            # canto da boca parado
DX,DY=float(os.environ.get('DX',.030)),float(os.environ.get('DY',.040))   # quanto o canto anda
def forma(P,G,Z):
    x,y=np.abs(P[:,0]),P[:,1];sg=np.sign(P[:,0])
    # o canto puxa a bochecha; para baixo o alcance e maior, e o nariz fica onde esta
    d=np.hypot(x-CX,np.where(y<CY,(y-CY)*.8,y-CY));kj=np.clip(-G['grito'][:,1]/.045,0,1);w=(1-S(-.03,.100,d))/(1-S(-.03,.100,0));w*=S(0,CX,x)**(.8+1.9*kj)
    nariz=np.exp(-((x/.021)**2+((y-.137)/.027)**2)**2);w*=1-nariz
    frt=S(.0,.05,P[:,2]);w*=frt
    D=np.zeros_like(P);L=.078-.10*np.clip(.10-y,0,.03);D[:,0]=sg*DX*1.45*w*np.clip(1-x/L,0,1);D[:,1]=DY*w*(1-S(.045,.082,x))
    Q=P+D;D[:,2]=np.tanh((Z(Q)-Z(P))/.020)*.020*frt+.004*w
    gr=G['grito'].copy();gr*=(S(-.15,.72,kj)-S(-.15,.72,0))[:,None]/np.maximum(kj,.02)[:,None]*.95*(kj>.005)[:,None]+(kj<=.005)[:,None];gr*=S(.150,.128,y)[:,None];gr[:,2]+=.030*kj*S(.150,.128,y);R=D+gr+.9*(G['browDownLeft']+G['browDownRight'])+.7*(G['noseSneerLeft']+G['noseSneerRight'])*(1-w[:,None])
    R-=.45*(G['eyeBlinkLeft']+G['eyeBlinkRight'])
    # labio de cima desce um pouco no meio, queixo mais comprido
    q=kj*S(.02,.07,P[:,2]);R[:,1]-=.010*q;R[:,2]+=.004*q
    # orbita funda
    e=np.exp(-(((x-.032)/.019)**2+((y-.172)/.013)**2)**1.5)*S(.05,.075,P[:,2]);R[:,2]-=.011*e
    return R.astype(np.float32)
def normal(P,I,g):
    f=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]);n=np.zeros((g.max()+1,3))
    for k in range(3): np.add.at(n,g[I[:,k]],f)
    n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12);return n[g]
def ve(L,ang):
    n=520;im=np.zeros((n,n,3),np.uint8);a=np.radians(ang);R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]);F=[]
    for P,I,U,tx in L:
        q=P@R.T;T=q[I];nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-12);h=np.clip(nn@np.array([-.4,.45,.8]),0,1)*.85+.15
        uv=U[I].mean(1);c=tx[np.clip((uv[:,1]*len(tx)).astype(int),0,len(tx)-1),np.clip((uv[:,0]*len(tx)).astype(int),0,len(tx)-1)]*h[:,None]
        s=np.stack([(T[:,:,0]/.27+.5)*n,(.5-(T[:,:,1]-.13)/.27)*n],2)
        F+=[(z,t,k) for z,t,k,v in zip(T[:,:,2].mean(1),s,c,nn[:,2]) if v>0]
    for z,t,k in sorted(F,key=lambda f:f[0]): cv2.fillConvexPoly(im,np.round(t*8).astype(np.int32),k.tolist(),cv2.LINE_AA,3)
    return im
def faz(f,previa=None):
    j,b=le(M+f);z=None;V=[]
    for m in j['meshes']:
        nt=m.get('extras',{}).get('targetNames') or [];
        if m['name'] in('rosto','gel'):
            if 'capa' in nt:
                k=nt.index('capa');nt.pop(k)
                for p in m['primitives']: p['targets'].pop(k)
            if m['name']=='rosto':
                pr=[];
                for p in m['primitives']:
                    P=acc(j,b,p['attributes']['POSITION']);I=acc(j,b,p['indices']).astype(int).reshape(-1,3);G={k:acc(j,b,t['POSITION']) for k,t in zip(nt,p['targets'])};z=z or frente(P,I);D=forma(P,G,z);pr.append((p,P,I,D))
                arv=(np.concatenate([x[1] for x in pr]),np.concatenate([x[3] for x in pr]))
            else:
                T=cKDTree(arv[0]);pr=[]
                for p in m['primitives']:
                    P=acc(j,b,p['attributes']['POSITION']);I=acc(j,b,p['indices']).astype(int).reshape(-1,3);d,i=T.query(P,4);w=1/(d+1e-5);D=(arv[1][i]*w[...,None]).sum(1)/w.sum(1)[:,None];pr.append((p,P,I,D.astype(np.float32)))
            for p,P,I,D in pr:
                g=np.unique(np.round(P*1e5).astype(int),axis=0,return_inverse=True)[1].reshape(-1);dn=(normal(P+D,I,g)-normal(P,I,g)).astype(np.float32);p.setdefault('targets',[]).append({'POSITION':poe(j,b,D),'NORMAL':poe(j,b,dn)})
                if m['name']=='rosto': V.append((P,D,I,acc(j,b,p['attributes']['TEXCOORD_0'])))
            m.setdefault('extras',{})['targetNames']=nt+['capa']
            if 'weights' in m: m['weights']=[0]*len(m['extras']['targetNames'])
    j['buffers'][0]['byteLength']=len(b)
    if previa:
        tx=cv2.imread(M+'victor_rosto_cor_molhado.jpg');cv2.imwrite(previa,np.hstack([ve([(P+D*k,I,U,tx) for P,D,I,U in V],a) for k,a in ((0,0),(1,0),(1,-35),(1,-80))]))
    else:
        while len(b)%4: b+=b'\0'
        t=json.dumps(j,separators=(',',':')).encode();t+=b' '*(-len(t)%4);open(M+f,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(b))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(b),0x4E4942)+bytes(b));print(f,len(b)//1024,'KB')
if len(sys.argv)>1: faz('victor_cabeca.glb',sys.argv[1])
else: faz('victor_cabeca.glb');faz('victor_cabeca_lod.glb')
