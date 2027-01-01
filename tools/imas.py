"""Ima: ponto de pegada gravado DENTRO do modelo (no vazio 'ima_*', filho da peca que se mexe).
Origem = centro de onde a mao fecha. Eixo Y local = direcao da barra/aro; eixo Z local = para onde a superficie olha.
Uso: python tools/imas.py   (regrava A.glb, B.glb e C.glb; rodar sempre depois de exportar o cenario)"""
import json,struct,math,sys,os
D=os.path.join(os.path.dirname(__file__),'..','jogo','assets','modelos')
def quat(y,z):
    n=lambda v:[a/math.sqrt(sum(b*b for b in v)) for a in v];cr=lambda a,b:[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
    y=n(y);k=sum(a*b for a,b in zip(y,z));z=n([b-k*a for a,b in zip(y,z)]);x=cr(y,z);m=[[x[i],y[i],z[i]] for i in range(3)];t=m[0][0]+m[1][1]+m[2][2]
    if t>0: s=math.sqrt(t+1)*2;q=[(m[2][1]-m[1][2])/s,(m[0][2]-m[2][0])/s,(m[1][0]-m[0][1])/s,s/4]
    else:
        i=max(range(3),key=lambda i:m[i][i]);j=(i+1)%3;k=(i+2)%3;s=math.sqrt(1+m[i][i]-m[j][j]-m[k][k])*2;q=[0]*4;q[i]=s/4;q[j]=(m[j][i]+m[i][j])/s;q[k]=(m[k][i]+m[i][k])/s;q[3]=(m[k][j]-m[j][k])/s
    return q
def aro(R,n,plano):   # imas em volta do volante, entre e sobre os raios. plano: 'xy' (eixo z) ou 'xz' (eixo y)
    L=[]
    for i in range(n):
        a=2*math.pi*i/n;c,s=math.cos(a),math.sin(a)
        if plano=='xy': L.append((f'ima_aro{i}',(R*c,R*s,0),(-s,c,0),(0,0,1)))
        else: L.append((f'ima_aro{i}',(R*c,0,-R*s),(-s,0,-c),(0,1,0)))
    return L
# medidas no espaco da propria peca (three: y para cima)
IMAS={'A':{'alavanca':[('ima_punho',(.075,-.32,0),(0,0,1),(1,0,0))],'pino':[('ima_pino',(0,.016,0),(1,0,0),(0,1,0))]},
 'B':{'volante1':aro(.30,15,'xy'),'volante2':aro(.27,15,'xz'),'botao':[('ima_botao',(0,0,.045),(0,1,0),(0,0,1))]},
 'D':{f'valv{i}':aro(.24,15,'xy') for i in (1,2,3)},
 'E':{'rodat':aro(.27,15,'xy'),**{f'chav{i}':[('ima_punho',(.065,.30,0),(0,0,1),(1,0,0))] for i in (1,2,3,4)},'cabo':[('ima_punho',(0,0,0),(1,0,0),(0,1,0))],'botaop':[('ima_botao',(0,0,-.06),(0,1,0),(0,0,-1))]},
 'C':{'manivela':[('ima_punho',(0,.36,-.18),(0,0,1),(0,1,0)),('ima_haste',(0,.10,-.08),(0,1,0),(0,0,1))],'alav2':[('ima_punho',(.075,.34,0),(0,0,1),(1,0,0))]}}
def grava(nome,pecas):
    f=os.path.join(D,nome+'.glb');b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);resto=b[20+n:];N=g['nodes']
    velhos={i for i,o in enumerate(N) if o.get('name','').startswith('ima_')}
    if velhos:
        assert min(velhos)==len(N)-len(velhos),'imas fora do fim';g['nodes']=N=N[:min(velhos)]
        for o in N:
            if 'children' in o:
                o['children']=[c for c in o['children'] if c not in velhos]
                if not o['children']: del o['children']
    for p,l in pecas.items():
        o=next(o for o in N if o.get('name')==p)
        for (m,t,y,z) in l: N.append({'name':m,'translation':list(t),'rotation':quat(y,z)});o.setdefault('children',[]).append(len(N)-1)
    j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(f,'wb').write(struct.pack('<4sII',b'glTF',2,20+len(j)+len(resto))+struct.pack('<II',len(j),0x4E4F534A)+j+resto)
    print(nome,{p:len(l) for p,l in pecas.items()})
for n,p in IMAS.items():
    if len(sys.argv)<2 or n in sys.argv[1:]: grava(n,p)
