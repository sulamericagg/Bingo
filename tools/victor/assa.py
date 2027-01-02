"""Assa as texturas: cor (molhada e seca), normal e oclusao/rugosidade/metal. Cada remendo ocupa um retangulo do atlas; o ponto da textura vira ponto do tecido por conta direta."""
from comum import *
import pickle,bpy,moldes
from scipy import ndimage as nd
from PIL import Image
from mathutils.bvhtree import BVHTree
from mathutils import Vector
TAM=int(os.environ.get('TAM','2048'));MARG=4
ATLAS=lambda p:0 if p['no']=='camisa' else 1
chave=lambda p:p['uv'] or p['nome']
def solda(Ps,q='alta'):
    """normais suaves juntando pontos iguais de todos os remendos da mesma peca"""
    V=[];F=[];n=0;L_=[]
    for p in Ps:
        k={'alta':(1,1),'leve':p['k'],'longe':p['k2']}[q];G=p['G'][::k[0],::k[1]];R,C=G.shape[:2];I=np.arange(R*C).reshape(R,C)+n;V.append(G.reshape(-1,3));F.append(np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1).reshape(-1,4));L_.append((n,R,C));n+=R*C
    V=np.concatenate(V);F=np.concatenate(F);_,ix,inv=np.unique(np.round(V/2e-5).astype(np.int64),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();N=normais(V[ix],inv[F])[inv];return V,F,inv,[N[a:a+R*C].reshape(R,C,3) for a,R,C in L_]
def reparte(PC):
    """retangulos no atlas"""
    B={}
    for p in PC:
        c=chave(p)
        if c in B: continue
        G=p['G'];a=np.linalg.norm(np.diff(G,axis=1),axis=2);b=np.linalg.norm(np.diff(G,axis=0),axis=2);a=.5*a.mean(0)+.5*a.max(0);b=.5*b.mean(1)+.5*b.max(1)
        a=np.maximum(a,a.sum()*.004);b=np.maximum(b,b.sum()*.004);B[c]=dict(p=p,cu=np.r_[0,np.cumsum(a)]/a.sum(),rv=np.r_[0,np.cumsum(b)]/b.sum(),w=a.sum()*p['dens'],h=b.sum()*p['dens'],at=ATLAS(p))
    for at in (0,1):
        L_=[b for b in B.values() if b['at']==at]
        for b in L_: b['gira']=b['w']>b['h']
        def tenta(e):
            it=sorted(L_,key=lambda b:-max(b['w'],b['h']));sky=[(0,0,TAM)];pos=[]
            for b in it:
                w,h=(b['h'],b['w']) if b['gira'] else (b['w'],b['h']);w=max(8,int(w*e))+2*MARG;h=max(8,int(h*e))+2*MARG;best=None
                for i in range(len(sky)):
                    x=sky[i][0]
                    if x+w>TAM: break
                    y=max(s[1] for s in sky if s[0]<x+w and s[0]+s[2]>x)
                    if y+h<=TAM and (best is None or y<best[1]): best=(x,y)
                if best is None: return None
                x,y=best;novo=[]
                for a,c,l in sky:
                    if a+l<=x or a>=x+w: novo.append((a,c,l))
                    else:
                        if a<x: novo.append((a,c,x-a))
                        if a+l>x+w: novo.append((x+w,c,a+l-x-w))
                novo.append((x,y+h,w));sky=sorted(novo);pos.append((b,x+MARG,y+MARG,w-2*MARG,h-2*MARG))
            return pos
        lo,hi=200,6000
        for _ in range(18):
            m=(lo+hi)/2
            if tenta(m): lo=m
            else: hi=m
        for b,x,y,w,h in tenta(lo): b.update(x=x,y=y,wp=w,hp=h)
        print('atlas',at,'pixels por metro',round(lo))
    return B
def uv_de(p,b,ri,ci,vira=False):
    """coordenada de textura (glTF) dos pontos da grade"""
    u=b['cu'][ci];v=b['rv'][ri];u=1-u if vira else u
    if b['gira']: x=b['x']+.5+v*(b['wp']-1);y=b['y']+.5+u*(b['hp']-1)
    else: x=b['x']+.5+u*(b['wp']-1);y=b['y']+.5+v*(b['hp']-1)
    return np.stack([x/TAM,y/TAM],-1)
# ------------------------------------------------------------ ruidos no tecido (coordenadas em metros)
_RN={}
def rn(u,v,eu,ev,sem=0,oit=3):
    """ruido suave com tamanho de mancha eu x ev metros"""
    o=0;amp=1;tot=0
    for k in range(oit):
        s=(sem*7+k);
        if s not in _RN: _RN[s]=np.random.default_rng(s).random((256,256)).astype('f')
        o=o+amp*nd.map_coordinates(_RN[s],[np.mod(v/ev*2**k+31.7*k,256),np.mod(u/eu*2**k+17.3*k,256)],order=1,mode='grid-wrap');tot+=amp;amp*=.5
    return o/tot
faixa=lambda d,w:np.exp(-(d/w)**2)
def costura(d,ao,passo=.0026,w=.0006,l=.72):
    """linha de pespontos: d distancia da linha, ao coordenada ao longo"""
    f=np.mod(ao/passo,1);pt=suave(0,.18,f)*(1-suave(l-.1,l+.08,f));return pt*np.exp(-(d/w)**4)
# ------------------------------------------------------------ manchas da prancha
def manchas():
    im=np.asarray(Image.open(REF+'03-corpo-tres-vistas.jpg').convert('RGB')).astype(float);o=[]
    from colorsys import rgb_to_hsv
    for v,(x0,x1) in enumerate(((560,950),(1190,1400),(1660,2060))):
        a=im[100:600,x0:x1];mx,mn=a.max(2),a.min(2);r,g,b=a[...,0],a[...,1],a[...,2];sat=(mx-mn)/np.maximum(mx,1)
        fundo=np.abs(a-np.array([196,190,186])).sum(2)<16;m=(mx>95)&(r-g<48)&(r>=b+5)&~fundo&(sat<.5)&(sat>.07)&(mx<238);m=nd.binary_erosion(nd.binary_opening(m,iterations=1),iterations=2)
        br=(mx>nd.gaussian_filter(np.where(m,mx,0),6)/np.maximum(nd.gaussian_filter(m*1.,6),1e-3)*1.07);m&=~br      # brilho fica fora
        w=nd.gaussian_filter(m*1.,1.3)[...,None]+1e-4;c=np.stack([nd.gaussian_filter(np.where(m,a[...,k],0),1.3) for k in range(3)],2)/w
        md=np.array([np.median(a[...,k][m]) for k in range(3)]);ww=nd.gaussian_filter(m*1.,9)[...,None]+1e-4;lg=np.stack([nd.gaussian_filter(np.where(m,a[...,k],0),9) for k in range(3)],2)/ww
        q=np.clip(w*2.5,0,1);c=c*q+lg*(1-q);q=np.clip(ww*2.5,0,1);c=c*q+md*(1-q)
        lum=c.mean(2,keepdims=True);gl=np.stack([nd.gaussian_filter(lum[...,0],34)],2);rz=c/md;l_=rz.mean(2,keepdims=True);q_=rz/l_;mq=nd.gaussian_filter(np.clip(q_[...,0]-q_[...,2],0,.35),.8);l2=np.clip(l_/(gl/lum.mean()),.7,1.05)**.18;rz=(1-mq[...,None]*np.array([.45,.80,1.20]))*l2     # a sombra das dobras da foto fica fora; sobra a mancha
        o.append((np.clip(rz,.55,1.10),100,x0,md));
    return o
def mancha_em(M,P,N):
    """razao de cor da prancha no ponto P, misturando as vistas pela normal"""
    S=0;W=0
    for v,(cx,e,s,nx,sg) in enumerate(((CX[0],0,1,2,1),(CX[1],2,1,0,-1),(CX[2],0,-1,2,-1))):
        R,y0,x0,md=M[v];x=cx+s*P[...,e]*ESC-x0;y=CHAO-P[...,1]*ESC-y0;n=N[...,nx]*sg
        if v==1: n=np.abs(N[...,0])        # so ha um perfil: serve aos dois lados
        w=np.clip(n,0,1)**2+1e-4;c=np.stack([nd.map_coordinates(R[...,k],[y,x],order=1,mode='nearest') for k in range(3)],-1);S=S+c*w[...,None];W=W+w
    return S/W[...,None]
# ------------------------------------------------------------ materiais
H_=lambda *c:np.array(c,float)/255
def tinge(c,x,a): return c*(1-a[...,None])+x*a[...,None]
def tecido_camisa(p,P,N,u,v,s,t,M):
    nm=p['nome'];cc=0*u
    trama=(rn(u,v,.0045,.0008,1,2)-.5)+(rn(u,v,.0008,.0045,2,2)-.5);h=trama*.00005
    # rugas finas do pano molhado
    a=rn(u,v,.030,.011,5,3)+.0;b=rn(u,v,.012,.030,9,3);rg=(1-np.abs(2*a-1)*2.6).clip(0)**2*.6+(1-np.abs(2*b-1)*2.6).clip(0)**2*.5;onde=suave(.42,.68,rn(u,v,.09,.07,12,2));h=h+rg*onde*.00042
    y=P[...,1];x=P[...,0];lin=0*u;pes=0*u
    L_u=u.max();L_v=v.max()
    def pesp(d,ao,w=.00055): nonlocal_[0]=np.maximum(nonlocal_[0],costura(d,ao,w=w))
    nonlocal_=[0*u];sulco=0*u
    bord=lambda d:d
    wu=p['_wu'];      # largura local da linha
    dd=s*wu;de=(1-s)*wu     # distancia das bordas laterais
    if nm[:3] in('fre','cos'):
        k=p['G'].shape[0]-1;ri=t*1.;cen=dd if not p['vcol'] else de;lad=de if not p['vcol'] else dd
        sulco=np.maximum(sulco,faixa(lad,.0011));pesp(np.abs(lad-.0055),v);h=h+.00035*(1-suave(.004,.0062,lad))
        if nm[:3]=='cos':   # pala das costas
            d=y-(1.508+.012*np.abs(x)/.15);sulco=np.maximum(sulco,faixa(d,.0011));pesp(np.abs(d-.0025),u);h=h+.0005*suave(-.0006,.0006,d)
            d=np.abs(np.abs(x)-.010);h=h-.0009*faixa(d,.0022)*(1-suave(1.32,1.50,y)*0)*suave(1.25,1.42,y)*(y<1.508)
        else:
            if nm=='frente_e':   # bolso
                X,Y=(x-.073)/.046,(y-1.372)/.062;yy=np.where(Y<0,Y*(1-.16*(1-np.abs(X)).clip(0)),Y);d=np.maximum(np.abs(X)*.046-.046,np.abs(yy)*.062-.062);den=1-suave(-.0006,.0006,d);h=h+.00055*den+.0003*den*(Y>.68);pesp(np.abs(d+.0022),x+y);pesp(np.abs(Y*.062-.040),x);sulco=np.maximum(sulco,.8*faixa(d,.0009))
    elif nm.startswith('manga'):
        d=v;sulco=np.maximum(sulco,faixa(d,.0016));pesp(np.abs(d-.006),u);h=h+.0004*(1-suave(.0045,.0068,d))
        dl=np.minimum(dd,de);sulco=np.maximum(sulco,faixa(dl,.0010));
        # carcela do punho, atras e por fora
        ang=s*2*np.pi;a0=p['_carc'];d=(ang-a0)*wu/(2*np.pi);f=suave(.72,.725,t)*(t<.93);hh=(np.abs(d)<.011)*f;h=h+.0006*hh;pesp(np.abs(np.abs(d)-.0095),v*1.);nonlocal_[0]=nonlocal_[0]*1.;sulco=np.maximum(sulco,f*faixa(d-.011,.0011))
    elif nm=='gola':
        # pesponto a 5 mm da borda da aba
        rr=t*(p['G'].shape[0]-1)/4;d=np.abs(v-p['_aba']);m_=(rr<6.05)&(rr>3.4);pesp(np.where(m_,np.abs(d-.0055),1),u);pesp(np.where(m_,np.abs(np.minimum(dd,de)-.0055),1),v);sulco=np.maximum(sulco,faixa(np.abs(v-p['_pe']),.0010))
    elif nm.startswith('punho'):
        d=np.abs(v-p['_bar']);e=np.abs(v-p['_top']);f=(t>.24)&(t<.80);pesp(np.where(f,np.abs(d-.0055),1),u);pesp(np.where(f,np.abs(e-.0045),1),u);pesp(np.where(f,np.abs(de-.0055),1),v)
    elif nm=='vista': pesp(np.abs(np.minimum(dd,de)-.0085),v)
    linha=nonlocal_[0];h=h+linha*.00022-sulco*.00032-.00012*nd.gaussian_filter(linha,3)
    R=mancha_em(M,P,N);suj=np.clip(rn(u,v,.05,.09,20,4)*1.7-.45,0,1);esc=rn(u+sum(map(ord,nm))*.53,v,.014,.18,23,3);esc=suave(.50,.72,esc)
    seca=H_(213,203,182)*np.ones_like(P);seca=seca*(1+.055*trama+.05*(rn(u,v,.06,.06,30,3)-.5))[...,None]
    seca=seca*(R**.55);seca=tinge(seca,H_(150,124,86),.22*suj*suave(.45,.75,rn(u,v,.02,.03,33,3)));seca=seca*(1-.25*sulco)[...,None];seca=tinge(seca,H_(196,183,158),linha*.6)
    # molhada: o pano escurece, puxa para o verde amarelado do gel e cola
    molh=np.clip(.62+.55*(rn(u,v,.10,.16,40,3)-.5)+.45*esc,0,1);cor=H_(186,169,145)*np.ones_like(P)*(1+.05*trama)[...,None];cor=cor*(R**1.05);cor=cor*(1-.16*molh)[...,None];cor=tinge(cor,H_(156,146,106),.20*esc);cor=tinge(cor,H_(128,98,60),.34*suj*suave(.45,.72,rn(u,v,.02,.035,33,3)));cor=cor*(1-.3*sulco)[...,None];cor=tinge(cor,H_(176,164,134),linha*.6)
    lu=u+sum(map(ord,nm))*.37+.005*rn(u,v,.05,.08,24,2);gel=suave(.66,.72,rn(lu,v,.0060,.13,25,2));gel=np.maximum(gel,suave(.70,.75,rn(lu,v,.0036,.22,26,2)));hg=nd.gaussian_filter(gel,2.0);hm=hg*.00060;cor=tinge(cor,H_(182,160,104),.32*gel)
    rug=.50-.22*molh-.10*esc-.34*gel+.10*(rn(u,v,.003,.02,45,2)-.5)+.10*(rn(u,v,.006,.006,44,2)-.5);rs=.86+.06*trama
    h=h+hm
    return h,cor,np.clip(rug,.07,1),0*u,seca,rs
def pano_la(p,P,N,u,v,s,t,M):
    nm=p['nome'];x,y,z=P[...,0],P[...,1],P[...,2];wu=p['_wu'];dd=s*wu;de=(1-s)*wu
    esp_=np.mod((u+np.abs(np.mod(v/.0032,2)-1)*.0016)/.0021,1);tr=(np.abs(esp_-.5)*2-.5)*.6+(rn(u,v,.0008,.0012,3,2)-.5);h=tr*.00007+.00016*(rn(u,v,.018,.03,61,3)-.5);lin=0*u;sul=0*u
    if nm.startswith('c_'):
        lad=dd if p['vcol'] else de;cen=de if p['vcol'] else dd
        sul=np.maximum(sul,faixa(lad,.0011));d=np.abs(y-1.101);sul=np.maximum(sul,faixa(d,.0010));h=h+.0005*suave(1.1,1.1014,y)
        alto=(y>.83);sul=np.maximum(sul,alto*faixa(cen,.0011));sul=np.maximum(sul,(~alto)*faixa(cen,.0010))
        if 'frente' in nm:
            e=nm.endswith('_e');
            if e: # braguilha
                xb=.034*np.sqrt(np.clip((y-.925)/.05,0,1));d=x-xb;f=(y>.925)&(y<1.1);h=h+.0006*f*(1-suave(-.0005,.0005,d));lin=np.maximum(lin,f*costura(np.abs(d+.0015),y));
            # bolso faca
            d=lad-(.012+(1.098-y)*.19);f=(y<1.10)&(y>.945);f=suave(.94,.948,y)*(1-suave(1.098,1.101,y));sul=np.maximum(sul,f*faixa(d,.0016));h=h+.0009*f*suave(-.0005,.0008,d)*(1-suave(.02,.05,d));lin=np.maximum(lin,f*costura(np.abs(d-.006),y))
        else:
            X=np.abs(np.abs(x)-.078);d=y-1.030-(np.abs(x)-.078)*.06;f=1-suave(.058,.060,X);h=h+.0009*f*(1-suave(.0050,.0056,np.abs(d)));sul=np.maximum(sul,f*faixa(d,.0009));X=np.abs(np.abs(x)-.062);f=suave(1.045,1.05,y)*(1-suave(1.098,1.1,y));sul=np.maximum(sul,.7*f*faixa(X,.0012))
        d=np.abs(moldes.barra(P)-.136);lin=np.maximum(lin,.35*costura(d,u,.005))
    h=h-sul*.00038+lin*.0002
    cor=H_(62,61,58)*np.ones_like(P);mes=rn(u,v,.0013,.0021,70,2);cor=cor*(1+.34*tr+.55*(mes-.5))[...,None]*(1+.28*(rn(u,v,.05,.12,71,3)-.5))[...,None];cor=tinge(cor,H_(92,84,76),.16*suave(.55,.75,rn(u,v,.004,.006,73,2)))
    lu=(s-.5)*wu+{'c_frente_e':0,'c_frente_d':3.1,'c_costas_e':6.7,'c_costas_d':9.9}.get(nm,0)+.004*rn(u,v,.05,.10,79,2);esc=suave(.57,.80,rn(lu,v,.016,.30,75,3));gel=suave(.70,.75,rn(lu,v,.0034,.10,76,2));h=h+.0005*nd.gaussian_filter(gel,1.5);cor=cor*(1-.22*esc-.35*sul)[...,None];cor=tinge(cor,H_(118,114,90),.34*gel);pc=rn(u,v,.05,.2,77,2)
    uv_=(s-.5)*wu;ris=faixa(np.mod(uv_+.0065,.013)-.0065,.00055)*(.55+.45*np.sin(v/.0011));cor=tinge(cor,H_(126,121,116),.34*ris.clip(0)*(1-.4*esc))   # risca de giz
    return h,cor,np.clip(.80-.36*esc-.16*suave(.5,.7,pc)+.08*tr-.5*gel,.09,1),0*u,cor,None
def simples(p,P,N,u,v,s,t,M):
    m=p['mat'];nm=p['nome'];wu=p['_wu'];dd=s*wu;de=(1-s)*wu;um=np.ones_like(P);esc=suave(.56,.72,rn(u,v,.012,.12,80,3));met=0*u;y=P[...,1]
    if m=='tira':
        rib=np.sin(u/.0016*np.pi*2)*.5;tr=rn(u,v,.0008,.003,81,2)-.5;b=np.abs(np.minimum(dd,de)-p['_esp']-.0032);l=costura(b,v,.0028,.0005);h=rib*.00006+tr*.00008+l*.00022-.00025*faixa(b-.0016,.0008);c=H_(68,23,28)*um*(1+.10*rib+.22*tr)[...,None]*(1+.3*(rn(u,v,.02,.06,82,3)-.5))[...,None];c=tinge(c,H_(104,46,50),l*.7);return h,c*(1-.18*esc)[...,None],.58-.34*esc+.1*tr,met,c,None
    if m=='gravata':
        d=np.mod((u+v)/.0015,1)-.5;tr=np.abs(d)*2-.5;gr=rn(u,v,.004,.004,84,3)-.5;h=tr*.00005+gr*.00022+.0006*(rn(u,v,.010,.05,85,2)-.5);c=H_(72,21,29)*um*(1+.16*tr+.25*gr)[...,None]*(1+.3*(rn(u,v,.03,.05,86,3)-.5))[...,None]
        return h,c*(1-.2*esc)[...,None],np.clip(.46-.26*esc+.25*gr,.14,1),met,c,None
    if m in('couro','couro_cinto','sapato','sola'):
        g1=rn(u,v,.0022,.0022,90,2);g2=rn(u,v,.0016,.0016,91,2);gra=(np.abs(g1-.5)+np.abs(g2-.5))*2;h=-(.5-gra).clip(0)*.00016;c0={'couro':H_(50,44,40),'couro_cinto':H_(30,28,28),'sapato':H_(25,23,23),'sola':H_(33,28,25)}[m];rug={'couro':.50,'couro_cinto':.36,'sapato':.20,'sola':.70}[m];l=0*u;sul=0*u
        if m=='couro_cinto': b=np.abs(v-p['_meiov']);b1=np.abs(b-.0155);l=costura(b1,u,.0032,.0006);sul=.6*faixa(np.abs(b-.0178),.0007)
        if nm=='ipsilon': b=np.minimum(dd,de)-.0066;l=costura(np.abs(b),v,.0028,.0006)
        if nm.startswith('cabedal'):
            X=p['_loc'][...,0];Z=p['_loc'][...,2];Y=p['_loc'][...,1]
            d=Z-(.131-.10*X*X/.045);h=h-.0008*0+.0009*(1-suave(-.0006,.0006,d))*0+.0008*suave(-.0006,.0006,-d)*0;sul=np.maximum(sul,faixa(d,.0011));h=h+.0007*suave(-.0008,.0008,d);l=np.maximum(l,costura(np.abs(d-.0022),X,.0022,.0005));l=np.maximum(l,costura(np.abs(d-.0042),X,.0022,.0005))
            # gaspea: abas do cadarco por cima
            bo=.0235+.55*np.clip(.050-Z,0,.2)+1.0*np.clip(Z-.066,-.1,0)*0;d1=np.where(Z<.082,np.abs(X)-.0085,1);ca=np.maximum(Z-.081+.9*np.clip(np.abs(X)-.020,0,1)*1.35,.0075-np.abs(X));h=h+.0010*(1-suave(-.0006,.0006,ca))*(Y>.02);sul=np.maximum(sul,faixa(ca,.0011));l=np.maximum(l,costura(np.abs(ca+.0024),Y+Z,.0022,.0005))
            for zz in (.074,.061,.049,.038,.029): e=np.hypot(np.abs(X)-.0132,Z-zz-.001);h=h+.0005*faixa(e-.0022,.0007)-.0012*faixa(e,.0014);sul=np.maximum(sul,.9*faixa(e,.0013))
            d=Z+.062+.25*(Y-.05);sul=np.maximum(sul,.8*faixa(d,.0010)*(Y<.1));
            dob=faixa(Z-.098,.014);h=h+.0007*dob*np.sin(Z/.0062+6*rn(u,v,.02,.02,95,2))*suave(.03,.05,Y);rug=rug+.18*dob*rn(u,v,.004,.01,96,2)
        h=h-sul*.0008+l*.00022;c=c0*um*(1+.5*(gra-.4)*.4+.25*(rn(u,v,.03,.03,97,3)-.5))[...,None];c=tinge(c,c0*1.9,l*.5)*(1-.3*sul)[...,None];po=suave(.5,.8,rn(u,v,.008,.008,98,3))
        return h,c,np.clip(rug+.22*(rn(u,v,.01,.012,99,3)-.5)-.1*esc+.10*po,.10,1),met,c,None
    if m in('ouro','prata'):
        g=rn(u,v,.003,.003,101,3)-.5;r=rn(u,v,.0004,.012,102,2)-.5;c=(H_(218,166,74) if m=='ouro' else H_(188,184,176))*um*(1+.25*g)[...,None];ox=suave(.58,.78,rn(u,v,.005,.005,103,3));c=tinge(c,H_(120,78,30) if m=='ouro' else H_(110,104,96),.45*ox);return g*.00010+r*.00004,c,np.clip(.26+.25*ox+.2*g,.12,1),0*u+1,c,None
    if m=='botao':
        X,Y=p['_disc'];f=0*u
        for a in(-1,1):
            for b in(-1,1): f=np.maximum(f,1-suave(.13,.19,np.hypot(X-a*.24,Y-b*.24)))
        l=np.maximum(faixa(X-.24,.06),faixa(X+.24,.06))*(np.abs(Y)<.24);c=H_(222,207,176)*um*(1+.12*(rn(u,v,.002,.004,110,2)-.5))[...,None];c=c*(1-.75*f*(1-l))[...,None];c=tinge(c,H_(190,176,144),l);return -.0004*f+.0003*l,c,0*u+.28+.4*l,met,c,None
    if m=='cadarco':
        d=np.sin(u/.0009+v/.0011)*.5;c=H_(28,26,26)*um*(1+.35*d)[...,None];return d*.00012,c,0*u+.62,met,c,None
    c=H_(22,21,22)*um;return .0001*np.sin(u/.0009),c,0*u+.9,met,c,None
FN={'camisa':tecido_camisa,'calca':pano_la}
# ------------------------------------------------------------ oclusao
def oclusao(PC,NR=28,alc=.10):
    Ps=[p for p in PC if p['mat'] not in('botao',)];V,F,_,_=solda(PC,'leve');b=BVHTree.FromPolygons([Vector(x) for x in V],[list(map(int,f)) for f in F]);r=np.random.default_rng(1);z=np.sqrt((np.arange(NR)+.5)/NR);a=np.arange(NR)*2.39996;D=np.stack([np.sqrt(1-z*z)*np.cos(a),np.sqrt(1-z*z)*np.sin(a),z],1);O={}
    rc=b.ray_cast
    for c,p in PC_base.items():
        G=p['G'];N=p['_N'];R,C=G.shape[:2];ri=np.unique(np.linspace(0,R-1,min(R,46)).astype(int));ci=np.unique(np.linspace(0,C-1,min(C,40)).astype(int));A=np.ones((len(ri),len(ci)))
        for i,x in enumerate(ri):
            for j,y in enumerate(ci):
                n=N[x,y];t=un(np.cross(n,L(.3,.1,.9) if abs(n[2])<.8 else L(1,0,0)));m=D@np.stack([t,np.cross(n,t),n]);o=Vector(G[x,y]+n*.0016);s=0
                for d in m:
                    h=rc(o,Vector(d),alc)
                    if h[0] is not None: s+=1-h[3]/alc
                A[i,j]=1-s/NR
        O[c]=(ri,ci,nd.gaussian_filter(A,.7,mode='nearest'))
    return O
# ------------------------------------------------------------ assar
def assa(PC,so=None):
    global PC_base
    for no in {p['no'] for p in PC}:
        Ps=[p for p in PC if p['no']==no];_,_,_,N=solda(Ps);_,_,_,Nl=solda(Ps,'leve')
        for p,a,b in zip(Ps,N,Nl): p['_N']=a;p['_Nl']=b
    B=reparte(PC);PC_base={c:b['p'] for c,b in B.items() if so is None or b['at']==so};O=oclusao(PC);M=manchas();T={}
    for at in (0,1): T[at]=dict(cor=np.zeros((TAM,TAM,3),'f')+(.55 if at==0 else .15),seca=np.zeros((TAM,TAM,3),'f')+.7,nor=np.zeros((TAM,TAM,3),'f')+np.array([.5,.5,1],'f'),orm=np.zeros((TAM,TAM,3),'f')+np.array([1,.6,0],'f'),orms=np.zeros((TAM,TAM,3),'f')+np.array([1,.8,0],'f'),ch=np.zeros((TAM,TAM),bool))
    for c,b in B.items():
        if c not in PC_base: continue
        p=b['p'];G=p['G'];N=p['_N'];R,C=G.shape[:2];w,h=(b['hp'],b['wp']) if b['gira'] else (b['wp'],b['hp']);g=MARG
        s=(np.arange(-g,w+g))/(w-1);t=(np.arange(-g,h+g))/(h-1);s=np.clip(s,0,1);t=np.clip(t,0,1);ci=np.interp(s,b['cu'],np.arange(C));ri=np.interp(t,b['rv'],np.arange(R));X=np.stack(np.meshgrid(ri,ci,indexing='ij'));mc=lambda A,o=1:nd.map_coordinates(A,X,order=o,mode='nearest')
        pano_=p['k'][0]>1 and p['mat'] in('camisa','calca') or p['nome'] in('pa','pa2');P=np.stack([mc(G[...,k],3 if pano_ else 1) for k in range(3)],-1);Nh=un(np.stack([mc(N[...,k],3 if pano_ else 1) for k in range(3)],-1))
        # no vertice das pecas duras, aresta viva: usa a normal da face perto do meio dela
        au=np.concatenate([np.zeros((R,1)),np.cumsum(np.linalg.norm(np.diff(G,axis=1),axis=2),1)],1);av=np.concatenate([np.zeros((1,C)),np.cumsum(np.linalg.norm(np.diff(G,axis=0),axis=2),0)],0);u=mc(au);v=mc(av);p['_wu']=mc(np.repeat(au[:,-1:],C,1));
        # coordenada do fio reta nas folhas grandes: mede do eixo do painel
        if p['mat'] in('camisa','calca') and not p['nome'].startswith(('gola','punho','vista')): vm=av.mean(1);v=mc(np.repeat(vm[:,None],C,1))
        S,T_=np.meshgrid(s,t);p['vcol']=None
        nm=p['nome'];cx=np.abs(G[:,:,0]).mean(0);p['vcol']=bool(cx[0]>cx[-1]) if nm.startswith(('frente','costas','c_')) else False
        if nm.startswith('manga'): q=G[int(R*.85)];m=q.mean(0);e=un((q-m));d=e@un(L(1. if m[0]>0 else -1.,0,-.75));p['_carc']=np.argmax(d)/(C-1)*2*np.pi
        k=p['k'][0]
        if nm=='gola': p['_aba']=mc(np.repeat(av[6*4:6*4+1],R,0));p['_pe']=mc(np.repeat(av[2*4:2*4+1],R,0))
        if nm.startswith('punho'): p['_bar']=mc(np.repeat(av[2*4:2*4+1],R,0));p['_top']=mc(np.repeat(av[6*4:6*4+1],R,0))
        if p['mat']=='tira': p['_esp']=mc(np.repeat(au[:,1:2],C,1))
        if p['mat']=='couro_cinto': p['_meiov']=mc(np.repeat((av[3:4]+av[4:5])/2,R,0))
        if p['mat']=='botao': rr=mc(np.repeat(np.array([0,.55,.72,.92,1,1.1])[:,None],C,1)) if R==6 else T_;p['_disc']=(rr*np.cos(S*2*np.pi),rr*np.sin(S*2*np.pi))
        if nm.startswith('cabedal'): Ri=rot([0,1,0],8);p['_loc']=(P-L(.139,0,0))@Ri
        H,cor,rug,met,seca,rs=FN.get(p['mat'],simples)(p,P,Nh,u,v,S,T_,M)
        ri_,ci_,A=O[c];ao=nd.map_coordinates(A,[np.interp(X[0],ri_,np.arange(len(ri_))),np.interp(X[1],ci_,np.arange(len(ci_)))],order=1,mode='nearest');ao=np.clip(ao*1.15,0,1)
        # relevo fino inclina a normal
        Pu=np.gradient(P,axis=1);Pv=np.gradient(P,axis=0);Hu=np.gradient(H,axis=1);Hv=np.gradient(H,axis=0);Pu=np.where(np.linalg.norm(Pu,axis=-1,keepdims=True)<1e-7,1e-3,Pu);Pv=np.where(np.linalg.norm(Pv,axis=-1,keepdims=True)<1e-7,1e-3,Pv)
        def grad(a_,b_,Pu,Pv,N):   # gradiente na superficie de uma funcao com derivadas a_,b_ ao longo de Pu,Pv
            r1=np.cross(Pv,N);r2=np.cross(N,Pu);d=(Pu*r1).sum(-1,keepdims=True);d=np.where(np.abs(d)<1e-14,1e-14,d);return (r1*a_[...,None]+r2*b_[...,None])/d
        gr=grad(Hu,Hv,Pu,Pv,Nh);m=np.linalg.norm(gr,axis=-1,keepdims=True);gr=gr*np.minimum(1,1.1/np.maximum(m,1e-9));nh=un(Nh-gr)
        # quadro da malha leve, igual ao que o three.js monta
        kr,kc=p['k'];Gl=G[::kr,::kc];Nl=p['_Nl'];Rl,Cl=Gl.shape[:2];ui=b['cu'][::kc];vi=b['rv'][::kr];j=np.clip(np.searchsorted(ui,s,side='right')-1,0,Cl-2);i=np.clip(np.searchsorted(vi,t,side='right')-1,0,Rl-2);fu=((s-ui[j])/(ui[j+1]-ui[j]))[None,:];fv=((t-vi[i])/(vi[i+1]-vi[i]))[:,None];I,J_=np.meshgrid(i,j,indexing='ij')
        q=lambda A:(A[I,J_],A[I,J_+1],A[I+1,J_+1],A[I+1,J_]);a,bb,cc,d=q(Gl);na,nb,ncc,ndd=q(Nl);inf=(fv>fu)[...,None]      # diagonal a-c: (a,d,c) embaixo, (a,c,b) em cima
        fu=np.broadcast_to(fu,I.shape)[...,None];fv=np.broadcast_to(fv,I.shape)[...,None]
        Eu=np.where(inf,cc-d,bb-a)/np.maximum((ui[j+1]-ui[j])[None,:,None],1e-9)/(w-1);Ev=np.where(inf,d-a,cc-bb)/np.maximum((vi[i+1]-vi[i])[:,None,None],1e-9)/(h-1)
        n=un(np.where(inf,na*(1-fv)+ndd*(fv-fu)+ncc*fu,na*(1-fu)+nb*(fu-fv)+ncc*fv));um=np.ones(I.shape)
        gu=grad(um,0*um,Eu,Ev,n);gv=grad(0*um,um,Eu,Ev,n)
        # u da textura = s (ou t se girado); v para baixo
        if b['gira']: tu,tv=gv,gu
        else: tu,tv=gu,gv
        e=1/np.sqrt(np.maximum((tu**2).sum(-1),(tv**2).sum(-1))+1e-20)[...,None];Tn=tu*e;Bn=-tv*e;aa=(Tn*Tn).sum(-1);ab=(Tn*Bn).sum(-1);b2=(Bn*Bn).sum(-1);x1=(nh*Tn).sum(-1);x2=(nh*Bn).sum(-1);dt=np.maximum(aa*b2-ab*ab,1e-9);x=(x1*b2-x2*ab)/dt;y=(x2*aa-x1*ab)/dt;z=np.maximum((nh*n).sum(-1),.08);nt=un(np.stack([x,y,z],-1))
        D=T[b['at']];cor=cor*(.88+.12*ao)[...,None];seca=seca*(.88+.12*ao)[...,None];rs=rug if rs is None else rs;dad=dict(cor=cor,seca=seca,nor=nt*.5+.5,orm=np.stack([ao,np.broadcast_to(rug,ao.shape),np.broadcast_to(met,ao.shape)],-1),orms=np.stack([ao,np.broadcast_to(rs,ao.shape),np.broadcast_to(met,ao.shape)],-1))
        y0,x0=b['y']-g,b['x']-g
        for kk,A in dad.items():
            A=np.swapaxes(A,0,1) if b['gira'] else A;D[kk][y0:y0+A.shape[0],x0:x0+A.shape[1]]=A
        D['ch'][y0:y0+A.shape[0],x0:x0+A.shape[1]]=True
    for at,D in T.items():
        if so not in(None,at): continue
        ix=nd.distance_transform_edt(~D['ch'],return_distances=False,return_indices=True)
        for k in('cor','seca','nor','orm','orms'): D[k]=D[k][ix[0],ix[1]]
        print('atlas',at,'ocupado %.0f%%'%(100*D['ch'].mean()))
    os.makedirs(SAI+'tex',exist_ok=True);g8=lambda A:Image.fromarray((np.clip(A,0,1)*255+.5).astype('u1'));sv=lambda A,n,q=90,s=2:g8(A).save(SAI+'tex/victor_corpo_'+n+'.jpg',quality=q,subsampling=s,optimize=True)
    if so!=1: sv(T[0]['cor'],'camisa_molhada_cor');sv(T[0]['seca'],'camisa_seca_cor');sv(T[0]['nor'],'camisa_normal',92,0);sv(T[0]['orm'],'camisa_molhada_rugosidade',88,0);sv(T[0]['orms'],'camisa_seca_rugosidade',88,0)
    if so!=0: sv(T[1]['cor'],'pecas_cor');sv(T[1]['nor'],'pecas_normal',92,0);sv(T[1]['orm'],'pecas_rugosidade',88,0)
    uv={c:{k:b[k] for k in('x','y','wp','hp','gira','cu','rv')} for c,b in B.items()};pickle.dump(uv,open(SAI+'uv.pkl','wb'));return uv
if __name__=='__main__':
    import time;t0=time.time();assa(pickle.load(open(SAI+'pecas.pkl','rb')),int(sys.argv[1]) if len(sys.argv)>1 else None);print(round(time.time()-t0),'s')
