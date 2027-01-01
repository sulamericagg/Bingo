"""Mesa e cadeira do Victor. Desenho da Team Ross (pacote Escritorio): mesa de dois pedestais com gavetas, puxador em arco, espelho de fechadura e pe com ponteira de latao;
cadeira de nogueira e couro verde com botoes. Tudo em metros."""
import math,random
from geo import *
import geo,os
DET=float(os.environ.get('DET','1' if os.environ.get('ERA')=='1930' else '.5'))   # cena de corte usa a malha inteira; o jogo usa a leve
kd=lambda n,m=6:max(m,round(n*(DET**.75 if DET<1 else 1)))
_torno=torno
def torno(P,mat,pf,n=20,*a,**k): return _torno(P,mat,pf,kd(n,5),*a,**k)
ESC.update(nogueira=.95,couroverde=.62,courovinho=.9)
sm=lambda x:(lambda t:t*t*(3-2*t))(min(1,max(0,x)))
def deita(P,k0):   # veio na outra direcao, das faces a partir de k0
    for i in range(k0,len(P.uv)): P.uv[i]=[(b,a) for a,b in P.uv[i]]
def vert(P,f,*a,**k): n=len(P.f);f(P,*a,**k);deita(P,n)
def grade(P,mat,g,M=None,inv=False,fu=False):
    n,m=len(g),len(g[0]);v=[tuple(p) for l in g for p in l];e=ESC.get(mat,1.);sx=[0];sy=[0]
    for i in range(1,n): sx.append(sx[-1]+(Vector(g[i][m//2])-Vector(g[i-1][m//2])).length)
    for j in range(1,m): sy.append(sy[-1]+(Vector(g[n//2][j])-Vector(g[n//2][j-1])).length)
    f=[];u=[]
    for i in range(n-1):
        for j in range(m-1):
            q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)];q=q[::-1] if inv else q;f.append(tuple(a*m+b for a,b in q));u.append([((sy[b]/e,sx[a]/e) if fu else (sx[a]/e,sy[b]/e)) for a,b in q])
    P.add(v,f,u,mat,M)
def spline(pts,n):
    p=[Vector(a) for a in pts];p=[p[0]*2-p[1]]+p+[p[-1]*2-p[-2]];r=[];k=len(p)-3
    for i in range(n+1):
        t=i/n*k;s=min(k-1,int(t));t-=s;a,b,c,d=p[s:s+4];r.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return r
def haste(P,mat,pts,ra,n=14,seg=22,M=None,ref=(0,1,0),q=.55,tampa=True):
    """peca torneada que segue uma curva; ra=[(larg,prof)] por ponto; q<1 deixa a secao mais quadrada"""
    n=kd(n,8) if n>10 else kd(n,6);seg=max(len(pts)+1,round(seg*DET**1.1));W=spline(pts,seg);RA=spline([(a,b,0) for a,b in ra],seg);g=[];ref=Vector(ref);e=lambda x,k:math.copysign(abs(x)**k,x)
    for i,p in enumerate(W):
        t=(W[min(i+1,seg)]-W[max(i-1,0)]).normalized();a=ref.cross(t).normalized();b=t.cross(a);g.append([p+a*(RA[i].x*e(math.cos(2*math.pi*k/n),q))+b*(RA[i].y*e(math.sin(2*math.pi*k/n),q)) for k in range(n+1)])
    grade(P,mat,g,M,inv=True,fu=False)
    if tampa:
        for i,s in ((0,1),(seg,-1)):
            v=[tuple(p) for p in g[i][:n]];f=tuple(range(n))[::-s];c=sum((Vector(p) for p in v),Vector())/n;v2=v;P.add(v2,[f],[uvcaixa(v2,f,mat)],mat,M)
def borda(P,mat,x0,y0,x1,y1,perfil,M=None,r=.02,nq=4):
    """moldura continua em volta de um retangulo, quina arredondada; perfil=[(para fora,z)] de baixo para cima"""
    g=[];c=[((x1-r,y0+r),-90),((x1-r,y1-r),0),((x0+r,y1-r),90),((x0+r,y0+r),180)];an=[]
    for (cx,cy),a0 in c:
        for k in range(nq+1): a=math.radians(a0+90*k/nq);an.append((cx,cy,math.cos(a),math.sin(a)))
    an.append(an[0])
    for cx,cy,ca,sa in an: g.append([(cx+(r+d)*ca,cy+(r+d)*sa,z) for d,z in perfil])
    grade(P,mat,g,M)
def puxador(P,w=.17,M=None):
    """arco de latao com duas rosetas; face em y=0, sai para -y"""
    for s in (-1,1): torno(P,'latao',[(0,0),(.016,0),(.0175,.003),(.013,.006),(.007,.008),(.007,.016),(.009,.020),(0,.023)] if DET>=1 else [(.0172,0),(.0165,.004),(.007,.008),(.008,.019),(0,.023)],18,(M or T(0,0,0))@T(s*w/2,0,.006)@R('X',90))
    p=[(-w/2,-.016,.006),(-w/2*.93,-.021,-.012),(-w/4,-.030,-.026),(0,-.032,-.029),(w/4,-.030,-.026),(w/2*.93,-.021,-.012),(w/2,-.016,.006)];haste(P,'latao',p,[(.0042,.0042),(.0048,.0048),(.006,.006),(.0078,.0078),(.006,.006),(.0048,.0048),(.0042,.0042)],10,20,M,(0,0,1),1.)
def espelho(P,M=None):
    M=M or T(0,0,0);v=[];n=24 if DET>=1 else 16
    for k in range(n): a=2*math.pi*k/n;r=.0165*(1+.16*math.cos(4*a));v.append((r*math.cos(a),0,r*1.35*math.sin(a)))
    w=[(x*.9,-.003,z*.92) for x,_,z in v];f=[tuple(range(n,2*n))]+[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)];V_=v+w;P.add(V_,f,[uvcaixa(V_,q,'latao') for q in f],'latao',M);cil(P,'borracha',.0032,0,.0036,10,M@T(0,0,.004)@R('X',90));caixa(P,'borracha',-.0014,-.0036,-.011,.0014,0,.004,0,1,M)
def frente(P,w,h,M=None,pux=.17,esp=True,fundo=.02):
    """frente de gaveta: face em y=0 para -y, filete em relevo"""
    k=len(P.f);caixa(P,'nogueira',-w/2,0,-h/2,w/2,fundo,h/2,.004,2,M);a=.016
    grade(P,'nogueira',[[(x*(w/2-a-d),y,z*(h/2-a-d)) for d,y in ((0,0),(.003,-.005),(.008,-.006),(.012,-.001),(.016,.0012))] for x,z in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))],M)
    b=a+.016;v=[(-w/2+b,-.0009,-h/2+b),(w/2-b,-.0009,-h/2+b),(w/2-b,-.0009,h/2-b),(-w/2+b,-.0009,h/2-b)];P.add(v,[(0,1,2,3)],[uvcaixa(v,(0,1,2,3),'nogueira',(.31,.17))],'nogueira',M)
    if pux: puxador(P,pux,(M or T(0,0,0))@T(0,0,-.012))
    if esp: espelho(P,(M or T(0,0,0))@T(0,-.0015,h/2-.042))
def mesa(P,movel,dx,dy,W=2.1,D=1.0,H=.78):
    """Victor senta no lado +y. Os dois lados tem frente de gaveta; so as do lado dele abrem"""
    C=T(dx,dy,0);w,d=W/2,D/2
    # tampo: tabuas com veio corrido, moldura em gola e couro com filete dourado
    borda(P,'nogueira',-w,-d,w,d,[(-.030,H-.064),(-.026,H-.060),(-.022,H-.052),(-.012,H-.046),(-.006,H-.040),(-.008,H-.034),(.0,H-.030),(.004,H-.022),(.004,H-.012),(.0,H-.004),(-.006,H)],C,.030,6)
    for x0,y0,x1,y1 in ((-w+.0,-d,w,-.37),(-w,.37,w,d),(-w,-.37,-.83,.37),(.83,-.37,w,.37)):
        e=.0068;a=[max(x0,-w+e),max(y0,-d+e),min(x1,w-e),min(y1,d-e)];v=[(a[0],a[1],H),(a[2],a[1],H),(a[2],a[3],H),(a[0],a[3],H)];P.add(v,[(0,1,2,3)],[uvcaixa(v,(0,1,2,3),'nogueira',(y0,x0*.37))],'nogueira',C)
    caixa(P,'courovinho',-.815,-.355,H-.004,.815,.355,H+.0018,.0016,2,C)
    for a in ((-.83,-.37,.83,-.3665),(-.83,.3665,.83,.37),(-.83,-.3665,-.8265,.3665),(.8265,-.3665,.83,.3665)): caixa(P,'latao',a[0],a[1],H-.004,a[2],a[3],H+.0024,0,1,C)
    for a in ((-.8265,-.3665,.8265,-.355),(-.8265,.355,.8265,.3665),(-.8265,-.355,-.815,.355),(.815,-.355,.8265,.355)): caixa(P,'courovinho',a[0],a[1],H-.004,a[2],a[3],H+.0008,0,1,C)
    caixa(P,'nogueira',-w+.032,-d+.032,H-.085,w-.032,d-.032,H-.050,.006,1,C)
    for s in (-1,1):
        xc=s*.68;x0,x1=xc-.30,xc+.30;y0,y1=-.44,.44;zb,zt=.135,H-.085
        for xs in (x0,x1-.02):                                            # laterais, veio em pe
            vert(P,caixa,'nogueira',xs,y0,zb,xs+.02,y1,zt,.003,1,C)
        caixa(P,'nogueira',x0+.02,y0+.02,zb,x1-.02,y1-.03,zb+.02,0,1,C);borda(P,'nogueira',x0,y0,x1,y1,[(-.01,.098),(.020,.098),(.024,.104),(.024,.120),(.018,.126),(.010,.130),(.006,.140),(0,.144)],C,.016,4);caixa(P,'nogueira',x0,y0,.10,x1,y1,.136,0,1,C)
        for xs,a in ((x0,-90),(x1,90)):                                    # painel lateral almofadado
            M=C@T(xs,0,0)@R('Z',a);l=y1-.06;n=len(P.f);z0,z1=zb+.06,zt-.04
            grade(P,'nogueira',[[(u*(l-q),y,(z0+q if t<0 else z1-q)) for q,y in ((0,.0),(.004,-.008),(.012,-.010),(.018,-.003),(.024,.001),(.055,-.007))] for u,t in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))],M)
            q=.055;v=[(-l+q,-.007,z0+q),(l-q,-.007,z0+q),(l-q,-.007,z1-q),(-l+q,-.007,z1-q)];P.add(v,[(0,1,2,3)],[uvcaixa(v,(0,1,2,3),'nogueira',(s*.2,.4))],'nogueira',M);deita(P,n)
        for px,py in ((x0+.035,y0+.035),(x1-.035,y0+.035),(x0+.035,y1-.035),(x1-.035,y1-.035)):   # pe torneado e ponteira
            M=C@T(px,py,0);torno(P,'nogueira',[(0,.03),(.019,.03),(.022,.045),(.031,.066),(.033,.078),(.026,.088),(.030,.094),(.030,.100),(0,.100)],20,M);torno(P,'latao',[(0,0),(.020,0),(.0225,.004),(.0235,.026),(.0255,.030),(.0255,.036),(.0215,.038),(0,.038)],20,M)
        for px in (x0+.012,x1-.012):                                       # meia coluna nos cantos, dos dois lados
            for py in (y0-.001,y1+.001): vert(P,cil,'nogueira',.011,zb+.02,zt-.01,12,C@T(px,py,0),b=.004)
        for lado in (-1,1):
            for k in range(3):
                h=.183;z=zb+.016+h/2+k*(h+.006)
                if lado>0 and s==-1 and k==2: continue
                frente(P,.545,h,C@T(xc,lado*.436,z)@(T(0,0,0) if lado<0 else R('Z',180)))
        if s==-1: caixa(P,'nogueira',x0+.02,y0+.03,.505,x1-.02,y1-.03,.511,0,1,C)
        vert(P,caixa,'nogueira',x0+.02,-.416,zb+.02,x1-.02,-.405,zt,0,1,C)
    frente(P,.735,.105,C@T(0,-.405,H-.145),.20,True);caixa(P,'nogueira',-.38,-.385,H-.198,.38,.40,H-.085,0,1,C)
    for s in (-1,1): haste(P,'nogueira',[(s*.38,-.40,H-.19),(s*.365,-.40,H-.235),(s*.30,-.40,H-.212),(s*.20,-.40,H-.200)],[(.012,.011),(.020,.012),(.012,.011),(.003,.010)],10,14,C,(0,1,0),.7)
    vert(P,caixa,'nogueira',-.38,-.06,.14,.38,-.04,H-.19,.002,1,C)         # saia no meio do vao
    g=Peca();frente(g,.545,.183,R('Z',180))                               # gaveta do Victor
    for a in ((-.262,-.72,-.08,-.250,-.018,.045),(.250,-.72,-.08,.262,-.018,.045),(-.25,-.72,-.08,.25,-.708,.045),(-.262,-.72,-.088,.262,-.018,-.08)): caixa(g,'nobre',*a,.002)
    movel('gaveta',(dx-.68,dy+.436,.6195-.0),g);return .6195
def cadeira(P,M=None,Hs=.50,giro=0):
    """cadeira de braco do Victor. Senta virada para -y; centro do assento em (0,0)"""
    M=M or T(0,0,0);N='nogueira';C_='couroverde';wf,wt=.285,.245   # meia largura na frente e atras
    for s in (-1,1):
        # perna da frente torneada, com joelho, e ponteira
        haste(P,N,[(s*.292,-.262,.030),(s*.286,-.258,.10),(s*.283,-.250,.24),(s*.283,-.246,.36),(s*.283,-.243,.405),(s*.283,-.243,.455)],[(.0135,.0135),(.0155,.0155),(.020,.020),(.026,.026),(.0275,.0275),(.0275,.0275)],16,26,M,(0,1,0),.62)
        torno(P,N,[(.021,.385),(.030,.390),(.032,.397),(.030,.404),(.021,.408)],20,M@T(s*.283,-.2435,0));torno(P,'latao',[(0,0),(.0165,0),(.019,.004),(.0195,.030),(.0215,.034),(.0215,.040),(.015,.042)],18,M@T(s*.292,-.2625,0))
        # montante de tras: sobe inteiro, curva de sabre
        haste(P,N,[(s*.262,.345,.030),(s*.250,.290,.16),(s*.242,.245,.34),(s*.243,.243,.50),(s*.250,.272,.72),(s*.262,.318,.95),(s*.262,.345,1.075)],[(.0135,.016),(.017,.021),(.021,.027),(.022,.028),(.020,.024),(.019,.021),(.018,.019)],16,40,M,(0,1,0),.55)
        torno(P,'latao',[(0,0),(.0165,0),(.019,.004),(.0195,.030),(.0215,.034),(.0215,.040),(.015,.042)],18,M@T(s*.262,.3455,0))
        # braco: sai do encosto, desce em curva e enrola na frente
        haste(P,N,[(s*.252,.262,.735),(s*.285,.16,.728),(s*.305,.02,.706),(s*.308,-.12,.694),(s*.306,-.205,.700),(s*.303,-.236,.692)],[(.014,.013),(.021,.014),(.027,.015),(.031,.016),(.033,.017),(.031,.012)],14,40,M,(0,0,1),.72)
        haste(P,N,[(s*.284,-.185,.440),(s*.300,-.178,.50),(s*.312,-.140,.585),(s*.307,-.150,.690)],[(.0185,.020),(.0155,.018),(.0155,.018),(.021,.022)],14,24,M,(0,1,0),.62)
        torno(P,N,[(0,-.031),(.020,-.030),(.026,-.024),(.026,.024),(.020,.030),(0,.031)],20,M@T(s*.303,-.236,.677)@R('Y',90))
        for q in (-1,1): torno(P,'latao',[(0,0),(.0075,0),(.0065,.0025),(0,.0035)],10,M@T(s*.303+q*.031,-.236,.677)@R('Y',90*q))
        g=[]                                                              # almofadinha de couro no braco
        for i in range(17):
            t=i/16;y=.13-.27*t;x=s*(.290+.018*math.sin(t*math.pi*.62));z=.7145-.0135*sm(t*1.2);e=math.sin(math.pi*min(1,max(0,t)))**.3 if 0<t<1 else 0;g.append([(x+.026*math.cos(a)*(.25+.75*e),y,z-.002+.020*e*max(0,math.sin(a))**.8) for a in [math.pi*j/10 for j in range(11)]])
        grade(P,C_,g,M,inv=False)
        for k in range(9): t=(k+.5)/9;y=.13-.27*t;x=s*(.290+.018*math.sin(t*math.pi*.62));[torno(P,'latao',[(0,-.001),(.0042,0),(.0034,.0022),(0,.003)] if DET>=1 else [(.0042,0),(0,.003)],8,M@T(x+u*.0262,y,.7145-.0135*sm(t*1.2)-.001)@R('Y',u*55)) for u in (-1,1)]
        haste(P,N,[(s*.283,-.235,.205),(s*.262,0,.200),(s*.246,.262,.205)],[(.011,.013),(.013,.016),(.011,.013)],12,14,M,(0,0,1),.7)
    haste(P,N,[(-.266,0,.200),(0,0,.198),(.266,0,.200)],[(.011,.013),(.014,.017),(.011,.013)],12,14,M,(0,0,1),.7)
    # quadro do assento, com saia em gola
    for a,b in (((-wf,-.245),(wf,-.245)),((wt,.245),(-wt,.245)),((wf,-.245),(wt,.245)),((-wt,.245),(-wf,-.245))):
        a,b=Vector(a),Vector(b);l=(b-a).length;an=math.degrees(math.atan2(b.y-a.y,b.x-a.x));caixa(P,N,.012,-.018,.412,l-.012,.014,.470,.006,2,M@T(a.x,a.y,0)@R('Z',an))
    leque(P,'latao',.060,M@T(0,-.2645,.425)@R('X',90),esp=.004)
    # assento estofado: bombeado, vivo em volta e tachas
    lar=lambda y:wt+(wf-wt)*(.245-y)/.49;n,m=(20,18) if DET>=1 else (14,14);g=[]
    for i in range(n+1):
        u=-1+2*i/n;l=[]
        for j in range(m+1):
            v=-1+2*j/m;y=.240*v;x=u*(lar(y)-.006);b=(1-abs(u)**5)*(1-abs(v)**5);z=.474+.058*b**.55+.010*(1-u*u)*(1-v*v)-.012*math.exp(-((x/.16)**2+((y+.02)/.15)**2));l.append((x,y-.010,z))
        g.append(l)
    grade(P,C_,g,M)
    k=[(-wf+.008,-.250,.474),(wf-.008,-.250,.474),(wt-.008,.232,.474),(-wt+.008,.232,.474),(-wf+.008,-.250,.474)];tubo(P,C_,[tuple(M@Vector(p)) for p in k],.0058,8,curva=.02)
    for a,b in zip(k,k[1:]):
        a,b=Vector(a),Vector(b);d=(b-a);q=round(d.length/.0215);nn=Vector((d.y,-d.x,0)).normalized();an=math.degrees(math.atan2(nn.y,nn.x))
        for i in range(q): p=a+d*((i+.5)/q)+nn*.0135;torno(P,'latao',[(0,-.004),(.0062,-.004),(.0052,.0030),(0,.005)] if DET>=1 else [(.0064,-.004),(.0046,.0032),(0,.0048)],7,M@T(p.x,p.y,.4605)@R('Z',an)@R('Y',90))
    # encosto: concha curva, capitone em losango com botao de latao
    zb,zt=.565,1.075;meia=lambda z:(.212+.010*sm((z-.6)/.4));topo=lambda u:zt-.052*abs(u)**2.6;bot=[]
    for r in range(5):
        for c in range(-2,3):
            u=(c+(.5 if r%2 else 0))*.40
            if abs(u)<.93: bot.append((u,.12+.19*r))
    fy=lambda u,z:.262+.098*(z-zb)/.51*1.0+.030*(1-u*u)*.0+.040*(1-abs(u)**2)
    def frente_(u,t):
        z=zb+(topo(u)-zb)*t;x=u*meia(z);h=.046*min(1,(1-abs(u)**7))*min(1,(1-abs(2*t-1)**9))
        for bu,bt in bot: d=(((u-bu)*.215)**2+((t-bt)*.50)**2)/.00075;h-=.030*math.exp(-d)
        for bu,bt in bot:                                               # pregas entre botoes vizinhos
            for cu,ct in bot:
                if abs(ct-bt-.19)<.02 and abs(abs(cu-bu)-.20)<.03:
                    ax,ay,bx,by=bu*.215,bt*.5,cu*.215,ct*.5;px,py=u*.215,t*.5;q=((px-ax)*(bx-ax)+(py-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)
                    if 0<=q<=1: dd=(px-ax-(bx-ax)*q)**2+(py-ay-(by-ay)*q)**2;h-=.0115*math.exp(-dd/.000028)
        return x,fy(u,z)-max(-.004,h),z
    n,m=(40,44) if DET>=1 else (24,26);grade(P,C_,[[frente_(-1+2*i/n,j/m) for j in range(m+1)] for i in range(n+1)],M)
    for bu,bt in bot: x,y,z=frente_(bu,bt);torno(P,'latao',[(0,-.002),(.0095,0),(.0085,.0038),(.004,.0058),(0,.0062)],14,M@T(x,y+.001,z)@R('X',79))
    # costas: chapa de couro lisa e moldura de madeira em volta
    grade(P,C_,[[(u*(meia(z)+.004),fy(u,z)+.026,z) for z in [zb+(topo(u)-zb)*j/10 for j in range(11)]] for u in [-1+2*i/18 for i in range(19)]],M,inv=True)
    for s in (-1,1):                                                      # lateral do encosto fechada ate o montante
        zs=[zb+(topo(1)-zb)*j/16 for j in range(17)];grade(P,C_,[[frente_(s,j/16) for j in range(17)],[(s*(meia(z)+.004),fy(1,z)+.027,z) for z in zs]],M,inv=s<0)
    haste(P,N,[(-.246,.262,zb-.004),(-.12,.298,zb-.010),(0,.308,zb-.010),(.12,.298,zb-.010),(.246,.262,zb-.004)],[(.020,.018)]*5,14,24,M,(0,0,1),.6)
    top=[];
    for i in range(13): u=-1.17+2.34*i/12;c=max(-1,min(1,u));z=zt+.012-.050*abs(c)**2.4+.030*math.exp(-(u/.34)**2);top.append((u*.222,fy(c,zt)+.012,z))
    haste(P,N,top,[(.020,.020),(.020,.021),(.020,.023),(.020,.025),(.021,.028),(.021,.034),(.022,.040),(.021,.034),(.021,.028),(.020,.025),(.020,.023),(.020,.021),(.020,.020)],16,52,M,(0,1,0),.66)
    leque(P,'latao',.070,M@T(0,fy(0,zt)-.0095,zt+.020)@R('X',90),esp=.0035)
    for s in (-1,1):                                                      # voluta nas pontas do espaldar
        torno(P,N,[(0,-.024),(.022,-.022),(.027,-.014),(.027,.014),(.022,.022),(0,.024)],20,M@T(s*.262,.347,1.083)@R('X',90));torno(P,'latao',[(0,0),(.008,0),(.007,.003),(0,.004)],12,M@T(s*.262,.3225,1.083)@R('X',90))
