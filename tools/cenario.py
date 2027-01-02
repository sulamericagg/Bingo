"""Monta B101 (recepcao), corredor e B102 (peneira) seguindo a planta tecnica.
A = recepcao+corredor, B = peneira. Moveis (alavanca, catracas, volantes...) ficam em objetos separados."""
import math,random
from geo import *
def arco(cx,cy,r,a0,a1,n=8): return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def sentido(pts): return pts
def portal(P,x0,x1,frente,ya=6.5,yb=9.5,ht=3.0,lam=None):
    """portal de porta guilhotina: batente de chapa com trilho, azulejo por fora, canto redondo, verga com caixa de contrapeso, roldanas, rebites e soleira.
    frente=-1 olha para -x (corredor), +1 para +x (salao). lam=(peca de luz) acende a lampada da verga"""
    xf=x0 if frente<0 else x1;e=frente
    def cx_(m,a,b,c,d,z0,z1,*r): # a,b contados da face para dentro do batente
        u,v=sorted((xf-e*a,xf-e*b));caixa(P,m,u,c,z0,v,d,z1,*r)
    L_=x1-x0
    for y,s in ((ya,1),(yb,-1)):
        Y=lambda a,b:sorted((y+s*a,y+s*b))
        a,b=Y(-.02,.15);cx_('azulvinho',.03,L_,a,b,0,ht,.035,3)            # coluna de azulejo
        a,b=Y(.10,.235);cx_('chapazul',.0,L_-.02,a,b,0,ht-.02,.012,2)      # batente de chapa
        a,b=Y(.235,.262);cx_('ferro',.035,.075,a,b,0,ht-.3,.006);cx_('ferro',L_-.10,L_-.06,a,b,0,ht-.3,.006)   # aba do trilho
        a,b=Y(.06,.275);cx_('ferro',-.02,L_-.01,a,b,0,.34,.012,2)          # chapa de chute, gasta
        for k in range(9): cil(P,'latao',.013,0,.010,8,T(xf+e*.0005,y+s*.168,.46+k*.235)@R('Y',90*e),b=.004)
        for k in (0,1,2): cil(P,'latao',.012,0,.010,8,T(xf+e*.020,y+s*.10,.07+k*.10)@R('Y',90*e),b=.004);cil(P,'latao',.012,0,.010,8,T(xf+e*.020,y+s*.235,.07+k*.10)@R('Y',90*e),b=.004)
    # canto redondo de chapa (a porta aparece por um vao em arco)
    r=.62;n=10
    for y,s in ((ya+.235,1),(yb-.235,-1)):
        A=[(y+s*(r-r*math.cos(math.pi/2*k/n)),ht-.27-r+r*math.sin(math.pi/2*k/n)) for k in range(n+1)];xa,xb=xf-e*.012,xf-e*(L_-.03)
        for k in range(n):
            (p,q),(u,v)=A[k],A[k+1]
            for x_,inv in ((xa,e>0),(xb,e<0)):
                f=[(x_,y,ht-.25),(x_,p,q),(x_,u,v)];f=f if (s>0)==inv else f[::-1];P.add(f,[(0,1,2)],[uvcaixa(f,(0,1,2),'chapazul')],'chapazul')
            g=[(xa,p,q),(xb,p,q),(xb,u,v),(xa,u,v)];g=g if (s>0)==(e<0) else g[::-1];quad(P,'ferro',*g)
        tubo(P,'latao',[(xa+e*.006,p,q) for p,q in A],.011,6)
        for k in range(1,n,2):
            p,q=A[k];cil(P,'latao',.011,0,.009,8,T(xa,p-s*.035,q+.03)@R('Y',90*e),b=.003)
    # verga: caixa de chapa com tampas aparafusadas
    cx_('chapazul',-.05,L_-.02,ya+.07,yb-.07,ht-.28,ht+.0,.03,3)
    cx_('ferro',-.065,-.03,ya+.20,yb-.20,ht-.285,ht-.262,.006);cx_('ferro',-.065,-.03,ya+.20,yb-.20,ht-.055,ht-.03,.006)
    for i in range(3):
        c=ya+.68+i*(yb-ya-1.36)/2
        if i!=1: cx_('ferro',-.062,-.045,c-.34,c+.34,ht-.245,ht-.072,.008);[cil(P,'latao',.011,0,.009,8,T(xf+e*.062,c+a*.305,ht-.158+b*.062)@R('Y',90*e),b=.003) for a in (-1,1) for b in (-1,1)]
    m=(ya+yb)/2
    # roldanas do contrapeso nas pontas, com o cabo entrando na caixa
    for y in (ya+.20,yb-.20):
        M=T(xf+e*.05,y,ht-.155)@R('Y',90*e);torno(P,'ferro',[(0,0),(.095,0),(.10,.008),(.088,.016),(.088,.030),(.10,.038),(.095,.046),(.03,.046),(.026,.062),(0,.064)],22,M)
        tubo(P,'aco' if 0 else 'ferro',[(xf+e*.073,y+(.09 if y<m else -.09),ht-.155),(xf+e*.073,y+(.09 if y<m else -.09),ht-.285)],.006,6)
    # soleira de chapa com canal
    caixa(P,'ferro',x0-.03,ya+.10,-.01,x1+.03,yb-.10,.014,.005);
    for k in range(7): cil(P,'latao',.012,.014,.019,8,T(xf-e*.03,ya+.35+k*(yb-ya-.7)/6,0))
def monta():
    random.seed(7);O={};L={'A':[],'B':[]}   # objetos, lampadas (pos, forca, raio, cor)
    HP=1.2;TT=5.0   # patamar da entrada e teto da recepcao
    AMB=(1,.66,.34);QUE=(1,.78,.52)
    def movel(nome,pos,P): O[nome]=(P,pos)
    # ------------------------------------------------ RECEPCAO
    P=Peca();E=P
    # planta curva: parede do sol em arco, quatro cantos redondos
    RN=7.407;CN=(9.,8.593);PC=(8.3,1.0);R0=5.6;NS=8;DG=.30;S0,S1=55,125   # arco norte; palco em meia-lua e escadaria em leque
    per=[(18,2)]+arco(16,2,2,0,-90,7)[1:]+[(2,0)]+arco(2,2,2,270,180,7)[1:]+[(0,10.6)]+arco(3,10.6,3,180,90,9)[1:]+arco(*CN,RN,141.5,38.5,26)+arco(15,10.6,3,90,0,9)+[(18,2)]
    per=per[::-1];comp=[0.]
    for i in range(1,len(per)): comp.append(comp[-1]+math.dist(per[i],per[i-1]))
    tot=comp[-1];ce=sum(math.dist(a,b) for a,b in zip(arco(16,2,2,0,-90,7),arco(16,2,2,0,-90,7)[1:]))
    faixas=[(0,.32,'azulvinho'),(.32,1.28,'azulejo'),(1.28,1.5,'azulvinho'),(1.5,4.36,'azulejo'),(4.36,4.66,'azulvinho'),(4.66,TT,'reboco')]
    a0,a1,z1=6.9,9.7,HP+2.7
    parede(P,per,faixas,[(4.5,7.5,0,3.0),(tot-ce-16+a0,tot-ce-16+a1,HP,z1)])
    def desloca(pts,o):   # para a esquerda de quem anda
        r_=[]
        for i,p in enumerate(pts):
            a,b=pts[max(i-1,0)],pts[min(i+1,len(pts)-1)];dx,dy=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dy) or 1;r_.append((p[0]-dy/l*o,p[1]+dx/l*o))
        return r_
    dn=desloca(per,.014)
    for z,r in ((1.28,.012),(1.5,.012),(4.36,.014)):
        if z<3: k0=next(i for i,p in enumerate(dn) if p[1]>10);tubo(P,'latao',[(17.986,9.66,z)]+[(*p,z) for p in dn[k0:-2]]+[(17.986,1.9,z),(17.986,6.34,z)],r,6,curva=.01,seg=1)
        else: tubo(P,'latao',[(*p,z) for p in dn],r,6,curva=.01,seg=1)
    def norte(Q_):   # o que foi modelado numa parede reta em y=16 acompanha o arco
        Q_.v=[(CN[0]+(RN-16+y)*math.sin((x-9)/RN),CN[1]+(RN-16+y)*math.cos((x-9)/RN),z) for x,y,z in Q_.v];P.une(Q_)
    def pol(r,g,z): return (PC[0]+r*math.cos(math.radians(g)),PC[1]+r*math.sin(math.radians(g)),z)
    for x,y in ((3.02,13.42),(14.98,13.42)):   # colunas redondas nas emendas
        cil(P,'azulvinho',.34,0,.45,22,T(x,y,0));cil(P,'azulejo',.30,.45,4.3,22,T(x,y,0));cil(P,'azulvinho',.34,4.3,TT,22,T(x,y,0))
        for z in (.45,1.28,1.5,4.3): torno(P,'latao',[(.30,-.02),(.345,-.02),(.355,0),(.345,.02),(.30,.02)],22,T(x,y,z))
    # piso terreo (menos embaixo do palco), fita creme em curva, palco, escadaria em leque
    for i in range(18):
        for j in range(16):
            if all(math.dist(c,PC)<R0-.05 for c in ((i,j),(i+1,j),(i,j+1),(i+1,j+1))): continue
            quad(P,'terrazzo',(i,j,0),(i+1,j,0),(i+1,j+1,0),(i,j+1,0))
    ys=[0,7.05,7.35,7.72,8.28,8.65,8.95,16];mt=['terrazzo','terracreme']*4
    fita=[(18,8),(16.5,8),(15,8)]+[(p[0],p[1]) for p in arco(15,10.4,2.4,270,180,12)][1:]+[(12.45,11.0),(12.0,11.6)]
    for y0,y1 in ((-.95,-.65),(-.28,.28),(.65,.95)):
        a,b=desloca(fita,-y0),desloca(fita,-y1)
        for i in range(len(fita)-1): vs=[(*a[i],.004),(*b[i],.004),(*b[i+1],.004),(*a[i+1],.004)];n_=(vs[1][0]-vs[0][0])*(vs[2][1]-vs[0][1])-(vs[1][1]-vs[0][1])*(vs[2][0]-vs[0][0]);quad(P,'terracreme',*(vs if n_>0 else vs[::-1]))
    NA=36
    for k in range(NA):   # tampo do palco em aneis, parede curva e bocel
        g0,g1=180*k/NA,180*(k+1)/NA
        for r0,r1 in ((0,1.4),(1.4,2.8),(2.8,4.2),(4.2,R0-.01)):
            if r0==0: P.add([pol(0,0,HP),pol(r1,g0,HP),pol(r1,g1,HP)],[(0,1,2)],[uvcaixa([pol(0,0,HP),pol(r1,g0,HP),pol(r1,g1,HP)],(0,1,2),'terrazzoalto')],'terrazzoalto')
            else: quad(P,'terrazzoalto',pol(r0,g0,HP),pol(r1,g0,HP),pol(r1,g1,HP),pol(r0,g1,HP))
        if g1<=S0 or g0>=S1:
            for z0,z1_,m in ((0,.3,'azulvinho'),(.3,.92,'azulejo'),(.92,HP-.05,'azulvinho')): e=ESC.get(m,1.);L0,L1=R0*math.radians(g0),R0*math.radians(g1);quad(P,m,pol(R0,g0,z0),pol(R0,g1,z0),pol(R0,g1,z1_),pol(R0,g0,z1_),[(L0/e,z0/e),(L1/e,z0/e),(L1/e,z1_/e),(L0/e,z1_/e)])
    for x in (PC[0]-R0,PC[0]+R0): 
        for z0,z1_,m in ((0,.3,'azulvinho'),(.3,.92,'azulejo'),(.92,HP,'azulvinho')): quad(P,m,*([(x,0,z0),(x,0,z1_),(x,1.0,z1_),(x,1.0,z0)] if x<8 else [(x,0,z0),(x,1.0,z0),(x,1.0,z1_),(x,0,z1_)]))
    quad(P,'terrazzoalto',(PC[0]-R0,0,HP),(PC[0]+R0,0,HP),(PC[0]+R0,1.0,HP),(PC[0]-R0,1.0,HP))
    tubo(P,'tampo',[(PC[0]-R0-.01,0,HP-.03)]+[pol(R0+.01,180-180*k/48,HP-.03) for k in range(49)]+[(PC[0]+R0+.01,0,HP-.03)],.038,8,curva=.01,seg=1)
    NG=14;gr=[S0+(S1-S0)*k/NG for k in range(NG+1)]
    for k in range(NS):   # cada degrau e um arco, com bocel redondo e passadeira no meio
        ra=R0+k*DG;z=HP*(NS-1-k)/NS;zc=z+HP/NS;rb=ra+DG
        for i in range(NG):
            g0,g1=gr[i],gr[i+1];tap=5<=i<9;m='tapete' if tap else 'marmore';v=ra*.9
            uq=lambda a,b:[((g0-gr[5])/(gr[9]-gr[5]),a),((g1-gr[5])/(gr[9]-gr[5]),a),((g1-gr[5])/(gr[9]-gr[5]),b),((g0-gr[5])/(gr[9]-gr[5]),b)]
            quad(P,m,pol(ra,g0,z),pol(ra,g1,z),pol(ra,g1,zc),pol(ra,g0,zc),uq(v,v-.15) if tap else None)
            if z>0: quad(P,m,pol(ra,g0,z),pol(rb+.005,g0,z),pol(rb+.005,g1,z),pol(ra,g1,z),[uq(v,v+.3)[q_] for q_ in (0,3,2,1)] if tap else None)
            elif tap: quad(P,m,pol(ra,g0,.006),pol(ra+1.2,g0,.006),pol(ra+1.2,g1,.006),pol(ra,g1,.006),[uq(v,v+1.2)[q_] for q_ in (0,3,2,1)])
        if k: tubo(P,'marmore',[pol(ra+.006,g,zc-.016) for g in gr[:6]],.017,8,curva=.01,seg=1);tubo(P,'marmore',[pol(ra+.006,g,zc-.016) for g in gr[9:]],.017,8,curva=.01,seg=1);tubo(P,'tapete',[pol(ra+.006,g,zc-.016) for g in gr[5:10]],.018,8,curva=.01,seg=1);tubo(P,'latao',[pol(ra+.012,g,z+.02) for g in gr[5:10]],.008,6,curva=.01,seg=1)
    for i in range(4):   # passadeira no palco ate a porta
        g0,g1=gr[5+i],gr[6+i];u0,u1=i/4,(i+1)/4;X0,X1=8.3+1.05*(1-2*u0),8.3+1.05*(1-2*u1);quad(P,'tapete',(X0,.02,HP+.006),pol(R0+.01,g0,HP+.006),pol(R0+.01,g1,HP+.006),(X1,.02,HP+.006),[(u0,-.6),(u0,5.0),(u1,5.0),(u1,-.6)])
    def corrimao(pts,zs):   # balaustrada que acompanha qualquer curva
        tubo(P,'latao',[(x,y,z+1.0) for (x,y),z in zip(pts,zs)],.027,10,curva=.02,seg=2);tubo(P,'latao',[(x,y,z+.12) for (x,y),z in zip(pts,zs)],.012,6,curva=.01,seg=1)
        for i,((x,y),z) in enumerate(zip(pts,zs)):
            torno(P,'latao',[(.014,0),(.02,.03),(.009,.08),(.009,.40),(.02,.46),(.024,.50),(.02,.54),(.009,.60),(.009,.94),(.014,1.0)],7,T(x,y,z))
    def poste(x,y,z): cil(P,'vinho',.10,z,z+1.04,16,T(x,y,0),b=.01);torno(P,'latao',[(0,.24),(.05,.23),(.088,.18),(.094,.13),(.075,.08),(.045,.05),(.12,.035),(.12,0),(.10,0)],18,T(x,y,z+1.04));torno(P,'latao',[(.10,0),(.115,0),(.115,.10),(.10,.12)],18,T(x,y,z))
    for ga,gb in ((3,S0-2),(S1+2,177)): n_=round(math.radians(gb-ga)*R0/.17);gs=[ga+(gb-ga)*k/n_ for k in range(n_+1)];pp=[pol(R0-.07,g,0)[:2] for g in gs];ex=[(PC[0]+(R0-.07)*(1 if ga<9 else -1),y) for y in (.05,.24,.42,.60,.78,.96,1.13)];pp=ex+pp if ga<9 else pp+ex[::-1];corrimao(pp,[HP]*len(pp))
    for g,sg in ((S0,-1),(S1,1)):   # muro lateral da escada
        for a,b in ((-.9,.9),):
            w_=lambda r,o,z:(PC[0]+r*math.cos(math.radians(g))-o*math.sin(math.radians(g)),PC[1]+r*math.sin(math.radians(g))+o*math.cos(math.radians(g)),z)
            r1=R0+NS*DG;vs=[w_(R0,-.08,0),w_(R0,.08,0),w_(r1,.08,0),w_(r1,-.08,0),w_(R0,-.08,HP+.06),w_(R0,.08,HP+.06),w_(r1,.08,.2),w_(r1,-.08,.2)];fs=[(3,7,4,0),(1,5,6,2),(2,6,7,3),(4,7,6,5)];P.add(vs,fs,[uvcaixa(vs,f,'azulvinho') for f in fs],'azulvinho')
            tubo(P,'tampo',[w_(R0-.05,0,HP+.08),w_(r1+.04,0,.22)],.095,10)
            n_=15;rs=[R0+(r1-R0)*k/n_ for k in range(n_+1)];corrimao([w_(r,0,0)[:2] for r in rs],[HP+.12-(HP-.14)*k/n_ for k in range(n_+1)]);poste(*w_(R0-.07,0,HP));poste(*w_(r1+.14,0,0))
    # teto com rombo
    bm=bmesh.new();n=26;rg=random.Random(4);H=[];cx,cy=7.9,3.9
    for k in range(n):
        a=2*math.pi*k/n;r=(1.75+.35*math.sin(2*a+1)+rg.uniform(-.22,.22));H.append((cx+r*1.15*math.cos(a),cy+r*math.sin(a)))
    ext=per[:-1]
    ve=[bm.verts.new((*p,TT)) for p in ext];vh=[bm.verts.new((*p,TT)) for p in H];ed=[]
    for V in (ve,vh):
        for i in range(len(V)): ed.append(bm.edges.new((V[i],V[(i+1)%len(V)])))
    bmesh.ops.triangle_fill(bm,use_beauty=True,use_dissolve=False,edges=ed);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    for f in bm.faces:
        if f.normal.z>0: f.normal_flip()
    import geo;geo._bm(P,bm,'concreto',None)
    for k in range(n):  # borda quebrada da laje (.45m), com camadas
        a,b=H[k],H[(k+1)%n];ex=lambda p,z,q:(cx+(p[0]-cx)*q,cy+(p[1]-cy)*q,z)
        quad(P,'concreto',ex(a,5,1),ex(b,5,1),ex(b,5.2,1.07),ex(a,5.2,1.07));quad(P,'tijolo',ex(a,5.2,1.07),ex(b,5.2,1.07),ex(b,5.45,.99),ex(a,5.45,.99))
        quad(P,'azulejo',ex(a,5.45,.99),ex(b,5.45,.99),ex(b,5.47,1.25),ex(a,5.47,1.25))
    sala=[(cx-3.4,cy-3),(cx+3.4,cy-3),(cx+3.4,cy+3),(cx-3.4,cy+3)]
    for i in range(4): a,b=sala[i],sala[(i+1)%4];quad(P,'reboco',(*b,5.45),(*a,5.45),(*a,8.6),(*b,8.6))
    # andar de cima: piso inteiro ate as paredes, telhado com claraboia, vigas e canos arrebentados
    def andar():
        def ateq(p,z,q=1.25): dx,dy=p[0]-cx,p[1]-cy;f=q*min(3.4/max(1e-6,abs(dx)),3/max(1e-6,abs(dy)));return (cx+dx*f,cy+dy*f,z)
        for k in range(n): a,b=H[k],H[(k+1)%n];quad(P,'azulejo',ex(a,5.465,1.2),ex(b,5.465,1.2),ateq(b,5.465),ateq(a,5.465))
        for i in range(4):   # barra de azulejo e rodateto
            a,b=sala[i],sala[(i+1)%4];d=lambda p,q:(p[0]-(p[0]-cx)*q,p[1]-(p[1]-cy)*q)
            a1,b1=d(a,.004),d(b,.004);quad(P,'azulejo',(*b1,5.45),(*a1,5.45),(*a1,6.55),(*b1,6.55));a2,b2=d(a,.02),d(b,.02);quad(P,'azulvinho',(*b2,6.55),(*a2,6.55),(*a2,6.68),(*b2,6.68));quad(P,'azulvinho',(*a2,6.68),(*a1,6.68),(*b1,6.68),(*b2,6.68))
        X0,X1,Y0,Y1=cx-3.4,cx+3.4,cy-3,cy+3;u0,u1,v0,v1=cx-2.5,cx+2.5,cy-2.2,cy+2.2
        for (a,b,c,d) in ((X0,Y0,X1,v0),(X0,v1,X1,Y1),(X0,v0,u0,v1),(u1,v0,X1,v1)): quad(P,'concreto',(a,d,8.6),(c,d,8.6),(c,b,8.6),(a,b,8.6))
        for (a,b) in (((u0,v0),(u1,v0)),((u1,v0),(u1,v1)),((u1,v1),(u0,v1)),((u0,v1),(u0,v0))): quad(P,'reboco',(*b,8.6),(*a,8.6),(*a,9.1),(*b,9.1))
        quad(P,'vidro',(u0,v1,9.1),(u1,v1,9.1),(u1,v0,9.1),(u0,v0,9.1))
        for k in range(1,6): x=u0+(u1-u0)*k/6;caixa(P,'ferro',x-.025,v0,9.0,x+.025,v1,9.08,.004)
        for k in range(1,4): y=v0+(v1-v0)*k/4;caixa(P,'ferro',u0,y-.02,9.01,u1,y+.02,9.07,.004)
        def viga(M,L_):   # perfil I
            caixa(P,'ferro',-.07,0,-.11,.07,L_,-.095,.003,1,M);caixa(P,'ferro',-.07,0,.095,.07,L_,.11,.003,1,M);caixa(P,'ferro',-.008,0,-.095,.008,L_,.095,0,1,M)
        viga(T(cx-1.15,cy-3,5.28),6.);viga(T(cx+1.25,cy-3,5.28)@R('X',-1),1.75);viga(T(cx+1.25,cy+3,5.28)@R('Z',180)@R('X',-9)@R('Y',7),2.5)
        rc=random.Random(77)
        for k in range(64):   # laje esfarelada: pedaco grande e pequeno misturado na beirada
            q=rc.random();i=int(q*n)%n;f=rc.random();a,b=H[i],H[(i+1)%n];x=a[0]+(b[0]-a[0])*f;y=a[1]+(b[1]-a[1])*f;r=rc.uniform(1.0,1.07);e=rc.choice((.10,.14,.2,.3))*rc.uniform(.8,1.3)
            pedra(P,rc.choice(['concreto','concreto','concreto','tijolo']),cx+(x-cx)*r,cy+(y-cy)*r,rc.uniform(5.03,5.42),e,e*rc.uniform(.7,1),e*rc.uniform(.5,.9),1300+k,14)
        for k in range(9):   # tabuas do contrapiso, quebradas
            a=rc.uniform(0,6.28);l=rc.uniform(.7,1.3);M=T(cx+2.35*math.cos(a),cy+2.1*math.sin(a),5.50+rc.uniform(0,.04))@R('Z',math.degrees(a)+90+rc.uniform(-25,25))@R('X',rc.uniform(-3,8));caixa(P,'madeira',-.07,0,0,.07,l,.022,.003,1,M)
        # canos: um tronco grosso parte no meio do rombo, dois finos atravessam, um vazou para baixo
        tubo(P,'turquesa',[(X0+.05,cy+2.0,6.0),(cx-1.0,cy+2.0,6.0),(cx-.55,cy+1.65,5.86)],.15,16,curva=.3);flange(P,'ferro',(cx-2.1,cy+2.0,6.0),(1,0,0),.15)
        tubo(P,'turquesa',[(X1-.05,cy+2.0,6.0),(cx+1.3,cy+2.0,6.0),(cx+.75,cy+1.5,5.7),(cx+.62,cy+1.3,4.75)],.15,16,curva=.35);flange(P,'ferro',(cx+2.3,cy+2.0,6.0),(1,0,0),.15)
        tubo(P,'latao',[(cx+1.9,Y0+.05,5.85),(cx+1.9,cy+.2,5.85),(cx+1.9,cy+.6,5.6),(cx+1.55,cy+.9,4.9)],.045,10,curva=.2)
        tubo(P,'borracha',[(X0+.05,cy-.9,6.9),(cx-1.6,cy-.9,6.7),(cx-.5,cy-.8,5.7),(cx-.35,cy-.7,4.35)],.018,6,curva=.4)
    andar()
    for k in range(30):  # vergalhoes
        a=rg.uniform(0,6.28);r=1.9;x,y=cx+r*1.12*math.cos(a),cy+r*math.sin(a);d=rg.uniform(.25,.95);q=rg.uniform(.05,.4)
        tubo(P,'ferro',[(x+.2*math.cos(a),y+.2*math.sin(a),5.1),(x-q*.6*math.cos(a),y-q*.6*math.sin(a),5.05),(x-q*math.cos(a+.6),y-q*math.sin(a+.6),5.05-d*.5),(x-q*1.3*math.cos(a+.3),y-q*1.3*math.sin(a+.3),5.0-d)],.011,6,curva=.15)
    for k in range(420):  # hera na beirada do rombo
        a=rg.uniform(0,6.28);q=rg.random()**2;r=1.95+rg.uniform(-.2,.35)-q*.1;x,y=cx+r*1.13*math.cos(a),cy+r*math.sin(a);z=5.5+rg.uniform(-.05,.12)-q*rg.choice((.25,.5,1.3))*(1 if math.sin(a*3+1)>-.1 else .2);l=rg.uniform(.05,.11);M=T(x,y,z)@R('Z',rg.uniform(0,360))@R('X',rg.uniform(20,110));vs=[tuple(M@Vector(v)) for v in ((0,0,0),(l*.42,l*.35,.01),(l*.3,l*.8,0),(0,l*1.25,-.012),(-l*.3,l*.8,0),(-l*.42,l*.35,.01))]
        for f in ((0,1,2,3,4,5),(5,4,3,2,1,0)): P.add([vs[i] for i in f],[(0,1,2,3,4,5)],[[(vs[i][0]*3,vs[i][1]*3) for i in f]],'folha')
    # entulho sob o rombo (em cima do patamar)
    P_=Peca()
    lj=[(7.0,5.0,.18,1.9,1.35,.26),(8.6,4.3,.16,1.3,1.0,.24),(6.0,6.0,.14,1.05,.8,.22),(8.3,6.3,.12,.8,.6,.2)]
    for i,(x,y,z,a,b,c) in enumerate(lj): pedra(P_,'concreto',x,y,z,a,b,c,100+i,22)
    monte(P_,'concreto',7.4,5.1,1.75,.34,3,28,7)
    for i in range(85):
        a=rg.uniform(0,6.28);r=abs(rg.gauss(0,1.15))+.3;s=max(.05,rg.uniform(.07,.34)*(1.3-r*.28));pedra(P_,rg.choice(['concreto','concreto','tijolo','azulejo']),7.4+r*1.15*math.cos(a),5.2+r*math.sin(a),s*.28+max(0,.24-r*.13),s,s*rg.uniform(.6,1),s*rg.uniform(.4,.8),200+i,12)
    for i in range(7): x,y=7.4+rg.uniform(-1.4,1.4),5.2+rg.uniform(-1.2,1.2);tubo(P_,'ferro',[(x,y,.1),(x+rg.uniform(-.5,.5),y+rg.uniform(-.5,.5),.5+rg.random()*.35),(x+rg.uniform(-.9,.9),y+rg.uniform(-.9,.9),.22)],.011,6,curva=.3)
    P.une(P_,T(.35,-1.45,HP))
    for i in range(30):   # cacos que rolaram escada abaixo
        k=rg.randrange(8);g=90+rg.gauss(4,14);q_=rg.uniform(.03,.11);x,y,z=pol(R0+k*DG+rg.uniform(.10,.25),g,HP*(7-k)/8)
        if S0+4<g<S1-4: pedra(P,rg.choice(['concreto','tijolo','concreto']),x,y,z+q_*.3,q_,q_*.8,q_*.7,900+i,12)
    for i in range(70):   # folhas secas
        x,y=rg.uniform(1,17),rg.uniform(.6,11.8);
        dd=math.dist((x,y),PC)
        if R0-.2<dd<R0+NS*DG+.2 or min(x-.2,17.8-x)<0: continue
        z=(HP if dd<R0 else 0)+.012;l=rg.uniform(.05,.10);M=T(x,y,z)@R('Z',rg.uniform(0,360))@R('X',rg.uniform(-9,9));vs=[tuple(M@Vector(v)) for v in ((0,0,0),(l*.4,l*.4,.012),(l*.28,l*.9,.004),(0,l*1.3,.014),(-l*.28,l*.9,.004),(-l*.4,l*.4,.012))];P.add(vs,[(0,1,2,3,4,5)],[[(v[0]*4,v[1]*4) for v in vs]],'folhaseca')
    # balcao art deco: caminho arredondado, frente voltada para -y
    RB=4.9;CB=(9.,17.2);lat=lambda sg:[(9+sg*x,y) for x,y in ((3.72,14.62),(3.74,14.3),(3.70,14.0),(3.58,13.72),(3.38,13.5),(3.10,13.40-.05))]
    base=lat(-1)+arco(*CB,RB,236,304,20)+lat(1)[::-1];B=lambda o:desloca(base,o);yb=lambda x:CB[1]-math.sqrt(RB*RB-(x-9)**2)
    def abaula(Q_): Q_.v=[(x,y+yb(x)-(CB[1]-RB),z) for x,y,z in Q_.v];P.une(Q_)
    def saia(o,z0,z1,mat):
        p=B(o);acc=0;e=ESC[mat]
        for i in range(len(p)-1): d=math.dist(p[i],p[i+1]);quad(P,mat,(*p[i],z0),(*p[i+1],z0),(*p[i+1],z1),(*p[i],z1),[(acc/e,z0/e),((acc+d)/e,z0/e),((acc+d)/e,z1/e),(acc/e,z1/e)]);acc+=d
    saia(.07,0,.14,'tampo');saia(.05,.14,.98,'marfim')
    for z in (.15,.62,.72,.82,.95): tubo(P,'latao',[(*p,z) for p in B(.045)],.011 if z>.2 else .018,6,curva=.01,seg=1)
    saia(-.03,1.0,1.045,'tampo');saia(.0,.98,1.0,'latao')
    tubo(P,'tampo',[(*p,1.0295) for p in B(-.03)],.0205,8,curva=.01,seg=1)
    q=B(-.03);w=B(.55)
    for i in range(len(q)-1): quad(P,'tampo',(*q[i],1.05),(*q[i+1],1.05),(*w[i+1],1.05),(*w[i],1.05));quad(P,'madeira',(*w[i],1.05),(*w[i+1],1.05),(*w[i+1],0),(*w[i],0))
    F_=Peca();fx_=[7.5+3*k/12 for k in range(13)]
    for k in range(12): quad(F_,'vinho',(fx_[k],12.27,.17),(fx_[k+1],12.27,.17),(fx_[k+1],12.27,.92),(fx_[k],12.27,.92))
    for a in (0,.06): tubo(F_,'latao',[(7.5-a,12.262,.16)]+[(x,12.262,.93+a*.6) for x in [7.5-a]+fx_[1:-1]+[10.5+a]]+[(10.5+a,12.262,.16)],.014,8,curva=.05)
    leque(F_,'latao',1.34,T(9,12.266,.21)@R('X',90),esp=.035);abaula(F_)
    for i in range(3,len(base)-4): p0,p1=B(.6)[i],B(.6)[i+1];P.add([(*p0,.5),(*p1,.5),(*B(1.0)[i+1],.5),(*B(1.0)[i],.5)],[(0,1,2,3)],[uvcaixa([(*p0,.5),(*p1,.5),(*B(1.0)[i+1],.5),(*B(1.0)[i],.5)],(0,1,2,3),'madeira')],'madeira')
    O_=Peca()
    # telefone de disco
    import telefone;F_=Peca();telefone.monta(F_,movel,yb);d_=yb(telefone.X0)-12.3;F_.v=[(x,y+d_,z) for x,y,z in F_.v];P.une(F_)   # inteiro: nao acompanha a curva do balcao
    # microfone do guia
    M=T(9.05,12.66,1.05);torno(O_,'latao',[(0,.03),(.02,.03),(.05,.022),(.062,.008),(.062,0)],22,M);cil(O_,'latao',.008,.02,.17,10,M);torno(O_,'latao',[(0,.33),(.022,.327),(.036,.305),(.038,.27),(.038,.215),(.03,.19),(.012,.172),(0,.17)],20,M)
    for z in (.205,.225,.245,.265,.285,.303): torno(O_,'borracha',[(.0385,z),(.041,z+.003),(.041,z+.008),(.0385,z+.011)],20,M)
    for k in range(6): a=math.pi/3*k;tubo(O_,'latao',[tuple(M@Vector((.041*math.cos(a),.041*math.sin(a),z))) for z in (.19,.31)],.003,5)
    # produtos da casa
    def prod(x,y,z,k,rz,e=1.):
        u0,v0,u1,v1,w_,h_,d_=[(0,0,.5,.375,.20,.145,.05),(.5,0,1,.375,.18,.14,.045),(0,.375,.5,.656,.22,.125,.05),(.5,.375,.84375,.875,.16,.235,.08),(0,.656,.5,.9375,.15,.08,.02)][k];w_*=e;h_*=e;d_*=e;M=T(x,y,z)@R('Z',rz);caixa(O_,['vinho','azulejo','amarelo','vermelho','chiclete'][k],-w_/2,-d_/2,0,w_/2,d_/2,h_,.002,1,M)
        vs=[tuple(M@Vector(v)) for v in ((-w_/2,-d_/2-.0008,0),(w_/2,-d_/2-.0008,0),(w_/2,-d_/2-.0008,h_),(-w_/2,-d_/2-.0008,h_))];O_.add(vs,[(0,1,2,3)],[[(u0+.004,1-v1+.004),(u1-.004,1-v1+.004),(u1-.004,1-v0-.004),(u0+.004,1-v0-.004)]],'art_caixas')
    for x,y,z,k,r_ in ((11.55,12.72,1.05,0,-12),(11.57,12.73,1.195,0,-4),(11.85,12.9,1.05,2,-38),(5.98,12.72,1.05,1,-20),(6.15,12.86,1.05,3,-8),(8.62,12.85,1.05,4,10)): prod(x,y,z,k,r_)
    # sobre o balcao
    cil(O_,'latao',.1,1.05,1.075,20,T(6.5,12.75,0),b=.008);tubo(O_,'latao',[(6.5,12.75,1.07),(6.5,12.75,1.42),(6.62,12.68,1.52),(6.74,12.6,1.5)],.011,8,curva=.08)
    torno(O_,'latao',[(.02,.13),(.09,.11),(.155,.03),(.16,0),(.15,.0),(.085,.095),(0,.11)],20,T(6.76,12.6,1.40));torno(O_,'lampada',[(.03,.07),(.04,.03),(.03,-.005),(0,-.012)],10,T(6.76,12.6,1.42));L['A'].append(((6.76,12.6+yb(6.76)-12.3,1.37),9,.03,QUE))
    caixa(O_,'madeira',8.0,12.55,1.05,8.36,12.8,1.075,.004);caixa(O_,'marfim',8.02,12.57,1.075,8.34,12.78,1.095,.003)
    Mb=T(10.05,12.55,1.05);torno(O_,'borracha',[(0,.012),(.052,.012),(.056,.008),(.056,0),(0,0)],26,Mb);torno(O_,'latao',[(0,.064),(.012,.0635),(.026,.060),(.040,.051),(.050,.038),(.0555,.024),(.058,.016),(.0565,.014),(0,.014)],32,Mb)
    Q=Peca();cil(Q,'latao',.0035,-.012,.008,10);torno(Q,'latao',[(0,.016),(.005,.0155),(.0085,.012),(.0085,.008),(.006,.006),(0,.006)],18);movel('pino',(10.05,12.55+yb(10.05)-12.3,1.116),Q)
    # validador/impressora de bilhete
    M=T(11.0,12.75,1.05);caixa(O_,'vinho',-.19,-.15,0,.19,.17,.05,.012,2,M)
    vs=[];nn=9
    for sx in (-.16,.16):
        for k in range(nn+1): a=math.pi*k/nn;vs.append((sx,-.0+.14*-math.cos(a),.2+.13*math.sin(a)))
        vs+=[(sx,.14,.05),(sx,-.14,.05)]
    N=nn+3;fs=[(i,(i+1)%N,N+(i+1)%N,N+i) for i in range(N)]+[tuple(range(N))[::-1],tuple(range(N,2*N))];fs=[f[::-1] for f in fs];vw=[tuple(M@Vector(v)) for v in vs];O_.add(vw,fs,[uvcaixa(vw,f,'vinho') for f in fs],'vinho')
    for sx in (-.165,.165): tubo(O_,'latao',[tuple(M@Vector((sx,.14*-math.cos(math.pi*k/9),.2+.13*math.sin(math.pi*k/9)))) for k in range(10)],.012,6,curva=.01,seg=1)
    caixa(O_,'latao',-.09,-.165,.11,.09,-.13,.17,.006,1,M);caixa(O_,'borracha',-.065,-.168,.132,.065,-.15,.148,0,1,M);cil(O_,'latao',.045,0,.03,14,M@T(.17,0,.2)@R('Y',90));tubo(O_,'latao',[tuple(M@Vector(v)) for v in ((.2,0,.2),(.2,-.1,.26))],.01,6);cil(O_,'marfim',.02,0,.07,10,M@T(.2,-.1,.26)@R('Y',90))
    abaula(O_);O_=None
    # escaninho atras do balcao
    W_=Peca();O_=W_
    M=T(5.98,15.72,1.55)
    for k in range(6): caixa(W_,'madeira',k*.36-.015,0,0,k*.36+.015,.27,1.1,.004,1,M)
    for k in range(5): caixa(W_,'madeira',0,0,k*.27,1.8,.27,k*.27+.025,.004,1,M)
    quad(W_,'madeira',*[tuple(M@Vector(v)) for v in ((0,.26,0),(1.8,.26,0),(1.8,.26,1.1),(0,.26,1.1))])
    for k in range(9): a,b=rg.randrange(5),rg.randrange(4);caixa(W_,'marfim',a*.36+.05,.04,b*.27+.025,a*.36+.05+rg.uniform(.1,.24),.2,b*.27+.03+rg.uniform(.01,.06),.002,1,M)
    for a,b,k in ((0,1,0),(1,2,1),(2,0,3),(3,1,2),(4,3,0),(4,2,4),(0,3,2),(2,3,1)): prod(5.98+a*.36+.18,15.84,1.58+b*.27,k,rg.uniform(-10,10),.95 if k!=3 else .9)
    # sol, murais, cornetas
    M=T(9,15.985,3.02)@R('X',90)@S(1.18,1.18,1.18);torno(W_,'latao',[(1.02,.0),(1.02,.06),(.98,.07),(.955,.05)],48,M)
    n=48;vs=[(0,0,.045)];uv=[]
    for k in range(n): a=2*math.pi*k/n;vs.append((.96*math.cos(a),.96*math.sin(a),.045))
    U=lambda v:(.5+v[0]/2.0,.5+v[1]/2.0);fs=[(0,1+k,1+(k+1)%n) for k in range(n)];W_.add(vs,fs,[[U(vs[i]) for i in f] for f in fs],'art_sol',M)
    n=36;m=12;vs=[(0,0,.29)]
    for i in range(1,m+1):
        t=i/m*math.pi/2
        for k in range(n):
            a=2*math.pi*k/n;r=.515*math.sin(t);x,y=r*math.cos(a),r*math.sin(a);z=.05+.24*math.cos(t)
            g=lambda x0,y0,sx,sy:math.exp(-((x-x0)/sx)**2-((y-y0)/sy)**2)
            z+=.075*g(0,-.0,.055,.13)+.03*(g(-.24,-.03,.11,.09)+g(.24,-.03,.11,.09))-.022*(g(-.18,.09,.09,.04)+g(.18,.09,.09,.04))-.035*g(0,-.235,.16,.035)+.02*g(0,-.33,.12,.05);vs.append((x,y,z))
    fs=[(0,1+k,1+(k+1)%n) for k in range(n)]+[(1+i*n+k,1+(i+1)*n+k,1+(i+1)*n+(k+1)%n,1+i*n+(k+1)%n) for i in range(m-1) for k in range(n)]
    W_.add(vs,fs,[[U(vs[i]) for i in f] for f in fs],'art_sol',M)
    def painel(mat,x0,x1,z0,z1,y=15.985):
        n_=14
        for k in range(n_): xa,xb=x0+(x1-x0)*k/n_,x0+(x1-x0)*(k+1)/n_;quad(W_,mat,(xa,y,z0),(xb,y,z0),(xb,y,z1),(xa,y,z1),[(k/n_,0),((k+1)/n_,0),((k+1)/n_,1),(k/n_,1)])
        xs=[x0+(x1-x0)*k/n_ for k in range(n_+1)]
        for z in (z0,z1): tubo(W_,'latao',[(x,y,z) for x in xs],.02,6,curva=.01,seg=1)
        for x in (x0,x1): tubo(W_,'latao',[(x,y,z0),(x,y,z1)],.02,6)
    painel('art_mural_cacau',2.55,5.85,1.62,3.75);painel('art_mural_choco',12.0,14.15,1.62,3.75)
    for x,s in ((6.95,-1),(11.05,1)): tubo(W_,'latao',[(x,15.98,3.35),(x,15.7,3.35),(x,15.6,3.5)],.022,8);cil(W_,'latao',.07,0,.03,14,T(x,15.98,3.35)@R('X',90));corneta(W_,x,15.5,3.58,(s*.45,-1,-.12))
    norte(W_)
    # caixa da alavanca na parede oeste
    caixa(P,'vinho',.0,9.35,1.0,.26,10.25,2.05,.045,3);caixa(P,'vinho',.25,9.43,1.08,.275,10.17,1.97,.012,2);caixa(P,'latao',.27,9.71,1.4,.295,9.89,1.72,.006,1)
    leque(P,'latao',.36,T(.277,9.8,1.77)@R('Z',90)@R('X',90),esp=.012)
    for y in (9.47,10.13):
        for z in (1.12,1.93): cil(P,'latao',.018,0,.012,10,T(.274,y,z)@R('Y',90))
    for y in (9.55,9.8,10.05):
        for z0,z1 in ((0,1.02),(2.03,TT)): tubo(P,'vinho',[(.12,y,z0),(.12,y,z1)],.055,12);torno(P,'latao',[(.06,-.04),(.07,-.04),(.07,.04),(.06,.04)],14,T(.12,y,.5 if z0==0 else 2.35))
    Q=Peca();cil(Q,'latao',.05,-.0,.07,14,T(.0,0,0)@R('Y',90));caixa(Q,'latao',.04,-.022,-.32,.07,.022,.02,.008,1);cil(Q,'marfim',.034,-.13,.13,14,T(.075,0,-.32)@R('X',90),b=.018);movel('alavanca',(.292,9.8,1.56),Q)
    # catracas e guarda-corpo
    def catraca(x,y):
        caixa(P,'latao',x-.2,y-.14,0,x+.2,y+.14,.06,.01);caixa(P,'latao',x-.17,y-.115,.06,x+.17,y+.115,.98,.04,3);caixa(P,'vinho',x-.178,y-.05,.15,x-.165,y+.05,.75,.004)
        caixa(P,'latao',x-.08,y-.122,.86,x+.08,y-.11,.93,.004);torno(P,'latao',[(0,.06),(.05,.05),(.06,0),(.06,-.02)],16,T(x,y-.115,.88)@R('X',90))
        Q=Peca();cil(Q,'latao',.038,-.02,.06,14,R('X',90))
        for k in range(3): tubo(Q,'latao',[tuple(R('Y',120*k)@Vector((.0,-.05,0))),tuple(R('Y',120*k)@Vector((.0,-.09,.03))),tuple(R('Y',120*k)@Vector((0,-.55,.32)))],.016,8,curva=.03)
        return Q
    movel('catraca1',(15.4,9.02,.88),catraca(15.4,9.02));movel('catraca2',(15.4,7.95,.88),catraca(15.4,7.95))
    for y0,y1 in ((0.0,6.9),(9.2,13.4)): grade(P,'latao',15.4,y0 if y0 else 3.2,15.4,y1,0,1.02,1.1)
    grade(P,'latao',15.4,3.2,17.9,3.2,0,1.02,1.2)
    # porta dos visitantes, atras de quem cai: folhas vinho, grade sanfonada fechada, corrente e cadeado
    for q_ in (((a0,0),(a0,-.5)),((a1,-.5),(a1,0))): quad(P,'azulvinho',(*q_[0],HP),(*q_[1],HP),(*q_[1],z1),(*q_[0],z1))
    quad(P,'azulvinho',(a0,0,z1),(a1,0,z1),(a1,-.5,z1),(a0,-.5,z1));quad(P,'tampo',(a0,-.5,HP),(a1,-.5,HP),(a1,0,HP),(a0,0,HP));quad(P,'borracha',(a1,-.52,HP),(a0,-.52,HP),(a0,-.52,z1),(a1,-.52,z1))
    for k in range(2):
        x=a0+.02+k*1.39
        for b_ in ((x,HP+.01,x+1.37,HP+.34),(x,HP+1.0,x+1.37,HP+1.16),(x,z1-.18,x+1.37,z1-.02),(x,HP,x+.15,z1-.02),(x+1.22,HP,x+1.37,z1-.02)): caixa(P,'vinho',b_[0],-.46,b_[1],b_[2],-.40,b_[3],.008)
        caixa(P,'vinho',x+.14,-.445,HP+.33,x+1.23,-.42,HP+1.01,.01);caixa(P,'vinho',x+.28,-.425,HP+.45,x+1.09,-.405,HP+.89,.012)
        quad(P,'petroleo',(x+1.23,-.435,HP+1.15),(x+.14,-.435,HP+1.15),(x+.14,-.435,z1-.17),(x+1.23,-.435,z1-.17))
        for q_ in (1,2): caixa(P,'vinho',x+.14+q_*.363-.015,-.45,HP+1.15,x+.14+q_*.363+.015,-.41,z1-.17,.004);zz=HP+1.16+q_*.455;caixa(P,'vinho',x+.14,-.45,zz-.015,x+1.23,-.41,zz+.015,.004)
        xm=x+(1.295 if k==0 else .075);caixa(P,'latao',xm-.04,-.40,HP+.85,xm+.04,-.385,HP+1.35,.006);tubo(P,'latao',[(xm,-.39,HP+.92),(xm,-.33,HP+.95),(xm,-.33,HP+1.25),(xm,-.39,HP+1.28)],.013,8,curva=.04)
    nv=15;dx=(a1-a0-.08)/nv
    for k in range(nv+1): x=a0+.04+k*dx;caixa(P,'latao',x-.014,-.175,HP+.03,x+.014,-.145,z1-.06,.003)
    for k in range(nv):
        x=a0+.04+k*dx
        for q_ in range(8):
            z=HP+.08+q_*.315;za,zb=(z,z+.30) if (k+q_)%2 else (z+.30,z);yy=-.135 if (k+q_)%2 else -.185;tubo(P,'latao',[(x,yy,za),(x+dx,yy,zb)],.011,5,tampa=False)
    for z in (HP+.012,z1-.03): caixa(P,'latao',a0,-.20,z-.012,a1,-.12,z+.02,.004)
    xc=(a0+a1)/2
    for k in range(13): torno(P,'ferro',[(.019,0),(.0225,.0035),(.026,0),(.0225,-.0035),(.019,0)],8,T(xc-.21+k*.035,-.105+.014*math.sin(k),HP+1.12-.055*math.sin(math.pi*k/12))@R('Z',20*k)@R('X',90 if k%2 else 25)@S(1.25,.8,1))
    caixa(P,'latao',xc-.04,-.125,HP+.93,xc+.04,-.09,HP+1.01,.008,2);tubo(P,'ferro',[(xc-.024,-.107,HP+1.0),(xc-.024,-.107,HP+1.06),(xc+.024,-.107,HP+1.06),(xc+.024,-.107,HP+1.0)],.007,8,curva=.022)
    for x0,x1,y_ in ((a0-.16,a0,.06),(a1,a1+.16,.06)): caixa(P,'azulvinho',x0,-.02,HP,x1,y_,z1+.16,.03,2)
    caixa(P,'azulvinho',a0-.16,-.02,z1,a1+.16,.06,z1+.16,.03,2);quad(P,'art_placa_entrada',(a1-.3,.03,z1+.19),(a0+.3,.03,z1+.19),(a0+.3,.03,z1+.19+.55),(a1-.3,.03,z1+.19+.55),[(0,0),(1,0),(1,1),(0,1)]);caixa(P,'latao',a0+.27,.0,z1+.17,a1-.27,.025,z1+.76,.01)
    # cartazes da epoca (do pacote D) em moldura
    def cartaz(mat,x,z,w=.95):
        h=w*1.3;quad(P,mat,(x+w/2,.022,z),(x-w/2,.022,z),(x-w/2,.022,z+h),(x+w/2,.022,z+h),[(0,0),(1,0),(1,1),(0,1)])
        for b_ in ((x-w/2-.05,z-.05,x+w/2+.05,z),(x-w/2-.05,z+h,x+w/2+.05,z+h+.05),(x-w/2-.05,z,x-w/2,z+h),(x+w/2,z,x+w/2+.05,z+h)): caixa(P,'madeira',b_[0],.0,b_[1],b_[2],.045,b_[3],.008)
    cartaz('art_cartaz_menta',4.9,HP+.95);cartaz('art_cartaz_cafe',11.6,HP+.95)
    w=.95;h=w*1.3;y=7.85;z=1.72;quad(P,'art_cartaz_caramelo',(.022,y-w/2,z),(.022,y+w/2,z),(.022,y+w/2,z+h),(.022,y-w/2,z+h),[(0,0),(1,0),(1,1),(0,1)])
    for b_ in ((y-w/2-.05,z-.05,y+w/2+.05,z),(y-w/2-.05,z+h,y+w/2+.05,z+h+.05),(y-w/2-.05,z,y-w/2,z+h),(y+w/2,z,y+w/2+.05,z+h)): caixa(P,'madeira',.0,b_[0],b_[1],.045,b_[2],b_[3],.008)
    # bancos, lixeiras, estante, malas
    P_=Peca()
    for x in (2.2,): 
        for k in range(5): caixa(P_,'madeira',1.2,1.2+k*.1,.44,3.4,1.28+k*.1,.475,.006)
        for k in range(3): caixa(P_,'madeira',1.2,1.06,.58+k*.12,3.4,1.09,.67+k*.12,.006)
        for xx in (1.4,3.2): tubo(P_,'ferro',[(xx,1.1,0),(xx,1.07,.95)],.02,8);tubo(P_,'ferro',[(xx,1.65,0),(xx,1.65,.44),(xx,1.1,.44)],.02,8)
    P.une(P_,T(.37,4.6,0)@R('Z',-90)@T(-2.3,-1.375,0))
    for x,y in ((4.5,13.6),(13.5,13.6)): torno(P,'vinho',[(0,.02),(.2,.0),(.23,.04),(.26,.72),(.28,.74),(.28,.77),(.24,.77),(.22,.1),(0,.09)],20,T(x,y,0))
    # tubulacao no teto ate o corredor
    trilha=[(1.0,10.0),(2.4,10.3),(4.2,11.0),(6.4,11.55),(9,11.7),(11.4,11.3),(13.6,10.2),(15.4,9.2),(17,8.75),(18.25,8.7)]
    cat=[];n_=8
    for i in range(len(trilha)-1):
        p0,p1,p2,p3=(trilha[min(max(q_,0),len(trilha)-1)] for q_ in (i-1,i,i+1,i+2))
        for k in range(n_): u=k/n_;cat.append(tuple(.5*(2*p1[c]+(p2[c]-p0[c])*u+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*u*u+(3*p1[c]-p0[c]-3*p2[c]+p3[c])*u**3) for c in (0,1)))
    cat.append(trilha[-1])
    for k,(r,m) in enumerate(((.05,'vinho'),(.035,'latao'),(.06,'vinho'),(.03,'ferro'),(.045,'petroleo'))): tubo(P,m,[(.12,9.55+k*.12,4.9),(.5,9.7+k*.13,4.78)]+[(*p,4.78) for p in desloca(cat,.3-k*.15)],r,10,curva=.05,seg=1)
    a,b=desloca(cat,-.5),desloca(cat,-.95)
    for i in range(len(cat)-1): quad(P,'xadrez',(*b[i],4.66),(*a[i],4.66),(*a[i+1],4.66),(*b[i+1],4.66)) if 0 else quad(P,'xadrez',(*a[i],4.66),(*b[i],4.66),(*b[i+1],4.66),(*a[i+1],4.66))
    for q_ in (a,b): tubo(P,'ferro',[(*p,4.68) for p in q_],.018,6,curva=.01,seg=1)
    for k in range(5): tubo(P,'borracha',[(*p,4.70+.012*((i//5+k)%2)) for i,p in enumerate(desloca(cat,-.56-k*.07))],.016,6,curva=.01,seg=1)
    for i in range(4,len(cat),9):
        p,q_=desloca(cat,.42)[i],desloca(cat,-1.0)[i];tubo(P,'ferro',[(*p,TT),(*p,4.64),(*q_,4.64),(*q_,TT)],.014,6,curva=.03)
    # luzes
    for x,y,w_ in ((13.6,11.6,60),(4.4,9.6,46),(9.0,10.6,44)): luminaria(P,P,x,y,4.4,None,1.25);tubo(P,'ferro',[(x,y,4.6),(x,y,TT)],.014,6);L['A'].append(((x,y,4.1),w_,.07,AMB))
    for x,y,nx,ny,z,w_ in ((3.26,13.18,.707,-.707,2.5,20),(14.74,13.18,-.707,-.707,2.5,22),(.0,4.2,1,0,2.45,20),(18,4.4,-1,0,2.45,22),(6.2,.0,0,1,3.35,18),(10.4,.0,0,1,3.35,18),(17.1,12.72,-.707,-.707,2.5,16)): luminaria(P,P,x,y,z,(nx,ny),1.15);L['A'].append(((x+nx*.27,y+ny*.27,z-.02),w_,.05,AMB))
    # moldura do vao em azulejo
    for y in (6.5,9.5): caixa(P,'azulvinho',17.86,y-.16,0,18.3,y+.16,3.16,.05,3)
    caixa(P,'azulvinho',17.861,6.34,2.98,18.299,9.66,3.3,.05,3)
    for yc,sg in ((6.5,1),(9.5,-1)):   # cantos do arco
        r_=.75;n_=8;A_=[(yc+sg*(r_-r_*math.cos(math.pi/2*k/n_)),3.0-r_+r_*math.sin(math.pi/2*k/n_)) for k in range(n_+1)]
        for k in range(n_):
            (ya,za),(yb,zb)=A_[k],A_[k+1]
            for x_,inv in ((17.87,0),(18.29,1)):
                f=[(x_,yc,3.0),(x_,ya,za),(x_,yb,zb)];f=f if (sg>0)==(inv==1) else f[::-1];P.add(f,[(0,1,2)],[uvcaixa(f,(0,1,2),'azulvinho')],'azulvinho')
            q_=[(17.87,ya,za),(18.29,ya,za),(18.29,yb,zb),(17.87,yb,zb)];q_=q_ if sg<0 else q_[::-1];quad(P,'azulvinho',*q_)
    painelplaca=lambda mat,a,b,c,d:quad(P,mat,a,b,c,d,[(0,0),(1,0),(1,1),(0,1)])
    painelplaca('art_placa_cacau',(17.85,8.85,3.36),(17.85,7.15,3.36),(17.85,7.15,3.95),(17.85,8.85,3.95))
    # ------------------------------------------------ CORREDOR x18..26
    fx=[(0,.32,'azulvinho'),(.32,1.6,'azulejo'),(1.6,1.82,'azulvinho'),(1.82,3.0,'reboco')]
    parede(P,[(18.3,6.5),(26,6.5)][::1],fx,[(1.1,2.3,0,2.3)]);parede(P,[(26,9.5),(18.3,9.5)],fx,[(2.4,3.55,0,2.3)])   # vaos da torrefacao e da caldeira
    for i in range(7):
        a,b=max(ys[i],6.5),min(ys[i+1],9.5)
        if b>a:
            for k in range(4): quad(P,mt[i],(18+k*2,a,0),(20+k*2,a,0),(20+k*2,b,0),(18+k*2,b,0))
    for k in range(4): quad(P,'concreto',(18+k*2,9.5,3),(20+k*2,9.5,3),(20+k*2,6.5,3),(18+k*2,6.5,3))
    for k,(r,m) in enumerate(((.06,'vinho'),(.04,'latao'),(.07,'vinho'),(.04,'petroleo'))): tubo(P,m,[(18.3,8.6+k*.17,3.0),(18.3,8.6+k*.17,2.84),(25.55,8.6+k*.17,2.84),(25.55,8.6+k*.17,3.0)],r,10,curva=.07)
    for x in (20.5,23.6): luminaria(P,P,x,7.4,2.82);L['A'].append(((x,7.4,2.58),22,.06,AMB))
    for i,(mat,x) in enumerate((('art_cartaz29',19.6),('art_retrato',21.9),('art_mapa',24.2))):
        w=.42 if i!=2 else .5;y=9.485;quad(P,mat,(x-w,y,1.2),(x+w,y,1.2),(x+w,y,1.2+2*w*1.38),(x-w,y,1.2+2*w*1.38),[(0,0),(1,0),(1,1),(0,1)])
        for a,b in (((x-w,1.2),(x+w,1.2)),((x+w,1.2),(x+w,1.2+2.76*w)),((x+w,1.2+2.76*w),(x-w,1.2+2.76*w)),((x-w,1.2+2.76*w),(x-w,1.2))): tubo(P,'madeira',[(a[0],y,a[1]),(b[0],y,b[1])],.024,6)
    # portal da porta de aco, arco no meio e canto redondo: o corredor nao pode ser uma caixa
    portal(P,25.58,25.895,-1);luminaria(P,P,25.53,8.0,2.52,(-1,0),.8);caixa(P,'latao',25.50,7.90,2.66,25.545,8.10,2.72,.01);L['A'].append(((25.22,8.0,2.56),9,.05,AMB))
    for yc,zc,r,s_,xs in ((9.12,2.62,.38,1,((18.3,25.6),)),(6.60,2.90,.10,-1,((18.3,25.6),))):
        n_=7
        for xa,xb in xs:
            m_=int((xb-xa)/.9)
            for i in range(m_):
                u,v=xa+(xb-xa)*i/m_,xa+(xb-xa)*(i+1)/m_
                for k in range(n_):
                    a0_,a1_=math.pi/2*k/n_,math.pi/2*(k+1)/n_;p=(yc+s_*r*math.cos(a0_),zc+r*math.sin(a0_));q=(yc+s_*r*math.cos(a1_),zc+r*math.sin(a1_))
                    g=[(u,*p),(v,*p),(v,*q),(u,*q)];quad(P,'reboco',*(g if s_<0 else g[::-1]))
    for xr in (21.18,):   # costela de chapa: pilar, canto redondo e viga, com luva em cada cano que atravessa
        for y,s_ in ((6.5,1),(9.5,-1)):
            a,b=sorted((y,y+s_*.11));caixa(P,'azulvinho',xr-.13,a,0,xr+.13,b,2.5,.03,3);a,b=sorted((y,y+s_*.13));caixa(P,'ferro',xr-.085,a,0,xr+.085,b,2.72,.01,2)
            for k in range(8): cil(P,'latao',.012,0,.01,8,T(xr+(.055 if k%2 else -.055),y+s_*.13,.35+k*.27)@R('X',-90*s_),b=.004)
            r=.45;n_=9;A=[(y+s_*(.13+r-r*math.cos(math.pi/2*k/n_)),2.68-r+r*math.sin(math.pi/2*k/n_)) for k in range(n_+1)]
            for k in range(n_):
                (p,q),(u,v)=A[k],A[k+1]
                for x_,inv in ((xr-.07,0),(xr+.07,1)):
                    f=[(x_,y+s_*.06,2.74),(x_,p,q),(x_,u,v)];f=f if (s_>0)==(inv==1) else f[::-1];P.add(f,[(0,1,2)],[uvcaixa(f,(0,1,2),'ferro')],'ferro')
                g=[(xr-.085,p,q),(xr+.085,p,q),(xr+.085,u,v),(xr-.085,u,v)];quad(P,'ferro',*(g if s_<0 else g[::-1]))
        caixa(P,'ferro',xr-.085,6.5,2.68,xr+.085,9.5,2.74,.008);caixa(P,'ferro',xr-.035,6.5,2.73,xr+.035,9.5,3.0,.006)
        for k,r in enumerate((.06,.04,.07,.04)): torno(P,'ferro',[(r,-.06),(r+.03,-.06),(r+.03,.06),(r,.06)],14,T(xr,8.6+k*.17,2.84)@R('Y',90))
        torno(P,'ferro',[(.045,-.06),(.07,-.06),(.07,.06),(.045,.06)],14,T(xr,6.66,2.915)@R('Y',90))
    # carrinho de bandejas
    for z in (.15,.5,.85,1.2,1.55): caixa(P,'ferro',22.3,6.6,z,23.1,7.05,z+.02,.004)
    for x in (22.32,23.08):
        for y in (6.62,7.03): cil(P,'ferro',.013,.06,1.62,6,T(x,y,0));torno(P,'borracha',[(0,-.012),(.045,-.012),(.045,.012),(0,.012)],10,T(x,y,.045)@R('X',90))
    for i in range(14): caixa(P,rg.choice(['vinho','marfim','madeira']),0,0,0,.17,.1,.05,.004,1,T(22.38+rg.random()*.5,6.65+rg.random()*.22,.17+.35*rg.randrange(4))@R('Z',rg.uniform(-12,12)))
    O['A']=(P,(0,0,0))
    # ================================================ PENEIRA x26..56 y0..16 h8
    P=Peca();X=26
    fx=[(0,.35,'azulvinho'),(.35,2.35,'azulejo'),(2.35,3.0,'azulvinho'),(3.0,8,'reboco')]
    J=[(3+k*4.4,3+k*4.4+3.4,3.5,6.9) for k in range(6)]   # janelas na parede norte
    parede(P,[(56,16),(26,16)],fx,[(30-b,30-a,c,d) for a,b,c,d in J]);parede(P,[(26,0),(56,0)],fx)
    portal(P,26.0,26.24,1)
    parede(P,[(26,16),(26,0)],fx,[(6.5,9.5,0,3.0)]);parede(P,[(56,0),(56,16)],fx,[(6.5,9.5,0,3.0),(10.2,13.4,.9,2.3)])
    for z in (2.35,3.0): 
        for a,b in (((56,15.98),(26,15.98)),((26,.02),(56,.02)))+((((26.02,16),(26.02,9.66)),((26.02,6.34),(26.02,0)),((55.98,0),(55.98,6.34)),((55.98,9.66),(55.98,16))) if z<2.9 else (((26.02,16),(26.02,0)),((55.98,0),(55.98,16)))): tubo(P,'latao',[(*a,z),(*b,z)],.016,6)
    for k in range(5): leque(P,'latao',.62,T(28.6+k*6.2,15.985,2.46)@R('X',90),esp=.03);leque(P,'latao',.62,T(28.6+k*6.2,.015,2.46)@R('Z',180)@R('X',90),esp=.03)
    for i in range(15):
        for j in range(8): quad(P,'terrazzo',(26+i*2,j*2,0),(28+i*2,j*2,0),(28+i*2,j*2+2,0),(26+i*2,j*2+2,0))
    for i in range(10):
        for j in range(5): quad(P,'concreto',(26+i*3,j*3.2+3.2,8),(29+i*3,j*3.2+3.2,8),(29+i*3,j*3.2,8),(26+i*3,j*3.2,8))
    for x in (31,36,46,51): caixa(P,'concreto',x-.2,0,7.45,x+.2,16,8,.03,1,None,('z+',))
    for a,b,c,d in J:   # caixilhos
        x0,x1=X+a,X+b;quad(P,'vidro',(x0,16.12,c),(x1,16.12,c),(x1,16.12,d),(x0,16.12,d))
        for k in range(6): xx=x0+(x1-x0)*k/5;caixa(P,'petroleo',xx-.025,16.02,c,xx+.025,16.1,d,.004)
        for k in range(6): zz=c+(d-c)*k/5;caixa(P,'petroleo',x0,16.02,zz-.022,x1,16.1,zz+.022,.004)
        for q in (((x0,16),(x0,16.14)),((x1,16.14),(x1,16))): quad(P,'reboco',(*q[1],c),(*q[0],c),(*q[0],d),(*q[1],d))
        quad(P,'reboco',(x0,16,c),(x1,16,c),(x1,16.14,c),(x0,16.14,c));quad(P,'reboco',(x0,16.14,d),(x1,16.14,d),(x1,16,d),(x0,16,d))
    # tanque suspenso (eixo y) sobre plataforma
    tx=41;M=T(tx,8,6.15)@R('X',90);torno(P,'petroleo',[(0,-6.1),(.5,-6.05),(.95,-5.85),(1.22,-5.5),(1.3,-5.1),(1.3,5.1),(1.22,5.5),(.95,5.85),(.5,6.05),(0,6.1)],28,M)
    for k in (-5.1,-2.55,0,2.55,5.1):
        torno(P,'ferro',[(1.29,k-.05),(1.335,k-.05),(1.335,k+.05),(1.29,k+.05)],28,M)
        for q in range(20): a=q*math.pi/10;cil(P,'ferro',.018,1.33,1.35,6,T(tx,8+k,6.15)@R('Y',math.degrees(a)))
    for k in (-4,0,4): caixa(P,'ferro',tx-1.1,8+k-.1,4.6,tx+1.1,8+k+.1,5.0,.02)
    caixa(P,'xadrez',39.2,1.6,4.52,42.8,14.4,4.6,.01)
    for x in (39.2,42.8): caixa(P,'ferro',x-.09,1.6,4.3,x+.09,14.4,4.62,.015);grade(P,'latao',x,1.6,x,14.4,4.6,1.0,1.6)
    for y in (1.6,14.4): caixa(P,'ferro',39.2,y-.08,4.3,42.8,y+.08,4.62,.015);grade(P,'latao',39.2,y,42.8,y,4.6,1.0,1.8)
    for y in (3.2,6.0,10.0,12.8): caixa(P,'ferro',39.2,y-.06,4.32,42.8,y+.06,4.52,.01)
    for x in (39.4,42.6):
        for y in (2.2,13.8):
            caixa(P,'concreto',x-.24,y-.24,0,x+.24,y+.24,.18,.03);caixa(P,'vinho',x-.17,y-.17,.18,x+.17,y+.17,1.3,.02);caixa(P,'ferro',x-.15,y-.15,1.3,x+.15,y+.15,4.32,.02)
            for z in (.24,1.26,2.3,3.3):
                caixa(P,'ferro',x-.18,y-.18,z-.03,x+.18,y+.18,z+.03,.008)
            sy=1 if y<8 else -1;bx=39.2 if x<41 else 42.8;tubo(P,'ferro',[(x,y+sy*.1,3.3),(bx,y+sy*1.05,4.34)],.06,6);sx=1 if x<41 else -1;tubo(P,'ferro',[(x+sx*.1,y,3.3),(x+sx*.9,1.62 if y<8 else 14.38,4.34)],.06,6)
    # bocal do chuveiro e ralo
    # cabeca: gola presa no fundo do tanque, campana, prato fundo com anel de tubo, oito bracos e bicos de verdade
    M=T(tx,8,0);torno(P,'ferro',[(.34,4.56),(.34,4.50),(.30,4.48),(.30,4.30),(.36,4.26),(.62,4.14),(.90,3.98),(1.06,3.90),(1.10,3.86),(1.10,3.70),(1.06,3.66),(1.00,3.66),(.985,3.70),(.985,3.76)],40,M)
    torno(P,'ferro',[(.50,4.585),(.50,4.50),(.34,4.50)],32,M)
    for k in range(10): a=k*math.pi/5;cil(P,'latao',.024,4.465,4.505,6,M@T(.42*math.cos(a),.42*math.sin(a),0),b=.005)
    torno(P,'xadrez',[(.99,3.758),(0,3.758)],40,M)                                        # fundo do prato, recuado
    torno(P,'petroleo',[(.17,3.765),(.20,3.72),(.20,3.60),(.16,3.55),(.06,3.53),(0,3.53)],24,M)   # cubo que distribui
    for q in range(2):                                                                    # dois aneis de cano
        R_=(.48,.84)[q];n_=40;tubo(P,'latao',[(tx+R_*math.cos(2*math.pi*k/n_),8+R_*math.sin(2*math.pi*k/n_),3.66) for k in range(n_+1)],(.034,.040)[q],10,curva=.01,seg=1)
    for k in range(8):
        a=k*math.pi/4+.2;c,s=math.cos(a),math.sin(a);tubo(P,'latao',[(tx+.19*c,8+.19*s,3.66),(tx+.84*c,8+.84*s,3.66)],.026,10)
        for r in (.19,.84): cil(P,'latao',.040,-.022,.022,12,T(tx+r*c,8+r*s,3.66)@R('Z',math.degrees(a))@R('Y',90),b=.006)
        caixa(P,'ferro',-.012,-.05,3.69,.012,.05,3.762,.004,1,M@T(.66*c,.66*s,0)@R('Z',math.degrees(a)))   # presilha do braco
    for R_,nb in ((.48,10),(.84,18)):                                                     # bicos: corpo sextavado, rosca e boca furada
        for k in range(nb):
            a=2*math.pi*k/nb+.1;B_=M@T(R_*math.cos(a),R_*math.sin(a),0);cil(P,'ferro',.030,3.600,3.636,6,B_,b=.003);torno(P,'latao',[(.022,3.602),(.022,3.580),(.040,3.545),(.043,3.532),(.036,3.530),(.016,3.556),(0,3.558)],14,B_)
    for k in range(20): a=k*math.pi/10;cil(P,'latao',.020,-.008,.014,6,M@T(1.10*math.cos(a),1.10*math.sin(a),3.78)@R('Z',math.degrees(a))@R('Y',90),b=.004)
    # quatro tirantes ate as vigas da laje
    for sx in (-1,1):
        for sy in (-1,1): cil(P,'ferro',.016,3.90,4.53,8,M@T(.74*sx,.74*sy,0));cil(P,'latao',.034,4.50,4.522,6,M@T(.74*sx,.74*sy,0),b=.004)
    n=48
    for k in range(n):   # anel amarelo tracejado
        if k%4==3: continue
        a,b=2*math.pi*k/n,2*math.pi*(k+1)/n;c=lambda r,t:(tx+r*math.cos(t),8+r*math.sin(t),.004);quad(P,'amarelo',c(2.6,a),c(2.75,a),c(2.75,b),c(2.6,b))
    torno(P,'ferro',[(1.52,.004),(1.5,.018),(1.36,.018),(1.34,.004)],40,M);torno(P,'borracha',[(1.35,.003),(0,.003)],32,M)
    for k in range(36): a=k*math.pi/18;c,s=math.cos(a),math.sin(a);Mk=M@R('Z',k*10);caixa(P,'ferro',.32,-.018,.004,1.35,.018,.017,.003,1,Mk,('z-',))
    for r in (.32,.66,1.0): torno(P,'ferro',[(r-.02,.004),(r-.02,.018),(r+.02,.018),(r+.02,.004)],36,M)
    # passarela leste z=3
    cz=3.0;caixa(P,'xadrez',49.9,0.02,cz-.08,52.1,15.98,cz,.008)
    for x in (49.9,52.1): caixa(P,'ferro',x-.05,.02,cz-.28,x+.05,15.98,cz-.0,.01)
    for y in (3.4,8.0,12.6): caixa(P,'ferro',49.95,y-.05,cz-.2,52.05,y+.05,cz-.08,.008)
    for x in (50.0,52.0):
        for y in (2.6,5.6,10.4,13.6): caixa(P,'ferro',x-.08,y-.08,0,x+.08,y+.08,cz-.1,.012);caixa(P,'vinho',x-.1,y-.1,0,x+.1,y+.1,.9,.012)
    grade(P,'latao',49.9,2.1,49.9,15.9,cz,1.05,1.5);grade(P,'latao',52.1,.1,52.1,15.9,cz,1.05,1.5)
    for y0,y1 in ((3.2,6.6),(9.4,12.8)): caixa(P,'vinho',49.86,y0,cz+.18,49.89,y1,cz+.88,.008);leque(P,'latao',.7,T(49.855,(y0+y1)/2,cz+.3)@R('Z',-90)@R('X',90),esp=.02)
    # escada ate a passarela: 17 degraus
    n=17;x0,x1=44.9,49.9
    for k in range(n): x=x0+(x1-x0)*k/n;z=cz*(k+1)/n;caixa(P,'xadrez',x,.35,z-.04,x+.33,1.75,z,.006)
    for y in (.32,1.78):
        a=(x0-.05,y,0.05);b=(x1,y,cz-.05);vs=[(a[0],y-.03,0),(a[0]+.3,y-.03,0),(b[0],y-.03,cz-.22),(b[0],y-.03,cz+.02),(a[0],y+.03,0),(a[0]+.3,y+.03,0),(b[0],y+.03,cz-.22),(b[0],y+.03,cz+.02)];fs=[(0,1,2,3),(7,6,5,4),(3,2,6,7),(0,3,7,4),(1,5,6,2)];P.add(vs,fs,[uvcaixa(vs,f,'ferro') for f in fs],'ferro')
        tubo(P,'latao',[(x0,y,0),(x0,y,1.0),(x1,y,cz+1.05),(x1,y,cz-.02)],.022,8,curva=.06);tubo(P,'latao',[(x0,y,.55),(x1,y,cz+.58)],.014,6)
        for k in (4,8,12): x=x0+(x1-x0)*k/n;z=cz*k/n;cil(P,'latao',.018,z,z+1.03,8,T(x,y,0))
    # tubo azul: registro inferior -> teto -> tanque -> registro superior
    ty,vx=15.55,32.0
    tubo(P,'turquesa',[(vx,ty,-.02),(vx,ty,3.25),(vx+.5,ty,3.25),(vx+.5,ty,7.1),(39.9,ty,7.1),(41,14.2,7.1),(41,13.2,6.9),(41,12.6,6.6)],.15,16,curva=.4,seg=6)
    for z in (.5,1.55,2.6): flange(P,'turquesa',(vx,ty,z),(0,0,1),.23,.07,8)
    for z in (4.2,6.2): torno(P,'ferro',[(.16,-.05),(.185,-.05),(.185,.05),(.16,.05)],16,T(vx+.5,ty,z))
    for x in (35,38): torno(P,'ferro',[(.16,-.05),(.185,-.05),(.185,.05),(.16,.05)],16,T(x,ty,7.1)@R('Y',90))
    tubo(P,'vermelho',[(vx,ty,1.25),(vx,ty-.33,1.25)],.09,14);flange(P,'vermelho',(vx,ty-.2,1.25),(0,1,0),.2,.05,8);cil(P,'latao',.03,0,.2,10,T(vx,ty-.3,1.25)@R('X',90))
    tubo(P,'turquesa',[(41,3.2,7.1),(41,2.2,7.1),(43.5,.45,7.1),(50.8,.45,7.1),(51.3,.45,6.6),(51.3,.45,3.6),(51.3,2.2,3.45),(51.3,8.0,3.45),(51.3,14.6,3.45),(51.3,15.6,3.45),(51.3,15.6,.0)],.13,14,curva=.4,seg=5)
    for y in (7.3,8.7): flange(P,'turquesa',(51.3,y,3.45),(0,1,0),.2,.07,8)
    for y in (2.6,5.0,10.6,13.2): caixa(P,'ferro',51.25,y-.04,cz,51.35,y+.04,3.33,.006);caixa(P,'ferro',51.17,y-.07,cz,51.43,y+.07,cz+.012,.003);torno(P,'ferro',[(.13,-.03),(.15,-.03),(.15,.03),(.13,.03)],18,T(51.3,y,3.45)@R('X',90))
    for y_ in (2.72,13.28): torno(P,'ferro',[(.15,-.06),(.25,-.06),(.25,.05),(.15,.05)],20,T(41,y_,6.97 if y_>8 else 7.1)@R('X',90))
    torno(P,'vermelho',[(.0,-.2),(.15,-.17),(.19,0),(.15,.17),(.09,.24),(.07,.34),(.03,.36),(.03,.5)],16,T(51.3,8,3.5));
    def volante(r=.3):
        Q=Peca();n=28;m=10;vs=[];fs=[];uv=[]
        for i in range(n):
            a=2*math.pi*i/n
            for j in range(m): b=2*math.pi*j/m;q=r+.03*math.cos(b);vs.append((q*math.cos(a),q*math.sin(a),.026*math.sin(b)))
        for i in range(n):
            for j in range(m): f=(i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m);fs.append(f);uv.append([((i+(k in(1,2)))/n*2,(j+(k>1))/m*.2) for k in range(4)])
        Q.add(vs,fs,uv,'vermelho');cil(Q,'vermelho',.065,-.05,.035,16,b=.012);cil(Q,'latao',.03,.03,.06,6)
        for k in range(5): a=k*math.pi*.4;tubo(Q,'vermelho',[(.05*math.cos(a),.05*math.sin(a),-.02),(r*.55*math.cos(a),r*.55*math.sin(a),-.03),((r-.01)*math.cos(a),(r-.01)*math.sin(a),0)],.02,8,curva=.08,seg=3)
        return Q
    Q=Peca();Q.une(volante(.3),R('X',90));movel('volante1',(vx,ty-.52,1.25),Q);movel('volante2',(51.3,8,4.02),volante(.27))
    # manometro e placa ao lado do registro
    cil(P,'latao',.14,0,.06,24,T(vx,ty-.14,2.05)@R('X',90),b=.012);quad(P,'art_manometro',(vx-.115,ty-.205,1.935),(vx+.115,ty-.205,1.935),(vx+.115,ty-.205,2.165),(vx-.115,ty-.205,2.165),[(0,0),(1,0),(1,1),(0,1)])
    # caixa da campainha
    caixa(P,'vinho',32.95,15.86,1.15,33.35,16,1.6,.02,2);cil(P,'latao',.075,0,.03,18,T(33.15,15.86,1.32)@R('X',90),b=.006);quad(P,'art_placa_campainha',(32.98,15.855,1.44),(33.32,15.855,1.44),(33.32,15.855,1.57),(32.98,15.855,1.57),[(0,0),(1,0),(1,1),(0,1)])
    Q=Peca();cil(Q,'vermelho',.05,0,.045,18,R('X',90),b=.012);movel('botao',(33.15,15.83,1.32),Q)
    tubo(P,'latao',[(33.15,15.93,1.6),(33.15,15.93,7.5),(37.9,15.93,7.5),(37.9,15.93,4.21),(39.3,15.93,4.21),(39.3,9.0,4.21),(39.93,9.0,4.21)],.014,6,curva=.2)
    Q=Peca();torno(Q,'latao',[(0,.17),(.05,.17),(.11,.12),(.15,.03),(.18,-.02),(.175,-.03),(.13,.02),(0,.12)],22);cil(Q,'ferro',.02,-.03,.16,8);movel('sino',(40.0,9.0,3.95),Q);caixa(P,'ferro',39.92,8.92,4.1,40.08,9.08,4.32,.01)
    # funis de cacau
    def funil(x,y,s=1.):
        zt=1.75*s;h=.95*s
        for sx in (-1,1):
            for sy in (-1,1): caixa(P,'vinho',x+sx*h-.05,y+sy*h*.8-.05,0,x+sx*h+.05,y+sy*h*.8+.05,zt,.01)
        t=[(x-h-.05,y-h*.8-.05),(x+h+.05,y-h*.8-.05),(x+h+.05,y+h*.8+.05),(x-h-.05,y+h*.8+.05)];b=[(x-.22,y-.2),(x+.22,y-.2),(x+.22,y+.2),(x-.22,y+.2)];zm=zt-.55*s;zb=.55*s
        for i in range(4):
            j=(i+1)%4;quad(P,'vinho',(*t[i],zm),(*t[j],zm),(*t[j],zt),(*t[i],zt));quad(P,'vinho',(*t[j],zt),(*t[i],zt),(*t[i],zm),(*t[j],zm));quad(P,'vinho',(*b[i],zb),(*b[j],zb),(*t[j],zm),(*t[i],zm))
        for z in (zt,zm): 
            for i in range(4): j=(i+1)%4;tubo(P,'ferro',[(*t[i],z),(*t[j],z)],.03,6)
        cil(P,'ferro',.2,zb-.14,zb,14,T(x,y,0));monte(P,'cacau',x,y,h*1.12,.42*s,int(x*7),24,8,zt-.12);monte(P,'cacau',x+.1,y,.75,.26,int(x*9),22,6)
    for x,y in ((28.6,13.7),(53.9,14.3),(45.6,14.2),(29.2,2.2)): funil(x,y)
    # estoque: paletes com sacos simulados, engradados, moveis e ferragem das folhas de referencia
    import kit as K
    poe=lambda Q,x,y,rz=0,z=0:P.une(Q,T(x,y,z)@R('Z',rz))
    def palete(x,y,rz,nome,i): poe(K.pallet(1.2,.9,i,quebra=i%3==0),x,y,rz);poe(K.sacos(nome,i),x,y,rz+(180 if i%2 else 0),.138)
    for i,(x,y,r,n) in enumerate(((30.6,14.9,4,'pilha4'),(36.0,11.9,20,'pilha5'),(47.2,3.6,-20,'pilha5'),(33.0,1.0,3,'pilha4'),(37.6,.9,-4,'pilha4'),(54.6,1.2,5,'pilha5'),(38.2,15.1,2,'pilha4'),(44.0,15.2,-5,'pilha4'))): palete(x,y,r,n,i)
    for x,y,r,s in ((35.6,3.4,-12,0),(46.6,11.2,8,5)):   # engradados empilhados: tapam a visao da criatura
        M=T(x,y,0)@R('Z',r);P.une(K.pallet(1.5,1.3,s+1,quebra=False),M)
        for k,(a,b,z,g) in enumerate(((-.37,-.32,0,2),(.38,-.31,0,-3),(-.36,.33,0,-2),(.37,.32,0,4),(-.30,-.28,1,-8),(-.33,.34,1,5),(.40,.10,1,86))): P.une(K.engradado(.70,.60,.54,s+k),M@T(a,b,.138+.545*z)@R('Z',g))
    for x,y,r,s in ((31.55,14.25,30,1),(36.95,12.75,-15,3),(47.75,10.35,60,4)): poe(K.sacoempe(.58,.8,s),x,y,r)
    poe(K.sacos('cheio',3,derrama=True),34.9,11.35,-35);poe(K.sacos('vazio',2),32.1,1.9,15);poe(K.sacos('meio',5,derrama=True),48.3,4.55,70);poe(K.sacos('vazio',6),45.3,11.9,120);poe(K.sacos('cheio',7),39.35,15.3,80)
    # parede norte
    poe(K.armario(.9,.45,1.75,1),35.4,15.74);poe(K.prateleira(1.3,.42,1.95,5),36.62,15.76);poe(K.bancada(1.7,.68,.86),41.4,15.62);poe(K.jarra(),40.95,15.7,30,.86);poe(K.funil(),41.35,15.62,0,.86);poe(K.bandeja(),41.85,15.55,8,.86);poe(K.banqueta(),42.55,15.05,20)
    poe(K.barril(),47.25,15.5,0);poe(K.barril(),47.95,15.58,70);poe(K.papelao(.5,.4,.34,2),47.6,14.9,12)
    for k,(a,z) in enumerate(((36.35,.559),(36.9,.559),(36.5,.997),(36.95,.997))): poe((K.balde,K.latatampa,K.jarra,K.latatampa)[k](),a,15.74,40*k,z)
    # parede sul
    poe(K.engradado(.8,.6,.55,11),35.0,.48,2);poe(K.engradado(.8,.6,.55,12),35.9,.5,-4);poe(K.papelao(.5,.4,.34,5),35.3,.46,14,.552);poe(K.carrinho(2),39.9,.62,4);poe(K.lixeira(),41.0,.42,15);P.une(K.vassoura(5),T(41.5,.34,0)@R('X',8));poe(K.bobina(.38,.5),42.5,.62,8)
    # parede oeste e cantos
    poe(K.papelao(.5,.4,.34,6),26.45,10.55,88);poe(K.papelao(.5,.4,.34,7),26.5,11.15,97);poe(K.papelao(.45,.36,.3,8,aberta=True),26.47,10.8,70,.342);poe(K.entulho(.7,0,3),26.95,15.1,20);poe(K.cadeira(4),27.1,12.3,-70);poe(K.entulho(.5,5,4),26.7,1.0,50)
    poe(K.ferragem(.40,2),51.0,1.05,0);poe(K.mangueira(),53.3,10.9,0);poe(K.balde(),48.55,2.4,0);poe(K.pano(.5,.4,.09,3),40.4,1.5,30)
    for x,y,r,h in ((31.9,13.7,.75,.2),(36.4,10.9,.8,.18),(48.1,12.6,1.,.22),(34.5,2.6,.9,.2),(52.9,12.8,1.,.3),(28.0,11.9,.9,.24)): monte(P,'cacau',x,y,r,h,int(x*3),26,7)
    for x,y in ((27.0,5.4),(27.0,4.6),(48.9,14.9),(55.2,4.5),(55.3,5.4),(43.6,.8)): torno(P,random.choice(['petroleo','ferro','petroleo']),[(0,.0),(.29,.0),(.3,.02),(.29,.05),(.29,.29),(.305,.31),(.29,.33),(.29,.58),(.305,.6),(.29,.62),(.29,.85),(.3,.88),(.27,.88),(.265,.86),(0,.86)],20,T(x,y,0))
    # torrador ao fundo
    M=T(54.6,10.2,0) ; torno(P,'petroleo',[(0,-.8),(.62,-.8),(.68,-.72),(.68,.72),(.62,.8),(0,.8)],26,T(54.3,2.9,1.15)@R('X',90))
    for y in (2.35,3.45): caixa(P,'ferro',53.8,y-.08,0,54.8,y+.08,.65,.02)
    for y in (2.4,2.9,3.4): torno(P,'latao',[(.675,-.03),(.7,-.03),(.7,.03),(.675,.03)],26,T(54.3,y,1.15)@R('X',90))
    tubo(P,'ferro',[(54.3,2.9,1.8),(54.3,2.9,8.0)],.16,14);[torno(P,'ferro',[(.16,-.03),(.185,-.03),(.185,.03),(.16,.03)],18,T(54.3,2.9,z_)) for z_ in (3.2,4.9,6.5)]
    # porta do setor 3 (chiclete)
    for y in (6.5,9.5): caixa(P,'azulvinho',55.78,y-.16,0,56.2,y+.16,3.16,.05,3)
    caixa(P,'azulvinho',55.781,6.34,2.98,56.19,9.66,3.3,.05,3);Q=Peca()
    for k in range(10): caixa(Q,'petroleo',-.04,-1.36,k*.3,.04,1.36,k*.3+.29,.02,2)
    leque(Q,'latao',1.4,T(-.045,0,1.25)@R('Z',-90)@R('X',90),esp=.025);movel('porta3',(56.05,8,0),Q)
    quad(P,'art_placa_chiclete',(55.77,8.85,3.36),(55.77,7.15,3.36),(55.77,7.15,3.95),(55.77,8.85,3.95),[(0,0),(1,0),(1,1),(0,1)])
    # vitrine do chiclete
    for z in (.9,2.3): caixa(P,'latao',55.9,10.2,z-.04,56.06,13.4,z+.04,.01)
    for y in (10.2,11.26,12.33,13.4): caixa(P,'latao',55.9,y-.03,.9,56.06,y+.03,2.3,.01)
    parede(P,[(56.1,9.7),(60.5,9.7),(60.5,14),(56.1,14)],[(0,3.4,'azulejo')]);quad(P,'terrazzo',(56,9.7,0),(60.5,9.7,0),(60.5,14,0),(56,14,0));quad(P,'concreto',(56,14,3.4),(60.5,14,3.4),(60.5,9.7,3.4),(56,9.7,3.4))
    monte(P,'chiclete',58.8,12,1.3,.7,5,30,9);monte(P,'chiclete',57.4,10.7,.6,.25,6,22,6)
    for i in range(7): a=random.uniform(57,60);b=random.uniform(10.2,13.6);tubo(P,'chiclete',[(a,b,3.4),(a+.05,b,2.4),(a+random.uniform(-.7,.7),b+random.uniform(-.4,.4),.15)],random.uniform(.015,.05),7,curva=.9)
    # suporte da lanca de recuperacao, ao lado da porta
    caixa(P,'vinho',55.86,4.9,.9,56,6.0,2.2,.02,2);caixa(P,'borracha',55.85,4.96,.96,55.87,5.94,2.14,0)
    # luzes
    for x,y,z in ((41,4.6,3.55),(41,11.4,3.55),(33.5,8,5.4),(48.0,8,5.4),(51,4.6,2.4),(51,11.4,2.4),(29,5.4,5.0)): 
        cone_ind(P,P,x,y,z,{3.55:4.32,2.4:2.8}.get(z,8));L['B'].append(((x,y,z-.12),{5.4:95,5.0:60,3.55:42,2.4:26}[z],.1,QUE))
    for x,y,nx,ny in ((26.02,3.0,1,0),(26.02,13.0,1,0),(34.4,15.98,0,-1),(48.0,15.98,0,-1),(38,.02,0,1),(55.98,14.8,-1,0)): luminaria(P,P,x,y,1.95 if x!=48. else 2.0,(nx,ny));L['B'].append(((x+nx*.2,y+ny*.2,1.93),12,.06,AMB))
    L['B'].append(((58.4,11.8,3.0),16,.1,(1,.55,.6)))
    O['B']=(P,(0,0,0));return O,L
