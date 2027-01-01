"""Sala das capsulas (I), 4,8 m abaixo do escritorio. Salao redondo de doze vaos: nervuras de aco que sobem e fecham num poco no
teto, nichos, tunel com grade, porta estanque e uma central de comando em ferradura em volta do botao vermelho."""
import math,random,json,os
from geo import *
import geo,kit as K,abandono as AB
ERA=int(os.environ.get('ERA','2027'))
import escritorio as E
ESC.update(chapateto=1.7,concretoform=2.3,azulejolongo=1.5,chapaverde=1.25,paine_a=1.,paine_b=1.,paine_c=1.,paine_d=1.,hexa=1.15)
AQ=os.path.dirname(os.path.abspath(__file__));LP=json.load(open(AQ+'/arte/paineis.json'))
Z=-4.8;CX,CY=113.4,3.3;RA=5.1;HP=3.1;HD=2.8;RO=1.05;XE=118.92
c_=lambda a:math.cos(math.radians(a));s_=lambda a:math.sin(math.radians(a))
V=lambda a,r,z:(CX+r*c_(a),CY+r*s_(a),Z+z)
cup=lambda t:(RO+(RA-RO)*c_(t),HP+HD*s_(t))      # cupula: raio e altura
def topo(x,y):   # altura da cupula em cima de um ponto
    r=math.hypot(x-CX,y-CY);return HP+HD*math.sqrt(max(0,1-((max(r,RO)-RO)/(RA-RO))**2)) if r<RA else HP
B=lambda a:T(CX,CY,Z)@R('Z',a-90)                 # vao: x para o lado, y para fora, frente = -y
def anel(P,mat,perfil,a0,a1,n=6,cx=CX,cy=CY,inv=True): E.sup(P,mat,[[(cx+r*c_(a0+(a1-a0)*i/n),cy+r*s_(a0+(a1-a0)*i/n),Z+z) for r,z in perfil] for i in range(n+1)],inv=inv)
def varre(P,mat,M,cam,w,d,tras=False):   # barra retangular ao longo de um caminho (y,z) no plano do vao
    n=len(cam);N=[]
    for i in range(n):
        a,b=cam[max(0,i-1)],cam[min(n-1,i+1)];dy,dz=b[0]-a[0],b[1]-a[1];l=math.hypot(dy,dz);N.append((-dz/l,dy/l))
    g=[[(-w/2,y,z),(-w/2,y+nx*d,z+nz*d),(w/2,y+nx*d,z+nz*d),(w/2,y,z)]+([(-w/2,y,z)] if tras else []) for (y,z),(nx,nz) in zip(cam,N)];E.sup(P,mat,g,M,inv=False)
PX,PY=114.4,3.3;FU=-.72;RD=(2.25,2.55,2.85,3.15);RE=3.45;AE=135   # fosso: centro, fundo, raios dos degraus; estrado das camaras
def alt(x,y):
    r=math.hypot(x-PX,y-PY);a=abs(math.degrees(math.atan2(y-PY,x-PX)))
    for i,q in enumerate(RD):
        if r<q: return FU+.18*i
    return .18 if r>=RE and a>AE else 0.
LUZ=[];COL=[]
def tela(P,M,x0,x1,z0,z1,mat,esc=.9,u0=0.,v0=0.,rg=random.Random(5),quantas=.55):
    """chapa de painel com as lampadas certas por cima"""
    w,h=(x1-x0)/esc,(z1-z0)/esc;quad_M(P,mat,M,[(x0,0,z0),(x1,0,z0),(x1,0,z1),(x0,0,z1)],[(u0,v0),(u0+w,v0),(u0+w,v0+h),(u0,v0+h)]);n=(M.to_3x3()@Vector((0,-1,0))).normalized()
    for u,v,c,r in LP[mat]:
        for i in range(int(u0)-1,int(u0+w)+2):
            for j in range(int(v0)-1,int(v0+h)+2):
                U,V_=u+i,v+j
                if u0+.01<U<u0+w-.01 and v0+.01<V_<v0+h-.01 and c<3 and rg.random()<quantas: p=M@Vector((x0+(U-u0)*esc,-.006,z0+(V_-v0)*esc));LUZ.append([round(k,4) for k in (*p,*n)]+[c,round(r/1024*esc,4)])
def quad_M(P,mat,M,v,uv): P.add(v,[(0,1,2,3)],[uv],mat,M)
def rebites(P,M,pts,r=.017,mat='ferro'):
    for x,y,z in pts: P.add([(r*c_(60*k),0,r*s_(60*k)) for k in range(6)]+[(0,-r*.7,0)],[(k,(k+1)%6,6) for k in range(6)],[[(0,0),(.02,0),(.01,.02)]]*6,mat,M@T(x,y,z))
# ---------- parede: caminho com o interior a esquerda; cada trecho diz de onde ate onde a parede existe
FX=[(0,.15,'chapaverde'),(.15,1.62,'azulejolongo'),(1.62,1.70,'chapaverde'),(1.70,9,'concretoform')]
def tira(P,pa,pb,za,zb,s0,fx=FX):
    l=math.dist(pa,pb)
    for a,b,m in fx:
        x,y=max(a,za),min(b,zb)
        if y-x<1e-3: continue
        e=ESC.get(m,1.);quad(P,m,(*pb,Z+x),(*pa,Z+x),(*pa,Z+y),(*pb,Z+y),[(-(s0+l)/e,x/e),(-s0/e,x/e),(-s0/e,y/e),(-(s0+l)/e,y/e)])
def arco(u,w,zs,f): return zs+f*math.sqrt(max(0,1-(u/w)**2))
def vao(P,a,furo=None,fx=FX):
    """vao liso ou com furo em arco: furo=(meia largura, altura do pe do arco, flecha, fundura)"""
    M=B(a);L=lambda x,y:tuple((M@Vector((x,y,0)))[:2]);y0=RA*c_(15);X=RA*s_(15);ys=lambda x:math.sqrt(RA*RA-x*x);s0=a*RA*math.pi/180
    # caminho anti-horario, x local anda de + para -
    if not furo:
        n=6
        for i in range(n): u,v=X-2*X*i/n,X-2*X*(i+1)/n;tira(P,L(u,ys(u)),L(v,ys(v)),0,HP,s0+X-u,fx)
        return M
    w,zs,f,d=furo
    for u,v in ((X,w),(-w,-X)):
        for i in range(2): p,q=u+(v-u)*i/2,u+(v-u)*(i+1)/2;tira(P,L(p,ys(p)),L(q,ys(q)),0,HP,s0+X-p,fx)
    n=12;us=[w*c_(180*i/n) for i in range(n+1)]
    for i in range(n): u,v=us[i],us[i+1];za,zb=arco(u,w,zs,f),arco(v,w,zs,f);m='concretoform';e=ESC[m];pa,pb=L(u,ys(u)),L(v,ys(v));q=[(*pb,Z+zb),(*pa,Z+za),(*pa,Z+HP),(*pb,Z+HP)];quad(P,m,*q,[((u_-X)/e,(z_-Z)/e) for u_,(_,_,z_) in zip((-v,-u,-u,-v),q)])
    if d:
        tira(P,L(w,ys(w)),L(w,ys(w)+d),0,zs,0,fx);tira(P,L(-w,ys(w)+d),L(-w,ys(w)),0,zs,0,fx)
        for i in range(n):
            u,v=us[i],us[i+1];za,zb=arco(u,w,zs,f),arco(v,w,zs,f);pa,pb=L(u,ys(w)+d),L(v,ys(w)+d);lo=min(za,zb);tira(P,pa,pb,0,lo,w-u,fx);hi=max(za,zb);e=ESC['concretoform']
            q=[(*pb,Z+lo),(*pa,Z+lo),(*(pa if za>zb else pb),Z+hi)];P.add(q,[(0,1,2)],[[((u_-X)/e,(c[2]-Z)/e) for u_,c in zip((-v,-u,-u if za>zb else -v),q)]],'concretoform')
        E.sup(P,'chapateto',[[(u,(ys(u) if j==0 else ys(w)+d*j/4),arco(u,w,zs,f)) for j in range(5)] for u in us],M,inv=False)
        for j in range(5): quad_M(P,'hexa',M,[(-w,ys(w)+d*j/5-(.25 if j==0 else 0),.16),(w,ys(w)+d*j/5-(.25 if j==0 else 0),.16),(w,ys(w)+d*(j+1)/5,.16),(-w,ys(w)+d*(j+1)/5,.16)],[(0,j*d/5/1.15),(2*w/1.15,j*d/5/1.15),(2*w/1.15,(j+1)*d/5/1.15),(0,(j+1)*d/5/1.15)])
        caixa(P,'granito',-w-.02,ys(w)-.27,0,w+.02,ys(w)-.20,.17,.012,2,M)
    # aro de aco na boca, em duas ordens
    cam=[(w+.02,0),(w+.02,zs)]+[((w+.02)*c_(180*i/16),zs+(f+.02)*s_(180*i/16)) for i in range(1,16)]+[(-w-.02,zs),(-w-.02,0)]
    for dy,lg,ep in ((-.045,.17,.09),(-.085,.07,.05)): moldura(P,'chapaverde',M,cam,lambda x:ys(min(abs(x),w+.02))+dy,lg,ep)
    return M
def moldura(P,mat,M,cam,yf,lg,ep):   # cam no plano x,z; cresce para fora do furo
    n=len(cam);cx=0;cz=1.2;g=[]
    for i,(x,z) in enumerate(cam):
        a,b=cam[max(0,i-1)],cam[min(n-1,i+1)];dx,dz=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dz);nx,nz=dz/l,-dx/l;y=yf(x)
        if nx*x+nz*(z-cz)<0: nx,nz=-nx,-nz
        g.append([(x,y+ep+.3,z),(x,y,z),(x+nx*lg,y,z+nz*lg),(x+nx*lg,y+ep+.1,z+nz*lg)])
    E.sup(P,mat,g,M,inv=True);rebites(P,M,[(g[i][1][0]*.45+g[i][2][0]*.55,g[i][1][1]-.001,g[i][1][2]*.45+g[i][2][2]*.55) for i in range(1,n-1)],.015)
def armario(P,M,w,h,d,frente,rg):
    """gabinete de aparelhos: moldura de aco, chapas desenhadas, veneziana, puxadores, pes e cabo de saida"""
    caixa(P,'chapaverde',-w/2,-d,.10,w/2,0,h,.02,2,M);caixa(P,'ferro',-w/2-.02,-d-.02,0,w/2+.02,0,.11,.012,1,M);caixa(P,'chapaverde',-w/2-.025,-d-.03,h-.01,w/2+.025,0,h+.06,.02,2,M)
    for z0,z1,mat,u0,v0,e in frente:
        caixa(P,'ferro',-w/2+.03,-d-.022,z0,w/2-.03,-d+.01,z1,.008,1,M);tela(P,M@T(0,-d-.0235,0),-w/2+.055,w/2-.055,z0+.02,z1-.02,mat,e,u0,v0,rg)
        for s in (-1,1): tubo(P,'latao',[tuple(M@Vector(p)) for p in ((s*(w/2-.045),-d-.02,z0+.06),(s*(w/2-.045),-d-.065,z0+.06),(s*(w/2-.045),-d-.065,z0+.18),(s*(w/2-.045),-d-.02,z0+.18))],.007,6,curva=.012)
    for k in range(6): caixa(P,'ferro',-w/2+.12,-d-.012,.16+.03*k,w/2-.12,-d+.01,.175+.03*k,.003,1,M)
def manometro(P,M,r=.11,mat='art_manometro'):   # de frente para -y
    torno(P,'latao',[(r*.98,0),(r*1.16,.004),(r*1.18,.03),(r*1.04,.045),(r*.98,.040)],26,M@R('X',90));v=[(r*c_(15*k),-.030,r*s_(15*k)) for k in range(24)];P.add(v,[tuple(range(24))],[[(.5+.5*a/r,.5+.5*c/r) for a,_,c in v]],mat,M)
def alavanca(P,M,ang,l=.20,cor='vermelho'):   # alavanca de punho redondo; base na chapa, z para fora da chapa
    caixa(P,'ferro',-.022,-.07,0,.022,.07,.016,.005,1,M);Q=M@R('X',ang);cil(P,'aco',.008,0,l,8,Q,b=.002);torno(P,cor,[(0,l-.022),(.018,l-.014),(.024,l),(.018,l+.016),(0,l+.024)],12,Q)
def botoneira(P,M,rg,nx,ny,px,r=.011):
    for i in range(nx):
        for j in range(ny): m=rg.choice(('vermelho','marfim','marfim','borracha','borracha','petroleo'));q=M@T((i-(nx-1)/2)*px,(j-(ny-1)/2)*px,0);torno(P,'latao',[(r*1.5,0),(r*1.5,.004),(r*1.1,.006)],8,q);torno(P,m,[(r,0),(r,.009),(r*.7,.012),(0,.0125)],8,q)
def central(P,rg,movel):
    """ferradura: tampo inclinado a 22 graus, visor que cresce para os lados"""
    global Z
    Z0=Z;Z=Z0+FU;hx,hy=114.55,CY;a0,a1=75,285;n=28;r0,rb,r1=.80,1.03,1.20;zt=lambda r:.950+(r-rb)*math.tan(math.radians(22));viso=lambda a:1.20+.62*E.sm((abs(a-180)-34)/40)
    def tira_(mat,f,n_=n,A=a0,B_=a1,esc=None): # f(a)-> lista de (r,z)
        g=[[(hx+r*c_(a),hy+r*s_(a),Z+z) for r,z in f(a)] for a in [A+(B_-A)*i/n_ for i in range(n_+1)]]
        if not esc: E.sup(P,mat,g,inv=True);return
        e,u0,v0=esc
        for i in range(n_):
            for j in range(len(g[0])-1):
                l=lambda i,j:(u0-math.radians((B_-A)*i/n_)*1.02/e,v0+(0 if j==0 else math.dist(g[i][0],g[i][j]))/e);q=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)];quad(P,mat,*[g[x][y] for x,y in q],[l(x,y) for x,y in q])
    tira_('nogueira',lambda a:[(r0+.10,.0),(r0+.10,.12),(r0+.04,.14),(r0+.04,.70),(r0-.02,.76)]);[tira_('latao',lambda a:[(r1+.24,z_),(r1+.255,z_+.008),(r1+.255,z_+.03),(r1+.24,z_+.038)][::-1]) for z_ in (.30,1.02)];tira_('latao',lambda a:[(r0-.02,.76),(r0-.035,.80),(r0-.035,zt(r0)-.012),(r0-.02,zt(r0)),(r0,zt(r0))])
    for A,B_,m,u0,v0 in ((a0,163,'paine_d',.04,.02),(197,a1,'paine_d',.35,.34)): tira_(m,lambda a:[(r0,zt(r0)),(r1,zt(r1))],12,A,B_,(.62,u0,v0))
    tira_('aco',lambda a:[(r0,zt(r0)),(r1,zt(r1))],5,163,197)
    for A,B_,m,u0,v0 in ((a0,150,'paine_b',.02,.02),(210,a1,'paine_b',.5,.30)): tira_(m,lambda a:[(r1,zt(r1)),(r1+.03+.05*(viso(a)-1.2),viso(a)-.03)],10,A,B_,(.66,u0,v0))
    tira_('paine_a',lambda a:[(r1,zt(r1)),(r1+.03+.05*(viso(a)-1.2),viso(a)-.03)],8,150,210,(.50,.02,.02))
    tira_('latao',lambda a:[(r1+.03+.05*(viso(a)-1.2),viso(a)-.03),(r1-.03+.05*(viso(a)-1.2),viso(a)-.02),(r1-.03+.05*(viso(a)-1.2),viso(a)+.01),(r1+.03,viso(a)+.03)]);tira_('nogueira',lambda a:[(r1+.03,viso(a)+.03),(r1+.20,viso(a)+.03),(r1+.24,viso(a)-.01),(r1+.24,.14),(r1+.28,.12),(r1+.28,0)])
    for a,s in ((a0,1),(a1,-1)):   # testeiras
        zz=viso(a);v=[(hx+r*c_(a),hy+r*s_(a),Z+z) for r,z in ((r0+.06,0),(r1+.26,0),(r1+.24,zz),(r1+.02,zz),(r1,zt(r1)),(r0-.03,zt(r0)),(r0-.03,.77),(r0+.05,.72))];f=tuple(range(8)) if s>0 else tuple(range(7,-1,-1));P.add(v,[f],[uvcaixa(v,f,'nogueira')],'nogueira')
    # chapa do tampo num ponto: x para a direita de quem opera, y para o fundo, z para fora
    D=lambda a,r:T(hx+r*c_(a),hy+r*s_(a),Z+zt(r))@R('Z',a-90)@R('X',22)
    F=lambda a,z:T(hx+(r1+.012+.05*(viso(a)-1.2)*min(1,(z-1.0)/(viso(a)-1.0)))*c_(a),hy+(r1+.012+.05*(viso(a)-1.2)*min(1,(z-1.0)/(viso(a)-1.0)))*s_(a),Z+z)@R('Z',a-90)
    M=T(hx-rb,CY,Z+.95)@R('Z',90)@R('X',22);torno(P,'latao',[(.058,.003),(.060,.022),(.074,.026),(.080,.018),(.082,.001)],32,M);torno(P,'amarelo',[(.084,.0015),(.116,.0015)],32,M)
    for s in (-1,1):
        q=M@T(.165*s,-.02,0);torno(P,'latao',[(0,.012),(.016,.012),(.021,.006),(.022,0)],14,q);caixa(P,'aco',-.003,-.012,.01,.003,.012,.034,.001,1,q);alavanca(P,M@T(.24*s,.02,0),-14*s,.15,'marfim')
        for k in range(3): torno(P,'latao',[(.013,0),(.014,.008),(.010,.012)],10,M@T(.11*s+.0,.085+.0*k,0)@T(.032*(k-1),0,0))
    q=Peca();torno(q,'vermelho',[(0,.008),(.030,.007),(.048,-.002),(.053,-.018)],32,R('Z',90)@R('X',22));movel('botl',tuple(M@Vector((0,0,.030))),q)
    for a,an in ((139,18),(133,-16),(127,22),(229,-20),(235,14)): alavanca(P,D(a,1.10),an,.19)
    for a,r in ((108,1.04),(252,1.04)): botoneira(P,D(a,r),rg,7,5,.034)
    for a,z,r in ((104,1.52,.105),(92,1.50,.085),(256,1.52,.105),(268,1.50,.085),(116,1.50,.075),(244,1.50,.075)): manometro(P,F(a,z)@T(0,-.004,0),r)
    for a in (122,238):    # osciloscopios redondos
        m=F(a,1.43);torno(P,'ferro',[(.088,0),(.112,.01),(.114,.05),(.094,.072),(.086,.05)],28,m@R('X',90));v=[(.088*c_(15*k),-.028-.016*(1 if 0 else 0),.088*s_(15*k)) for k in range(24)]+[(0,-.046,0)];P.add(v,[(k,(k+1)%24,24) for k in range(24)],[[(.5,.5)]*3]*24,'vidro',m)
    tubo(P,'latao',[tuple(D(150,1.16)@Vector(p)) for p in ((0,0,0),(0,0,.16),(.03,-.10,.30),(.05,-.20,.27))],.006,8,curva=.08,seg=7);torno(P,'ferro',[(0,-.03),(.016,-.026),(.022,0),(.016,.03),(0,.034)],12,D(150,1.16)@T(.05,-.215,.262)@R('X',60))
    for a in range(a0+4,a1,11): COL.append([round(hx+1.13*c_(a),3),round(hy+1.13*s_(a),3),.30])
    Z=Z0
def monta():
    rg=random.Random(78);random.seed(78);O={};P=Peca();LU={'I':[],'Ir':[]};movel=lambda n,pos,Q:O.__setitem__(n,(Q,pos));LUZ.clear();COL.clear()
    # ---------- piso em leque, com a roda central de granito
    def ate(a):   # do centro do fosso ate a parede, nessa direcao
        dx,dy=c_(a),s_(a);ox,oy=PX-CX,PY-CY;b=ox*dx+oy*dy;return -b+math.sqrt(b*b-(ox*ox+oy*oy)+(RA+.10)**2)
    for i in range(72):
        a,b=5*i-180,5*i-175;no=abs((a+b)/2)>AE
        for r0,r1,n,z,m in [(0,RD[0],3,FU,'hexa')]+[(RD[k],RD[k+1],1,FU+.18*(k+1),'granito') for k in range(3)]+([(RD[3],RE,1,0.,'granito'),(RE,None,4,.18,'hexa')] if no else [(RD[3],None,4,0.,'hexa')]):
            for j in range(n):
                f=lambda g,u:r0+((r1 or ate(g))-r0)*u;q=[(PX+f(g,u)*c_(g),PY+f(g,u)*s_(g),Z+z) for g,u in ((a,j/n),(a,(j+1)/n),(b,(j+1)/n),(b,j/n))];q=q if f(a,j/n) else q[1:3]+q[:1];P.add(q,[tuple(range(len(q)))],[uvcaixa(q,tuple(range(len(q))),m)],m)
    for k,(r,z) in enumerate([(RD[k],FU+.18*k) for k in range(4)]+[(RE,0.)]):
        a,b=(-180,180) if k<4 else (AE,360-AE);n=(72 if k<4 else 18);anel(P,'granito',[(r,z),(r,z+.18)],a,b,n,PX,PY);anel(P,'latao',[(r,z+.135),(r-.012,z+.137),(r-.012,z+.184),(r+.030,z+.184),(r+.031,z+.179)],a,b,n,PX,PY)
    for g in (AE,-AE): q=[(PX+r*c_(g),PY+r*s_(g),Z+z) for r,z in ((RE,0),(ate(g),0),(ate(g),.18),(RE,.18))];quad(P,'granito',*(q if g>0 else q[::-1]))
    anel(P,'latao',[(1.93,FU+.0005),(1.935,FU+.006),(1.965,FU+.006),(1.97,FU+.0005)],-180,180,60,PX,PY)
    # ralo na frente do estrado, para onde o gel escorreu
    anel(P,'xadrez',[(RD[3]+.055,.001),(RD[3]+.06,.012),(RE-.05,.012),(RE-.045,.001)],AE+6,354-AE,18,PX,PY)
    # corrimao dos dois lados do fosso
    for s in (-1,1):
        rr=RD[3]+.07;A=[40+80*i/20 for i in range(21)]
        for z_,r_ in ((.96,.021),(.55,.011),(.28,.011)): P.solto=1;tubo(P,'latao',[(PX+rr*c_(s*a),PY+rr*s_(s*a),Z+z_) for a in A],r_,8,curva=.05,seg=1);P.solto=0
        for a in range(40,121,16): x,y=PX+rr*c_(s*a),PY+rr*s_(s*a);torno(P,'latao',[(.05,0),(.052,.012),(.024,.03),(.017,.05),(.017,.90),(.028,.92),(.028,.965),(0,.99)],12,T(x,y,Z))
        for a in range(40,121,4): COL.append([round(PX+rr*c_(s*a),3),round(PY+rr*s_(s*a),3),.11])
    # ---------- paredes dos doze vaos
    for a in (30,330,150,180,210,90): vao(P,a)
    mN,mS=vao(P,60,(1.02,1.75,.62,2.1)),vao(P,300,(1.02,1.75,.62,2.1));mC=vao(P,270,(.98,1.95,.45,.75));mP=vao(P,240,(.80,1.55,.62,.45))
    # porta da escada
    M=B(0);y=RA*c_(15);X=RA*s_(15);ys=lambda x:math.sqrt(RA*RA-x*x);L=lambda x,y:tuple((M@Vector((x,y,0)))[:2])
    for u,v in ((X,.6),(-.6,-X)): tira(P,L(u,ys(u)),L(v,ys(v)),0,HP,X-u)
    for u,v in ((.6,0),(0,-.6)): tira(P,L(u,ys(u)),L(v,ys(v)),2.45,HP,X-u)
    d=XE-CX;tira(P,L(.6,ys(.6)),L(.6,d),0,2.45,0);tira(P,L(-.6,d),L(-.6,ys(.6)),0,2.45,0);quad_M(P,'chapateto',M,[(-.6,d,2.45),(.6,d,2.45),(.6,ys(.6)-.05,2.45),(-.6,ys(.6)-.05,2.45)],[(0,0),(.7,0),(.7,.3),(0,.3)]);quad_M(P,'hexa',M,[(-.6,ys(.6)-.05,.0),(.6,ys(.6)-.05,.0),(.6,d+.02,.0),(-.6,d+.02,.0)],[(0,0),(.75,0),(.75,.3),(0,.3)])
    moldura(P,'chapaverde',M,[(.6,0),(.6,2.43),(-.6,2.43),(-.6,0)],lambda x:ys(.6)-.05,.15,.08);E.PL(P,'art_placa_capsulas',*[tuple(M@Vector(p)) for p in ((-.58,ys(.58)-.055,2.66),(.58,ys(.58)-.055,2.66),(.58,ys(.58)-.055,3.03),(-.58,ys(.58)-.055,3.03))][::1])
    # tunel com grade, no vao 120
    M=B(120);RT,zc=.86,1.62;n=16;us=[RT*c_(180*i/n) for i in range(n+1)]
    for u,v in ((X,RT),(-RT,-X)):
        for i in range(2): p,q=u+(v-u)*i/2,u+(v-u)*(i+1)/2;tira(P,L2(M,p,ys(p)),L2(M,q,ys(q)),0,HP,X-p)
    for i in range(n):
        u,v=us[i],us[i+1];h=lambda x:math.sqrt(max(0,RT*RT-x*x));pa,pb=L2(M,u,ys(u)),L2(M,v,ys(v));tira(P,pa,pb,0,zc-max(h(u),h(v)),X-u);tira(P,pa,pb,zc+max(h(u),h(v)),HP,X-u)
        for s in (-1,1):   # cunha ate o circulo
            a_,b_=h(u),h(v);big=max(a_,b_);q=[(*pa,Z+zc+s*a_),(*pa,Z+zc+s*big),(*pb,Z+zc+s*big),(*pb,Z+zc+s*b_)];q=q if s<0 else q[::-1]
            if abs(a_-b_)>1e-4: quad(P,'concretoform',*q)
    yt=ys(RT)-.12;prof=[(RT+.02,0)];[prof.extend([(RT-.00,.35+.9*k),(RT-.07,.37+.9*k),(RT-.07,.47+.9*k),(RT,.49+.9*k)]) for k in range(7)];prof.append((RT,7.4))
    Mt=M@T(0,yt,zc)@R('X',-90);g=[[(r*c_(-18*i),r*s_(-18*i),y_) for r,y_ in prof] for i in range(21)];E.sup(P,'chapateto',g,Mt,inv=False);torno(P,'borracha',[(0,7.38),(RT+.02,7.38)],20,Mt,True)
    torno(P,'chapaverde',[(RT+.0,.24),(RT-.01,.02),(RT+.06,-.03),(RT+.20,-.02),(RT+.22,.03),(RT+.22,.26)],40,Mt);rebites(P,M,[((RT+.13)*c_(22.5*k),yt+.025,zc+(RT+.13)*s_(22.5*k)) for k in range(16)],.022)
    for k in range(-3,4): x=.22*k;h_=math.sqrt(RT*RT-x*x);cil(P,'ferro',.016,-h_,h_,8,M@T(x,yt+.17,zc))
    for z_ in (-.3,.3): h_=math.sqrt(RT*RT-z_*z_);caixa(P,'ferro',-h_,yt+.145,zc+z_-.022,h_,yt+.195,zc+z_+.022,.004,1,M)
    for s,r in ((-1,.07),(1,.045)): P.solto=1;tubo(P,'ferro',[tuple(M@Vector((s*.40,yt+.5,zc-.72))),tuple(M@Vector((s*.40,yt+7.3,zc-.72)))],r,10);P.solto=0
    # porta estanque no fundo do vao 240
    yb=ys(.8)+.45;q=mP@T(0,yb-.02,0);v=[(-.70,0,.16),(.70,0,.16),(.70,0,1.50)]+[(.70*c_(15*k),0,1.50+.55*s_(15*k)) for k in range(1,12)]+[(-.70,0,1.50)]
    def tampa(e0,e1,mat):
        w_=[(x*(1-e0),-e1,(z-1.05)*(1-e0)+1.05) for x,_,z in v];P.add(w_,[tuple(range(len(w_)))],[uvcaixa(w_,tuple(range(len(w_))),mat)],mat,q);g=[[(x,0,z),a] for (x,_,z),a in zip(v,w_)];g.append(g[0]);E.sup(P,mat,g,q,inv=True)
    tampa(.0,.05,'chapaverde');tampa(.12,.09,'chapaverde');rebites(P,q,[(x*.94,-.051,(z-1.05)*.94+1.05) for x,_,z in v]+[(s*.66,-.051,.4+.25*k) for s in (-1,1) for k in range(4)],.02)
    for k in range(3): t=.5+.52*k;[cil(P,'aco',.028,-.16,.16,10,q@T(-.60,-.11,t)),caixa(P,'aco',-.60,-.13,t-.05,-.30,-.085,t+.05,.01,1,q)]
    w=q@T(.12,-.17,1.02)@R('X',90);torno(P,'vermelho',[(.20,-.014),(.214,0),(.20,.014),(.186,0),(.20,-.014)],28,w);[tubo(P,'vermelho',[tuple(w@Vector((0,0,0))),tuple(w@Vector((.2*c_(72*k),.2*s_(72*k),0)))],.010,6) for k in range(5)];cil(P,'aco',.03,-.08,.03,12,w)
    torno(P,'latao',[(.13,0),(.165,.01),(.17,.03),(.13,.035)],26,q@T(0,-.09,1.66)@R('X',90));P.add([(.13*c_(20*k),-.105,1.66+.13*s_(20*k)) for k in range(18)],[tuple(range(18))],[[(0,0)]*18],'vidro',q)
    # ---------- faixas que contornam tudo, cornija, nervuras e cupula em caixotoes
    for k in range(12):
        a=30*k;tem=a in (0,60,300,270,240,120)
        if not tem: anel(P,'chapaverde',[(RA-.0,.0),(RA-.035,.01),(RA-.035,.14),(RA,.16)],a-15,a+15);anel(P,'latao',[(RA,1.61),(RA-.03,1.625),(RA-.03,1.69),(RA,1.705)],a-15,a+15)
        anel(P,'chapaverde',[(RA,HP-.16),(RA-.05,HP-.14),(RA-.05,HP-.05),(RA-.13,HP-.03),(RA-.13,HP+.05),(RA-.02,HP+.07)],a-15,a+15)
        n=12;ts=[86*i/n for i in range(n+1)];cas=lambda af:[(r+af*c_(t),z+af*s_(t)) for t in ts for r,z in [cup(t)]]
        anel(P,'chapateto',[(RA+.10,HP)]+cas(.10),a-15,a+15,5)
        for t in (24,46,66): r,z=cup(t);r2,z2=cup(t+3.2);anel(P,'chapaverde',[(r+.1,z+.02),(r-.06*c_(t),z-.06*s_(t)),(r2-.06*c_(t),z2-.06*s_(t)),(r2+.1,z2+.05)],a-15,a+15,4)
        Mr=B(a+15);cam=[(RA-.0,0),(RA-.0,HP)]+[(r,z) for t in range(8,89,8) for r,z in [cup(t)]];varre(P,'ferro',Mr,cam,.13,.20);ca2=[(RA-.19,0),(RA-.19,HP-.0)]+[(r-.19*c_(t),z-.19*s_(t)) for t in range(8,89,8) for r,z in [cup(t)]];varre(P,'chapaverde',Mr,ca2,.25,.035)
        rebites(P,Mr,[(s*.095,RA-.226,.35+.42*j) for s in (-1,1) for j in range(7)],.016);caixa(P,'ferro',-.19,RA-.34,0,.19,RA+.02,.22,.03,2,Mr);caixa(P,'chapaverde',-.17,RA-.36,HP-.34,.17,RA,HP-.16,.03,2,Mr);COL.append([*[round(v,3) for v in V(a+15,RA-.10,0)[:2]],.24])
    # poco do teto: aro, parede alta, helice parada na penumbra e grade
    zr=cup(86)[1];torno(P,'chapaverde',[(RO+.35,zr+.02),(RO+.16,zr-.10),(RO-.04,zr-.10),(RO-.06,zr-.02),(RO-.06,zr+.12)],36,T(CX,CY,Z));torno(P,'concretoform',[(RO-.03,zr),(RO-.03,zr+3.2)][::-1],28,T(CX,CY,Z));torno(P,'borracha',[(0,zr+3.19),(RO,zr+3.19)],20,T(CX,CY,Z),True)
    for z_ in (.9,1.8): torno(P,'ferro',[(RO-.03,zr+z_),(RO-.10,zr+z_+.02),(RO-.10,zr+z_+.10),(RO-.03,zr+z_+.12)],28,T(CX,CY,Z))
    for k in range(3): caixa(P,'ferro',-RO,-.045,zr+1.35,RO,.045,zr+1.42,.01,1,T(CX,CY,Z)@R('Z',60*k))
    q=Peca();torno(q,'ferro',[(0,-.10),(.10,-.08),(.13,0),(.10,.08),(0,.10)],16)
    for k in range(5): m=R('Z',72*k);E.sup(q,'aco',[[(r,-(.09+.16*r)*c_(28-14*r)*f,-(.09+.16*r)*s_(28-14*r)*f) for f in (-1,0,1)] for r in (.10,.35,.6,.86)],m);E.sup(q,'aco',[[(r,-(.09+.16*r)*c_(28-14*r)*f,-(.09+.16*r)*s_(28-14*r)*f) for f in (-1,0,1)] for r in (.10,.35,.6,.86)],m,inv=True)
    movel('helice',(CX,CY,Z+zr+1.05),q)
    # ---------- aparelhos em volta
    armario(P,B(31)@T(0,RA-.13,0),2.05,2.35,.46,[(.40,1.16,'paine_c',0.,.1,1.),(1.19,1.72,'paine_a',0.,.0,.96),(1.75,2.30,'paine_b',0.,.42,.98)],rg);armario(P,B(329)@T(0,RA-.13,0),2.05,2.55,.46,[(.40,.98,'paine_a',0.,.34,.96),(1.01,1.78,'paine_c',.1,.2,1.),(1.81,2.50,'paine_d',0.,.30,1.)],rg)
    for a in (31,329):
        for x,y_ in ((-.6,.46),(0,.5),(.6,.46)): p=[round(v,3) for v in (B(a)@Vector((x,RA-.36,0)))[:2]];COL.append([*p,.36])
        for x in (-.7,-.5,.3,.62): P.solto=1;tubo(P,'borracha' if x<0 else 'cabo',[tuple(B(a)@Vector(p)) for p in ((x,RA-.32,2.3),(x,RA-.30,2.9),(x*.8,RA-.26,3.3),(x*.6,RA-1.1,4.35))],.022,7,curva=.25);P.solto=0
    # vao 90: parede de comando com mesa inclinada
    m=B(90)@T(0,RA-.14,0);armario(P,m,2.30,2.62,.20,[(1.05,1.78,'paine_b',0.,.0,1.06),(1.81,2.56,'paine_a',0.,.34,1.06)],rg);caixa(P,'chapaverde',-1.15,-.62,.0,1.15,-.18,.86,.02,2,m);ang=math.degrees(math.atan2(.16,.44));tela(P,m@T(0,-.62,.865)@R('X',ang-90),-1.12,1.12,0,.46,'paine_d',.66,0.,.0,rg);P.add([(-1.15,-.62,.86),(-1.15,-.18,1.03),(-1.15,-.18,.86)],[(0,1,2)],[[(0,0),(.3,.2),(.3,0)]],'chapaverde',m);P.add([(1.15,-.62,.86),(1.15,-.18,1.03),(1.15,-.18,.86)],[(0,2,1)],[[(0,0),(.3,0),(.3,.2)]],'chapaverde',m)
    for x in (-.8,-.68,-.56,.5,.62): alavanca(P,m@T(x,-.33,.975)@R('X',ang),rg.choice((-18,14,20)),.17)
    for x in (-.9,-.3,.3,.9): COL.append([*[round(v,3) for v in (m@Vector((x,-.32,0)))[:2]],.36])
    K_=K.banqueta(1) if 0 else None
    # vao 270: cofre no recuo, com painel por cima
    yc=ys(.98)+.75;m=mC@T(0,yc,0);cw=.52
    caixa(P,'petroleo',-cw,-.64,.16,cw,0,.30,.02,2,m);caixa(P,'ferro',-.48,-.62,.30,-.37,0,1.44,.02,2,m);caixa(P,'ferro',.37,-.62,.30,.48,0,1.44,.02,2,m);caixa(P,'ferro',-.38,-.62,.30,.38,0,.41,.02,2,m);caixa(P,'ferro',-.38,-.62,1.33,.38,0,1.44,.02,2,m);caixa(P,'aco',-.375,-.12,.40,.375,-.05,1.34,.002,1,m);caixa(P,'aco',-.37,-.56,.78,.37,-.10,.80,.003,1,m)
    for x0_,x1_ in ((-.372,-.360),(.360,.372)): caixa(P,'aco',x0_,-.60,.41,x1_,-.10,1.33,.001,1,m)
    for k in range(5): AB.folha(P,*(m@Vector((rg.uniform(-.2,.2),-.33+rg.uniform(-.1,.1),0)))[:2],Z+.413+.002*k,rg)
    q=Peca();w_,d_,h_=.46,.32,.105;caixa(q,'couro',-w_/2,-d_/2,0,w_/2,d_/2,.006,.002,1)
    for a_ in ((-w_/2,-d_/2,-w_/2+.008,d_/2),(w_/2-.008,-d_/2,w_/2,d_/2),(-w_/2,-d_/2,w_/2,-d_/2+.008),(-w_/2,d_/2-.008,w_/2,d_/2)): caixa(q,'couro',a_[0],a_[1],0,a_[2],a_[3],h_,.003,1)
    for sx in (-1,1):
        for sy in (-1,1): caixa(q,'latao',min(sx*w_/2,sx*(w_/2-.035))-.002,min(sy*d_/2,sy*(d_/2-.035))-.002,-.002,max(sx*w_/2,sx*(w_/2-.035))+.002,max(sy*d_/2,sy*(d_/2-.035))+.002,.03,.002,1)
    for sx in (-.13,.13): caixa(q,'latao',sx-.018,-d_/2-.006,.07,sx+.018,-d_/2+.001,.108,.002,1)
    if ERA>1930: geo.monte(q,'reboco',0,0,.19,.055,4,18,6,.006);AB.cacos(q,0,0,.045,rg,.16,46,'marfim',.0012,.006,.030)
    else:
        for i in range(4):
            for j in range(3): caixa(q,'marfim',-.215+.108*i,-.146+.098*j,.008,-.215+.108*i+.100,-.146+.098*j+.090,.085,.003,1);caixa(q,'vinho',-.215+.108*i+.036,-.147+.098*j,.0075,-.215+.108*i+.064,-.146+.098*j+.091,.0858,.002,1)
    p=m@Vector((0,-.34,.80));O['maleta']=(E.vira(q,R('Z',180)),tuple(p));q=Peca();caixa(q,'couro',-w_/2,-d_,.0,w_/2,0,.030,.008,2)
    for sx in (-1,1): caixa(q,'latao',min(sx*w_/2,sx*(w_/2-.035))-.002,-d_-.002,-.001,max(sx*w_/2,sx*(w_/2-.035))+.002,-d_+.035,.032,.002,1)
    tubo(q,'couro',[(-.07,-d_-.002,.012),(-.06,-d_-.040,.012),(.06,-d_-.040,.012),(.07,-d_-.002,.012)],.010,8,curva=.02);p=m@Vector((0,-.18,.905));O['maletat']=(E.vira(q,R('Z',180)),tuple(p))
    tela(P,m@T(0,-.015,0),-.74,.74,1.50,2.02,'paine_a',.74,.0,.34,rg)
    q=Peca();caixa(q,'ferro',0,-.05,-.50,.84,.05,.50,.02,3);caixa(q,'aco',.07,-.062,-.43,.77,-.05,.43,.01,1);torno(q,'latao',[(0,.0),(.07,0),(.075,.012),(.06,.03),(0,.032)],26,T(.42,-.055,.08)@R('X',90))
    for k in range(4): a=math.pi/2*k+.5;tubo(q,'latao',[(.42,-.085,-.16),(.42+.11*math.cos(a),-.085,-.16+.11*math.sin(a))],.009,8);torno(q,'latao',[(0,-.014),(.012,-.009),(.016,0),(.012,.009),(0,.014)],10,T(.42+.118*math.cos(a),-.085,-.16+.118*math.sin(a)))
    q2=Peca();q2.une(q,R('Z',180));p=m@Vector((-.42,-.675,.87));O['cofre']=(q2,tuple(p));p=m@Vector((0,-.3,0));COL.append([p[0]-.9,p[1]-.5,p[0]+.9,p[1]+.24,Z,Z+2.2])
    yp=-.62;zp=Z+2.72;xa,xb=112.55,114.25;ex=math.sqrt(RA*RA-(yp-CY)**2)   # cano do gel: o trecho do meio e solto e cai na cabeca dele
    for a_,b_ in ((CX-ex-.05,xa),(xb,CX+ex+.05)): P.solto=1;tubo(P,'ferro',[(a_,yp,zp),(b_,yp,zp)],.082,14);P.solto=0
    for x in (CX-ex+.03,xa-.03,xb+.03,CX+ex-.03): flange(P,'ferro',(x,yp,zp),(1,0,0),.135,.05,8)
    q=Peca();q.solto=1;tubo(q,'ferro',[(xa-CX,0,0),(xb-CX,0,0)],.082,14);[flange(q,'ferro',(x-CX,0,0),(1,0,0),.135,.05,8) for x in (xa+.025,xb-.025)];torno(q,'vermelho',[(.10,-.008),(.108,0),(.10,.008),(.092,0),(.10,-.008)],20,T(-.25,0,.24));cil(q,'latao',.022,.06,.25,10,T(-.25,0,0));[tubo(q,'vermelho',[(-.25,0,.24),(-.25+.1*c_(90*k),.1*s_(90*k),.24)],.006,6) for k in range(4)];O['cano']=(q,(CX,yp,zp))
    for x in (CX-ex+.9,xa-.35,xb+.35,CX+ex-.9):
        cil(P,'ferro',.010,zp-Z+.08,topo(x,yp)+.08,6,T(x,yp,Z));v=[(x,yp+.10*c_(20*k),zp+.10*s_(20*k)) for k in range(19)];P.solto=1;tubo(P,'ferro',v,.010,6,curva=.01,seg=1);P.solto=0
    # nicho 60: tanques; nicho 300: bancada do medico
    y0=ys(1.02)
    for x in (-.50,.50):
        m=mN@T(x,y0+1.45,.16);torno(P,'zinco',[(0,.25),(.30,.25),(.40,.34),(.42,.42),(.42,1.62),(.38,1.75),(.22,1.84),(.07,1.86),(.07,1.93),(0,1.93)],30,m);[torno(P,'latao',[(.418,z_),(.436,z_),(.436,z_+.045),(.418,z_+.045)],30,m) for z_ in (.62,1.35)]
        for a in (45,135,225,315): cil(P,'ferro',.025,0,.34,8,m@T(.31*c_(a),.31*s_(a),0))
        manometro(P,m@T(0,-.43,1.05),.075);P.solto=1;tubo(P,'latao',[tuple(m@Vector(p)) for p in ((.0,-.40,.5),(0,-.55,.5),(0,-.55,.06),(0,-1.5,.06),(.0,-1.9,.03))],.03,9,curva=.08);P.solto=0;COL.append([*[round(v,3) for v in (mN@Vector((x,y0+1.40,0)))[:2]],.52])
    m=mS@T(0,y0+2.06,.16)@T(0,0,0);P.une(K.bancada(1.8,.62,.88),m@T(0,-.33,0))
    for k,x in enumerate((-.72,-.55,-.40,.10,.28,.44,.66)): h=.15+.05*(k%3);torno(P,'vidro',[(0,0),(.045,0),(.05,.01),(.045,h*.6),(.017,h*.75),(.017,h),(0,h)],14,m@T(x,-.24-.07*(k%2),.88))
    for zz in (1.42,1.72):
        caixa(P,'madeira',-.9,-.22,zz,.9,0,zz+.025,.004,1,m)
        for k in range(9): h=rg.uniform(.10,.17);r_=rg.uniform(.028,.045);torno(P,rg.choice(('vidro','vidro','latao','marfim')),[(0,0),(r_,0),(r_,h*.7),(r_*.4,h*.8),(r_*.4,h),(0,h)],12,m@T(-.8+.2*k+rg.uniform(-.03,.03),-.11,zz+.025))
    for x in (-.7,0,.7): p=mS@Vector((x,y0+1.72,0));COL.append([round(p[0],3),round(p[1],3),.38])
    for x in (-.55,0,.5): AB.folha(P,*(m@Vector((x,-.95+.3*rg.random(),0)))[:2],Z+.165,rg)
    # ---------- atras das camaras: feixes de canos, caixas de ligacao e calhas
    for a in (150,180,210):
        m=B(a)
        for k,x in enumerate((-.95,-.72,-.50,.46,.70,.95)):
            r_=(.055,.035,.045,.035,.06,.04)[k];yy=math.sqrt(RA*RA-x*x)-.10;P.solto=1;tubo(P,('ferro','latao','ferro','latao','chapaverde','ferro')[k],[tuple(m@Vector(p)) for p in ((x,yy,.02),(x,yy,2.55+.1*(k%3)),(x*.9,yy-.5,3.75),(x*.6,2.9,4.95+.05*k))],r_,9,curva=.4,seg=6);P.solto=0
            for z_ in (.5,1.4,2.3): caixa(P,'ferro',x-r_-.03,yy-.03,z_,x+r_+.03,yy+.11,z_+.04,.004,1,m);flange(P,'ferro',tuple(m@Vector((x,yy,.03))),(0,0,1),r_*1.7,.05,4) if z_==.5 else None
        caixa(P,'chapaverde',-.34,RA-.24,1.05,.30,RA+.02,2.05,.025,2,m);tela(P,m@T(0,RA-.2405,0),-.30,.26,1.09,2.01,'paine_a' if a!=180 else 'paine_b',1.,.02,.02,rg);[manometro(P,m@T(x,RA-.16,2.45),.085) for x in (-.14,.14)];caixa(P,'chapaverde',-.3,RA-.16,2.32,.3,RA+.02,2.58,.02,2,m)
    # ---------- estrado e camaras
    sala=lambda w:topo(w[0],w[1])-.18+.14
    for x,y,an in ((109.77,CY,90),(110.37,.85,112),(110.37,5.75,68)):
        camara(P,x,y,Z+.18,an,sala,movel,{90:0,112:1,68:2}[an],rg);COL.append([x,y,.84]);M=T(x,y,Z+.18)@R('Z',an)
        for a in (35,145,90):
            p=M@Vector((.34*c_(a),.34*s_(a),0));r=math.hypot(p[0]-CX,p[1]-CY);zt=topo(p[0],p[1]);n=Vector((-(r-RO)/(RA-RO)**2*(p[0]-CX)/r,-(r-RO)/(RA-RO)**2*(p[1]-CY)/r,-(zt-HP)/HD**2)).normalized();flange(P,'latao',(p[0],p[1],Z+zt+.02),n,.085,.05,5)
        # meada de cabos do poco ate o domo
        for k in range(5):
            b=math.degrees(math.atan2(y-CY,x-CX))+(-14+7*k);p0=(CX+(RO-.10)*c_(b),CY+(RO-.10)*s_(b),Z+zr-.05);p1=tuple(M@Vector((.22*c_(72*k),.22*s_(72*k),2.95)));cam=[]
            for i in range(11): t=i/10;cam.append((p0[0]+(p1[0]-p0[0])*t,p0[1]+(p1[1]-p0[1])*t,p0[2]+(p1[2]-p0[2])*t-(.75+.14*k)*4*t*(1-t)))
            P.solto=1;tubo(P,('borracha','cabo','borracha','borracha','cabo')[k],cam,(.034,.020,.026,.016,.022)[k],7,curva=.12,seg=2);P.solto=0
    for a_ in (163.5,196.5): x,y=PX+4.15*c_(a_),PY+4.15*s_(a_);poste(P,round(x,3),round(y,3),a_-90,rg,LU)
    central(P,rg,movel)
    # cabos grossos do poco ate o visor da central
    for k in range(6):
        a=(112,128,140,222,236,250)[k];b=a;p0=(CX+(RO-.12)*c_(b),CY+(RO-.12)*s_(b),Z+zr-.05);p1=(114.55+1.33*c_(a),CY+1.33*s_(a),Z+FU+1.20+.62*E.sm((abs(a-180)-34)/40)+.02);P.solto=1;tubo(P,'borracha' if k%2 else 'cabo',[p0,(p0[0]*.8+p1[0]*.2,p0[1]*.8+p1[1]*.2,Z+4.6),(p1[0],p1[1],Z+2.0),p1],.024,7,curva=.5,seg=7);P.solto=0;torno(P,'latao',[(.05,0),(.05,.03),(.03,.05)],12,T(*p1))
    # banco caido, papeis, cacos, po de reboco: quem saiu, saiu correndo
    P.une(K.banqueta(),T(115.55,2.05,Z+FU+.17)@R('Z',35)@R('X',90));[(lambda x,y:AB.folha(P,x,y,Z+FU+.003,rg))(114.6+rg.uniform(-.5,1.3),CY+rg.uniform(-.7,.7)) for _ in range(7)];[AB.cacos(P,*V(a,r,0)[:2],Z,rg,.25,9) for a,r in ((50,3.9),(285,4.1))];[AB.cacos(P,*V(a,r,0)[:2],Z,rg,.3,12,'reboco',.006,.01,.045) for a,r in ((20,3.4),(75,4.2),(312,3.3),(262,3.9))]
    # ---------- luz: poucas, em manchas
    for a,r,w in ((52,3.5,11),(308,3.5,11)):
        x,y=V(a,r,0)[:2];geo.cone_ind(P,P,x,y,Z+2.75,Z+topo(x,y)+.08,1.);LU['I'].append(((x,y,Z+2.60),w,.08,(1,.80,.54)))
    for m,c in ((mN,(1,.74,.44)),(mS,(1,.80,.55))): p=m@Vector((0,y0+.9,2.02));cil(P,'latao',.05,.0,.06,12,T(p[0],p[1],p[2]+.24));torno(P,'lampada',[(0,-.05),(.035,-.035),(.045,0),(.03,.04),(0,.05)],12,T(p[0],p[1],p[2]+.18));cil(P,'latao',.008,.05,.16,6,T(p[0],p[1],p[2]+.18));LU['I'].append((tuple(p),5,.05,c))
    LU['I'].append(((114.2,CY,Z+1.9),7,.12,(1,.86,.62)));LU['I'].append((V(178,3.2,4.3),3,.3,(1,.7,.42)))
    for x,y,w in ((110.7,CY,15),(111.2,1.0,4),(111.2,5.6,4)): LU['Ir'].append(((x,y,Z+1.5),w,.35,E.VERDE))
    p=B(120)@Vector((0,RA+5.2,2.2));LU['Ir'].append((tuple(p),16,.2,E.FRIO));LU['Ir'].append(((CX,CY,Z+zr+2.6),20,.3,E.FRIO));p=B(240)@Vector((0,ys(.8)+.2,2.25));LU['Ir'].append((tuple(p),.5,.05,(1,.25,.16)))
    # parede que segura o jogador
    for a in range(0,360,4):
        b=(a+15)%360//30*30;d_=min(abs(a-b),360-abs(a-b))
        if b==0 and d_<7 or b in (60,300) and d_<10.5: continue
        COL.append([*[round(v,3) for v in V(a,RA+.24,0)[:2]],.30])
    for m in (mN,mS):
        for x in (-1.30,1.30): [COL.append([*[round(v,3) for v in (m@Vector((x,y0+.25+.3*k,0)))[:2]],.28]) for k in range(7)]
        [COL.append([*[round(v,3) for v in (m@Vector((-1.+.33*k,y0+2.36,0)))[:2]],.28]) for k in range(7)]
    MD=AQ+'/../jogo/assets/modelos/';json.dump(COL,open(MD+'I_col.json','w'));json.dump(LUZ,open(MD+'I_luzes.json','w'));O['I']=(P,(0,0,0));print('lampadas',len(LUZ));return O,LU
def camara(P,x,y,z,an,topo_,movel,k,rg):
    """camara de aco rebitado: casco cilindrico, porta com moldura, dobradicas e trincos, vidro atras da moldura (feito no jogo)"""
    M=T(x,y,z)@R('Z',an);E.capsula(P,x,y,z,an,topo=topo_)
    C=lambda r,a,z_:(r*s_(a),-r*c_(a),z_)     # a=0 na frente
    ai,z0,z1=42,.66,2.36;G2=180/math.pi
    casco=lambda a0,a1,h0,h1,n:E.sup(P,'chapaverde',[[C(.705,a0+(a1-a0)*i/n,h) for h in (h0,(h0+h1)/2,h1)] for i in range(n+1)],M,inv=False)
    casco(ai+4,360-ai-4,.46,2.55,20);casco(-ai-4,ai+4,.46,z0-.04,6);casco(-ai-4,ai+4,z1+.04,2.55,6);E.sup(P,'ferro',[[C(.69,a,h) for h in (.47,1.5,2.54)] for a in range(ai+4,361-ai-4,16)],M,inv=True)
    for h in (.50,1.20,1.85,2.50): E.sup(P,'latao' if h in (.50,2.50) else 'ferro',[[C(r,ai+12+(360-2*ai-24)*i/20,h+d) for r,d in ((.705,-.03),(.722,-.026),(.722,.026),(.705,.03))] for i in range(21)],M,inv=False)
    for h in (.50,1.20,1.85,2.50):
        for i in range(11): a=ai+22+(316-2*ai)*i/10;c=M@T(*C(.722,a,h))@R('Z',a);rebites(P,c,[(0,0,0)],.014)
    # moldura da porta: retangulo de canto redondo enrolado no cilindro
    def volta(e,rc,n=5):
        w=.705*math.radians(ai)+e;a,b=z0-e,z1+e;pt=[]
        for cx,cz,g in ((w-rc,b-rc,0),(-w+rc,b-rc,90),(-w+rc,a+rc,180),(w-rc,a+rc,270)): pt+=[(cx+rc*c_(g+90*i/n),cz+rc*s_(g+90*i/n)) for i in range(n+1)]
        return pt
    q=Peca();H=Vector(C(.76,-ai-15,0));pr=[(.00,.15,.655),(.00,.15,.752),(.018,.16,.766),(.030,.165,.748),(.085,.19,.748),(.090,.19,.764),(.118,.20,.764),(.125,.20,.700)];an_=[volta(e,rc) for e,rc,_ in pr];n=len(an_[0])
    for (i0,i1,mt) in ((0,3,'latao'),(3,7,'chapaverde')): E.sup(q,mt,[[tuple(Vector(C(pr[j][2],an_[j][i%n][0]/.705*G2,an_[j][i%n][1]))-H) for j in range(i0,i1+1)] for i in range(n+1)],None,inv=False)
    meio=[((a[0]+b[0])/2,(a[1]+b[1])/2) for a,b in zip(an_[3],an_[4])];L=[0]
    for i in range(1,n+1): L.append(L[-1]+math.dist(meio[i%n],meio[i-1]))
    for j in range(34):
        s_r=L[-1]*(j+.5)/34;i=next(i for i in range(1,n+1) if L[i]>=s_r);u=(s_r-L[i-1])/(L[i]-L[i-1]);a,b=meio[i-1],meio[i%n];c=(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u);aa=c[0]/.705*G2;rebites(q,T(*(Vector(C(.748,aa,c[1]))-H))@R('Z',aa),[(0,0,0)],.012,'latao')
    for h in (.98,1.51,2.04):   # dobradicas a esquerda, trincos a direita
        cil(q,'latao',.022,h-.07,h+.07,10,T(0,0,0),b=.004);a=-ai-9;caixa(q,'ferro',-.06,-.012,h-.035,.05,.02,h+.035,.006,1,T(*(Vector(C(.772,a,0))-H))@R('Z',a));caixa(P,'ferro',-.05,-.015,h-.05,.03,.03,h+.05,.006,1,M@T(*C(.735,-ai-17,0))@R('Z',-ai-17))
        a=ai+11;t_=T(*(Vector(C(.765,a,h))-H))@R('Z',a);torno(q,'latao',[(.030,0),(.030,.03),(.014,.04),(.014,.06),(0,.062)],10,t_@R('X',90));caixa(q,'ferro',-.016,-.062,-.075,.016,-.045,.075,.006,1,t_@R('Y',25));caixa(P,'ferro',-.035,-.045,h-.05,.035,.03,h+.05,.006,1,M@T(*C(.735,ai+18,0))@R('Z',ai+18))
    movel('tampa%d'%k,tuple(M@H),E.vira(q,R('Z',an)))
    # torneira de escoar embaixo, com mancha; relogio do lado
    b=M@T(0,-.745,.24);caixa(P,'ferro',-.13,-.02,-.10,.13,.03,.10,.012,2,b@T(0,.0,0)) if 0 else None
    for s in (-1,1): tubo(P,'latao',[tuple(M@Vector(C(.70,s*78,.16))),tuple(M@Vector(C(.90,s*78,.16))),tuple(M@Vector(C(.90,s*78,1.05))),tuple(M@Vector(C(.70,s*78,1.05)))],.026,9,curva=.10);torno(P,'vermelho',[(.055,-.006),(.062,0),(.055,.006),(.048,0),(.055,-.006)],16,M@T(*C(.96,s*78,.62))@R('Z',s*78)@R('X',90));cil(P,'latao',.010,0,.07,8,M@T(*C(.90,s*78,.62))@R('Z',s*78)@R('X',90));[tubo(P,'vermelho',[tuple((M@T(*C(.96,s*78,.62))@R('Z',s*78)@R('X',90))@Vector(p)) for p in ((-.055*c_(g),-.055*s_(g),0),(.055*c_(g),.055*s_(g),0))],.005,5) for g in (0,90)]
def poste(P,x,y,a,rg,LU):
    """pedestal entre duas camaras: relogio, lampada de gaiola e tres chaves"""
    M=T(x,y,Z+.18)@R('Z',a);caixa(P,'ferro',-.20,-.13,0,.20,.13,.10,.012,1,M);caixa(P,'chapaverde',-.17,-.10,.10,.17,.10,1.46,.016,2,M);manometro(P,M@T(0,-.105,1.24),.10)
    for h in (.18,1.38): rebites(P,M,[(s*.145,-.101,h) for s in (-1,1)],.012)
    b=M@T(0,-.10,.96);torno(P,'latao',[(0,.0),(.055,0),(.058,.03),(.045,.035)],14,b@R('X',90));torno(P,'lampada',[(.028,.035),(.036,.06),(.036,.11),(.022,.135),(0,.14)],12,b@R('X',90))
    for g in range(0,360,60): tubo(P,'latao',[tuple(b@Vector(p)) for p in ((.050*c_(g),-.03,.050*s_(g)),(.052*c_(g),-.12,.052*s_(g)),(0,-.158,0))],.0035,5,curva=.03)
    torno(P,'latao',[(.0505,.086),(.0535,.090),(.0505,.094),(.0475,.090),(.0505,.086)],16,b@R('X',90));tela(P,M@T(0,-.1012,0),-.13,.13,.50,.80,'paine_a',.34,.0,.02,rg);p=M@Vector((0,-.24,.96));LU['I'].append((tuple(p),1.1,.03,(1,.52,.16)))
    for s in (-1,1): tubo(P,'latao',[tuple(M@Vector(p)) for p in ((s*.09,0,1.44),(s*.09,0,1.85+.2*(s>0)),(s*.09,.55,2.2+.2*(s>0)))],.022,8,curva=.12)
    COL.append([x,y,.26])
def L2(M,x,y): return tuple((M@Vector((x,y,0)))[:2])
