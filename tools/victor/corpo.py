"""Corpo nu por baixo da roupa: so serve de apoio para o pano e de fonte dos pesos. Nao vai no jogo."""
from comum import *
import gzip,json
def le_obj(p):
    v=[];g='';F=[]
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='g': g=s[1] if len(s)>1 else ''
        elif s[0]=='f': F.append((g,[int(c.split('/')[0])-1 for c in s[1:]]))
    return np.array(v),F
def alvo(V,n,w):
    for l in gzip.open(MH+'targets/'+n+'.target.gz','rt'):
        s=l.split()
        if len(s)==4 and s[0][0]!='#': V[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
MAPA={'pelvis':'quadril','spine_01':'coluna1','spine_02':'coluna2','spine_03':'peito','neck_01':'pescoco','head':'cabeca'}
for a,b in (('l','e'),('r','d')): MAPA|={f'clavicle_{a}':f'clavicula_{b}',f'upperarm_{a}':f'braco_{b}',f'lowerarm_{a}':f'antebraco_{b}',f'hand_{a}':f'mao_{b}',f'thigh_{a}':f'coxa_{b}',f'calf_{a}':f'canela_{b}',f'foot_{a}':f'pe_{b}',f'ball_{a}':f'dedos_{b}'}
def faz():
    V,F=le_obj(MH+'3dobjs/base.obj')
    alvo(V,'caucasian-male-young',.7);alvo(V,'caucasian-male-old',.3)
    alvo(V,'universal-male-young-minmuscle-minweight',.35);alvo(V,'universal-male-old-minmuscle-minweight',.3);alvo(V,'universal-male-young-averagemuscle-minweight',.35)
    c=V[:13380];e=1.9/(c[:,1].max()-c[:,1].min());V*=e;V[:,1]-=V[:13380][:,1].min()
    R=json.load(open(MH+'rigs/standard/rig.game_engine.json'));C={}
    for g,f in F:
        if g.startswith('joint'): C.setdefault(g,set()).update(f)
    C={g:V[sorted(s)].mean(0) for g,s in C.items()}
    f=lambda q:C[q['cube_name']] if q['strategy']=='CUBE' and q['cube_name'] in C else V[q['vertex_indices']].mean(0) if q['strategy']=='MEAN' else V[q['vertex_index']]
    O={n:(b['parent'],f(b['head']),f(b['tail'])) for n,b in R.items()}
    d=json.load(open(MH+'rigs/standard/weights.game_engine.json'))['weights']
    def meu(n):
        while n not in MAPA:
            n=O[n][0]
            if not n or n not in O: return 'quadril'
        return MAPA[n]
    M=np.zeros((len(V),len(NO)))
    for b in d:
        if b in O:
            k=NO.index(meu(b))
            for i,w in d[b]: M[i,k]+=w
    s=M.sum(1);M[s<1e-6,0]=1;M/=M.sum(1,keepdims=True)
    inv={v:k for k,v in MAPA.items()}
    fim={'quadril':'coluna1','coluna1':'coluna2','coluna2':'peito','peito':'pescoco','pescoco':'cabeca','clavicula':'braco','braco':'antebraco','antebraco':'mao','mao':'mao_fim','coxa':'canela','canela':'pe','pe':'dedos','dedos':'dedos_fim'}
    raio={'quadril':(1.06,.9),'coluna1':(1.0,.80),'coluna2':(1.02,.92),'peito':(1.0,1.02),'clavicula':(.9,.9),'braco':(.90,.90),'antebraco':(.92,.92),'coxa':(.86,.86),'canela':(.86,.86)}
    T=np.zeros((len(NO),4,4));
    for k,n in enumerate(NO):
        T[k]=np.eye(4);b=n.split('_')[0]
        if n not in inv: continue
        h=O[inv[n]][1];nh=junta(n);S=np.eye(3)
        if b in fim:
            fn=fim[b]+(n[-2:] if n[-2:] in('_e','_d') and fim[b] not in NO else '');nt=junta(fn)
            ta=O[inv[fn]][1] if fn in inv else O[inv[n]][2]
            a=ta-h;q=nt-nh;rx,rz=raio.get(b,(1,1));u=un(a);P=np.outer(u,u);S=mira(a,q)@(P*np.linalg.norm(q)/np.linalg.norm(a)+(np.eye(3)-P)@np.diag([rx,1,rz]))
        T[k,:3,:3]=S;T[k,:3,3]=nh-S@h
    H=np.einsum('vb,bij->vij',M,T);V2=np.einsum('vij,vj->vi',H,np.hstack([V,np.ones((len(V),1))]))[:,:3]
    B=[f for g,f in F if g=='body'];us=sorted({i for f in B for i in f});ix={a:b for b,a in enumerate(us)}
    Vb=V2[us];Mb=M[us];Fb=np.array([[ix[i] for i in f] for f in B]);np.savez(SAI+'corpo.npz',V=Vb,F=Fb,M=Mb);return Vb,Fb,Mb
if __name__=='__main__':
    V,F,M=faz();print(V.min(0),V.max(0),len(V))
    from PIL import Image,ImageDraw
    im=Image.open(REF+'03-corpo-tres-vistas.jpg').convert('RGB');d=ImageDraw.Draw(im)
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]]])
    for cx,e,s in ((CX[0],0,1),(CX[1],2,1),(CX[2],0,-1)):
        X=cx+s*V[:,e]*ESC;Y=CHAO-V[:,1]*ESC
        for a,b in E: d.line([X[a],Y[a],X[b],Y[b]],fill=(0,200,255))
        for n in NO: p=junta(n);x=cx+s*p[e]*ESC;y=CHAO-p[1]*ESC;d.ellipse([x-4,y-4,x+4,y+4],fill=(255,0,0))
    im.crop((410,0,2210,1206)).save(SAI+'corpo.png')
