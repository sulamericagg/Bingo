"""Prepara o corpo do Victor para o motor do jogo: junta as pecas que dividem textura em poucas malhas e separa o que e metal,
e grava os mapas no padrao do jogo (R,G = normal OpenGL; B = rugosidade).
  python tools/junta_corpo.py pasta_origem pasta_destino"""
import sys,json,struct,numpy as np,cv2
O,D=sys.argv[1:3]
def le(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];return json.loads(b[20:20+n]),b[28+n:]
TP={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(j,b,i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];t=TP[a['componentType']];c=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);s=v.get('byteStride',0);z=np.dtype(t).itemsize*c
    if s and s!=z: r=np.stack([np.frombuffer(b,t,c,o+k*s) for k in range(a['count'])])
    else: r=np.frombuffer(b,t,c*a['count'],o).reshape(a['count'],c)
    if a.get('normalized'): r=np.maximum(r.astype(np.float32)/np.iinfo(t).max,-1)
    return r
class Sai:
    def __init__(s): s.b=bytearray();s.a=[];s.v=[]
    def poe(s,x,tipo,alvo=None,mm=False,norm=False):
        while len(s.b)%4: s.b+=b'\0'
        ct={np.dtype(v):k for k,v in TP.items()}[x.dtype];v={'buffer':0,'byteOffset':len(s.b),'byteLength':x.nbytes}
        if alvo: v['target']=alvo
        s.v.append(v);a={'bufferView':len(s.v)-1,'componentType':ct,'count':len(x),'type':tipo}
        if mm: a['min']=x.reshape(len(x),-1).min(0).tolist();a['max']=x.reshape(len(x),-1).max(0).tolist()
        if norm: a['normalized']=True
        s.b+=x.tobytes();s.a.append(a);return len(s.a)-1
def faz(ent,sai):
    j,b=le(f'{O}/{ent}.glb');S=Sai();mm=cv2.imread(f'{O}/victor_corpo_pecas_rugosidade.jpg')[...,0]
    G={'camisa':[],'pecas':[],'metal':[]};SEP={}  # pecas do lado esquerdo ficam separadas: a mutacao rasga cada uma
    for m in j['meshes']:
        p=m['primitives'][0];at=p['attributes'];P,N,U,J,Wt=[acc(j,b,at[k]) for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')];I=acc(j,b,p['indices']).reshape(-1,3)
        if m['name'].endswith('_e'): G[m['name']+('' if p['material'] else '_c')]=[(P,N,U,J,Wt,I)];continue
        if p['material']==0: G['camisa'].append((P,N,U,J,Wt,I));continue
        c=U[I].mean(1);h,w=mm.shape;q=mm[np.clip((c[:,1]%1*h).astype(int),0,h-1),np.clip((c[:,0]%1*w).astype(int),0,w-1)]>127
        for k,f in (('pecas',I[~q]),('metal',I[q])):
            if len(f): u,iv=np.unique(f,return_inverse=True);G[k].append((P[u],N[u],U[u],J[u],Wt[u],iv.reshape(-1,3)))
    ms=[];nos=[n for n in j['nodes'] if 'mesh' not in n];idx={i:k for k,i in enumerate(i for i,n in enumerate(j['nodes']) if 'mesh' not in n)}
    for n in nos:
        if 'children' in n:
            n['children']=[idx[c] for c in n['children'] if c in idx]
            if not n['children']: del n['children']
    for nome,L in G.items():
        o=0;I=[]
        for x in L: I.append(x[5]+o);o+=len(x[0])
        P,N,U,J,Wt=[np.concatenate([x[k] for x in L]) for k in range(5)];I=np.concatenate(I).ravel()
        # pesos em 8 bits, somando 255
        w8=np.floor(Wt/Wt.sum(1,keepdims=True)*255).astype(int);w8[np.arange(len(w8)),Wt.argmax(1)]+=255-w8.sum(1)
        at={'POSITION':S.poe(P.astype(np.float32),'VEC3',34962,True),'NORMAL':S.poe(np.c_[np.round(N*127),np.zeros(len(N))].astype(np.int8),'VEC4',34962,norm=True),'TEXCOORD_0':S.poe(U.astype(np.float32),'VEC2',34962),'JOINTS_0':S.poe(J.astype(np.uint8),'VEC4',34962),'WEIGHTS_0':S.poe(w8.astype(np.uint8),'VEC4',34962,norm=True)}
        # normal em 3 componentes com passo de 4 bytes
        a=S.a[at['NORMAL']];a['type']='VEC3';S.v[a['bufferView']]['byteStride']=4
        ms.append({'name':nome,'primitives':[{'attributes':at,'indices':S.poe(I.astype(np.uint16 if o<65536 else np.uint32),'SCALAR',34963)}]});nos.append({'name':nome,'mesh':len(ms)-1,'skin':0});print(sai,nome,len(I)//3,'tri',o,'vert')
    k=j['skins'][0];sk={'joints':[idx[i] for i in k['joints']],'inverseBindMatrices':S.poe(acc(j,b,k['inverseBindMatrices']).astype(np.float32),'MAT4')}
    an=[]
    for a in j.get('animations',[]):
        ss=[{'input':S.poe(acc(j,b,x['input']),'SCALAR',mm=True),'output':S.poe(acc(j,b,x['output']),j['accessors'][x['output']]['type']),'interpolation':x.get('interpolation','LINEAR')} for x in a['samplers']]
        an.append({'name':a['name'],'samplers':ss,'channels':[{'sampler':c['sampler'],'target':{'node':idx[c['target']['node']],'path':c['target']['path']}} for c in a['channels']]})
    fi={c for n in nos for c in n.get('children',[])};r=[i for i in range(len(nos)) if i not in fi]
    g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':r}],'nodes':nos,'meshes':ms,'skins':[sk],'accessors':S.a,'bufferViews':S.v,'buffers':[{'byteLength':len(S.b)}]}
    if an: g['animations']=an
    t=json.dumps(g,separators=(',',':')).encode();t+=b' '*(-len(t)%4)
    while len(S.b)%4: S.b+=b'\0'
    open(f'{D}/{sai}.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(S.b))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(S.b),0x4E4942)+S.b)
faz('victor_corpo','victor');faz('victor_corpo_lod','victor_lod')
T=2048
def im(n,f=1): return cv2.resize(cv2.imread(f'{O}/victor_corpo_{n}.jpg',f),(T,T),interpolation=cv2.INTER_AREA)
for s,c,n,r in (('camisa','camisa_molhada_cor','camisa_normal','camisa_molhada_rugosidade'),('camisas','camisa_seca_cor','camisa_normal','camisa_seca_rugosidade'),('pecas','pecas_cor','pecas_normal','pecas_rugosidade')):
    cv2.imwrite(f'{D}/victor_{s}_c.jpg',im(c),[1,88]);N=im(n);N[...,0]=im(r)[...,1];cv2.imwrite(f'{D}/victor_{s}_n.jpg',N,[1,90])
