"""Monta B101 (recepcao), corredor e B102 (peneira) seguindo a planta tecnica.
A = recepcao+corredor, B = peneira. Moveis (alavanca, catracas, volantes...) ficam em objetos separados."""
import math,random
from geo import *
def arco(cx,cy,r,a0,a1,n=8): return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def sentido(pts): return pts
def monta():
    random.seed(7);O={};L={'A':[],'B':[]}   # objetos, lampadas (pos, forca, raio, cor)
    AMB=(1,.70,.40);QUE=(1,.78,.52)
    def movel(nome,pos,P): O[nome]=(P,pos)
    # ------------------------------------------------ RECEPCAO
    P=Peca();E=P
    per=[(18,0),(0,0),(0,13.5)]+[(p[0],p[1]) for p in arco(2.5,13.5,2.5,180,90)][1:]+[(15.5,16)]+arco(15.5,13.5,2.5,90,0)[1:]+[(18,0)]
    # parede(): interior a esquerda => andar anti-horario visto de cima eh (0,0)->(18,0)->... ; aqui invertido na funcao
    per=per[::-1]
    comp=[0.]
    for i in range(1,len(per)): comp.append(comp[-1]+math.dist(per[i],per[i-1]))
    faixas=[(0,.32,'azulvinho'),(.32,1.28,'azulejo'),(1.28,1.5,'azulvinho'),(1.5,3.45,'azulejo'),(3.45,3.72,'azulvinho'),(3.72,4,'reboco')]
    # leste comeca em s=0 (18,0)->(18,13.5): vao em y 6.5..9.5
    parede(P,per,faixas,[(6.5,9.5,0,3.0)])
    tot=comp[-1]
    for z,r in ((1.28,.012),(1.5,.012),(3.45,.014)): 
        pp=[]
        for (x,y) in per: 
            cx,cy=(x-9)*.9987+9,(y-8)*.9985+8;pp.append((cx,cy,z))
        # corta no vao
        if z<3: tubo(P,'latao',[(17.985,9.6,z)]+pp[1:-1]+[(17.985,.01,z),(17.985,6.4,z)],r,6,curva=.01,seg=1)
        else: tubo(P,'latao',pp,r,6,curva=.01,seg=1)
    # piso em faixas: 3 listras creme ate a catraca
    ys=[0,7.05,7.35,7.72,8.28,8.65,8.95,16];mt=['terrazzo','terracreme']*4
    for i in range(7):
        for k in range(9): quad(P,mt[i],(k*2,ys[i],0),(k*2+2,ys[i],0),(k*2+2,ys[i+1],0),(k*2,ys[i+1],0))
    # teto com rombo
    bm=bmesh.new();n=26;rg=random.Random(4);H=[];cx,cy=7.6,5.4
    for k in range(n):
        a=2*math.pi*k/n;r=(1.75+.35*math.sin(2*a+1)+rg.uniform(-.22,.22));H.append((cx+r*1.15*math.cos(a),cy+r*math.sin(a)))
    ext=[(0,0),(18,0),(18,13.5)]+arco(15.5,13.5,2.5,0,90)[1:]+[(2.5,16)]+arco(2.5,13.5,2.5,90,180)[1:]
    ve=[bm.verts.new((*p,4)) for p in ext];vh=[bm.verts.new((*p,4)) for p in H];ed=[]
    for V in (ve,vh):
        for i in range(len(V)): ed.append(bm.edges.new((V[i],V[(i+1)%len(V)])))
    bmesh.ops.triangle_fill(bm,use_beauty=True,use_dissolve=False,edges=ed);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    for f in bm.faces:
        if f.normal.z>0: f.normal_flip()
    import geo;geo._bm(P,bm,'concreto',None)
    for k in range(n):  # borda quebrada da laje (.45m), com camadas
        a,b=H[k],H[(k+1)%n];ex=lambda p,z,q:(cx+(p[0]-cx)*q,cy+(p[1]-cy)*q,z)
        quad(P,'concreto',ex(a,4,1),ex(b,4,1),ex(b,4.2,1.07),ex(a,4.2,1.07));quad(P,'tijolo',ex(a,4.2,1.07),ex(b,4.2,1.07),ex(b,4.45,.99),ex(a,4.45,.99))
        quad(P,'azulejo',ex(a,4.45,.99),ex(b,4.45,.99),ex(b,4.47,1.25),ex(a,4.47,1.25))
    sala=[(cx-3.4,cy-3),(cx+3.4,cy-3),(cx+3.4,cy+3),(cx-3.4,cy+3)]
    for i in range(4): a,b=sala[i],sala[(i+1)%4];quad(P,'reboco',(*b,4.45),(*a,4.45),(*a,7.6),(*b,7.6))
    quad(P,'azulejo',(cx-3.4,cy-3,4.46),(cx-2.2,cy-3,4.46),(cx-2.2,cy+3,4.46),(cx-3.4,cy+3,4.46));quad(P,'azulejo',(cx+2.3,cy-3,4.46),(cx+3.4,cy-3,4.46),(cx+3.4,cy+3,4.46),(cx+2.3,cy+3,4.46))
    for k in range(15):  # vergalhoes
        a=rg.uniform(0,6.28);r=1.9;x,y=cx+r*1.12*math.cos(a),cy+r*math.sin(a);d=rg.uniform(.25,.95);q=rg.uniform(.05,.4)
        tubo(P,'ferro',[(x+.2*math.cos(a),y+.2*math.sin(a),4.1),(x-q*.6*math.cos(a),y-q*.6*math.sin(a),4.05),(x-q*math.cos(a+.6),y-q*math.sin(a+.6),4.05-d*.5),(x-q*1.3*math.cos(a+.3),y-q*1.3*math.sin(a+.3),4.0-d)],.011,6,curva=.15)
    # entulho sob o rombo
    lj=[(7.0,5.0,.18,1.9,1.35,.26),(8.6,4.3,.16,1.3,1.0,.24),(6.0,6.0,.14,1.05,.8,.22),(8.3,6.3,.12,.8,.6,.2)]
    for i,(x,y,z,a,b,c) in enumerate(lj): pedra(P,'concreto',x,y,z,a,b,c,100+i,22)
    monte(P,'concreto',7.4,5.1,1.75,.34,3,28,7)
    for i in range(85):
        a=rg.uniform(0,6.28);r=abs(rg.gauss(0,1.15))+.3;s=max(.05,rg.uniform(.07,.34)*(1.3-r*.28));pedra(P,rg.choice(['concreto','concreto','tijolo','azulejo']),7.4+r*1.15*math.cos(a),5.2+r*math.sin(a),s*.28+max(0,.24-r*.13),s,s*rg.uniform(.6,1),s*rg.uniform(.4,.8),200+i,12)
    for i in range(7): x,y=7.4+rg.uniform(-1.4,1.4),5.2+rg.uniform(-1.2,1.2);tubo(P,'ferro',[(x,y,.1),(x+rg.uniform(-.5,.5),y+rg.uniform(-.5,.5),.5+rg.random()*.35),(x+rg.uniform(-.9,.9),y+rg.uniform(-.9,.9),.22)],.011,6,curva=.3)
    # balcao art deco: caminho arredondado, frente voltada para -y
    B=lambda o:[(5.2+o,14.3)]+[(5.2+o,13.25-0)]+[(p[0],p[1]) for p in arco(6.2,13.25,1.0-o,180,270,7)][1:]+arco(11.8,13.25,1.0-o,270,360,7)+[(12.8-o,14.3)]
    def saia(o,z0,z1,mat):
        p=B(o);acc=0;e=ESC[mat]
        for i in range(len(p)-1): d=math.dist(p[i],p[i+1]);quad(P,mat,(*p[i],z0),(*p[i+1],z0),(*p[i+1],z1),(*p[i],z1),[(acc/e,z0/e),((acc+d)/e,z0/e),((acc+d)/e,z1/e),(acc/e,z1/e)]);acc+=d
    saia(.07,0,.14,'granito');saia(.05,.14,.98,'marfim')
    for z in (.15,.62,.72,.82,.95): tubo(P,'latao',[(*p,z) for p in B(.045)],.011 if z>.2 else .018,6,curva=.01,seg=1)
    saia(-.03,.98,1.05,'granito')
    q=B(-.03);w=B(.55)
    for i in range(len(q)-1): quad(P,'granito',(*q[i],1.05),(*q[i+1],1.05),(*w[i+1],1.05),(*w[i],1.05));quad(P,'marfim',(*w[i],1.05),(*w[i+1],1.05),(*w[i+1],0),(*w[i],0))
    caixa(P,'vinho',7.5,12.27,.17,10.5,12.32,.92,.02);leque(P,'latao',1.7,T(9,12.268,.24)@R('X',90),esp=.022)
    for x in (7.5,10.5): cil(P,'latao',.02,.15,.94,8,T(x,12.27,0))
    # sobre o balcao
    cil(P,'latao',.1,1.05,1.075,20,T(6.5,12.75,0),b=.008);tubo(P,'latao',[(6.5,12.75,1.07),(6.5,12.75,1.42),(6.62,12.68,1.52),(6.74,12.6,1.5)],.011,8,curva=.08)
    torno(P,'latao',[(.02,.13),(.09,.11),(.155,.03),(.16,0),(.15,.0),(.085,.095),(0,.11)],20,T(6.76,12.6,1.40));torno(P,'lampada',[(.03,.07),(.04,.03),(.03,-.005),(0,-.012)],10,T(6.76,12.6,1.42));L['A'].append(((6.76,12.6,1.37),6,.04,QUE))
    caixa(P,'madeira',8.0,12.55,1.05,8.36,12.8,1.075,.004);caixa(P,'marfim',8.02,12.57,1.075,8.34,12.78,1.095,.003)
    torno(P,'latao',[(0,.075),(.012,.075),(.014,.06),(.045,.052),(.06,.03),(.064,.012),(.07,.01),(.07,0),(0,0)],20,T(10.05,12.55,1.05))
    # validador/impressora de bilhete
    M=T(11.0,12.75,1.05);caixa(P,'vinho',-.19,-.15,0,.19,.17,.05,.012,2,M)
    vs=[];nn=9
    for sx in (-.16,.16):
        for k in range(nn+1): a=math.pi*k/nn;vs.append((sx,-.0+.14*-math.cos(a),.2+.13*math.sin(a)))
        vs+=[(sx,.14,.05),(sx,-.14,.05)]
    N=nn+3;fs=[(i,(i+1)%N,N+(i+1)%N,N+i) for i in range(N)]+[tuple(range(N))[::-1],tuple(range(N,2*N))];vw=[tuple(M@Vector(v)) for v in vs];P.add(vw,fs,[uvcaixa(vw,f,'vinho') for f in fs],'vinho')
    for sx in (-.165,.165): tubo(P,'latao',[tuple(M@Vector((sx,.14*-math.cos(math.pi*k/9),.2+.13*math.sin(math.pi*k/9)))) for k in range(10)],.012,6,curva=.01,seg=1)
    caixa(P,'latao',-.09,-.165,.11,.09,-.13,.17,.006,1,M);caixa(P,'borracha',-.065,-.168,.132,.065,-.15,.148,0,1,M);cil(P,'latao',.045,0,.03,14,M@T(.17,0,.2)@R('Y',90));tubo(P,'latao',[tuple(M@Vector(v)) for v in ((.2,0,.2),(.2,-.1,.26))],.01,6);cil(P,'marfim',.02,0,.07,10,M@T(.2,-.1,.26)@R('Y',90))
    # escaninho atras do balcao
    M=T(5.98,15.72,1.55)
    for k in range(6): caixa(P,'madeira',k*.36-.015,0,0,k*.36+.015,.27,1.1,.004,1,M)
    for k in range(5): caixa(P,'madeira',0,0,k*.27,1.8,.27,k*.27+.025,.004,1,M)
    quad(P,'madeira',*[tuple(M@Vector(v)) for v in ((0,.26,0),(1.8,.26,0),(1.8,.26,1.1),(0,.26,1.1))])
    for k in range(9): a,b=rg.randrange(5),rg.randrange(4);caixa(P,'marfim',a*.36+.05,.04,b*.27+.025,a*.36+.05+rg.uniform(.1,.24),.2,b*.27+.03+rg.uniform(.01,.06),.002,1,M)
    # sol, murais, cornetas
    M=T(9,15.985,2.5)@R('X',90);torno(P,'latao',[(1.02,.0),(1.02,.06),(.98,.07),(.955,.05)],48,M)
    n=48;vs=[(0,0,.045)];uv=[]
    for k in range(n): a=2*math.pi*k/n;vs.append((.96*math.cos(a),.96*math.sin(a),.045))
    U=lambda v:(.5+v[0]/2.0,.5+v[1]/2.0);fs=[(0,1+k,1+(k+1)%n) for k in range(n)];P.add(vs,fs,[[U(vs[i]) for i in f] for f in fs],'art_sol',M)
    n=36;m=12;vs=[(0,0,.29)]
    for i in range(1,m+1):
        t=i/m*math.pi/2
        for k in range(n):
            a=2*math.pi*k/n;r=.515*math.sin(t);x,y=r*math.cos(a),r*math.sin(a);z=.05+.24*math.cos(t)
            g=lambda x0,y0,sx,sy:math.exp(-((x-x0)/sx)**2-((y-y0)/sy)**2)
            z+=.075*g(0,-.0,.055,.13)+.03*(g(-.24,-.03,.11,.09)+g(.24,-.03,.11,.09))-.022*(g(-.18,.09,.09,.04)+g(.18,.09,.09,.04))-.035*g(0,-.235,.16,.035)+.02*g(0,-.33,.12,.05);vs.append((x,y,z))
    fs=[(0,1+k,1+(k+1)%n) for k in range(n)]+[(1+i*n+k,1+(i+1)*n+k,1+(i+1)*n+(k+1)%n,1+i*n+(k+1)%n) for i in range(m-1) for k in range(n)]
    P.add(vs,fs,[[U(vs[i]) for i in f] for f in fs],'art_sol',M)
    def painel(mat,x0,x1,z0,z1,y=15.985):
        quad(P,mat,(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1),[(0,0),(1,0),(1,1),(0,1)])
        for a,b in (((x0,z0),(x1,z0)),((x1,z0),(x1,z1)),((x1,z1),(x0,z1)),((x0,z1),(x0,z0))): tubo(P,'latao',[(a[0],y,a[1]),(b[0],y,b[1])],.018,6)
    painel('art_mural_cacau',3.0,5.9,1.55,3.4);painel('art_mural_choco',12.2,14.1,1.55,3.4)
    for x,s in ((7.25,-1),(10.75,1)): tubo(P,'latao',[(x,15.98,2.85),(x,15.7,2.85),(x,15.6,3.0)],.022,8);cil(P,'latao',.07,0,.03,14,T(x,15.98,2.85)@R('X',90));corneta(P,x,15.5,3.08,(s*.45,-1,-.12))
    # caixa da alavanca na parede oeste
    caixa(P,'vinho',.0,9.35,1.0,.26,10.25,2.05,.045,3);caixa(P,'vinho',.25,9.43,1.08,.275,10.17,1.97,.012,2);caixa(P,'latao',.27,9.71,1.4,.295,9.89,1.72,.006,1)
    leque(P,'latao',.36,T(.277,9.8,1.77)@R('Z',90)@R('X',90),esp=.012)
    for y in (9.47,10.13):
        for z in (1.12,1.93): cil(P,'latao',.018,0,.012,10,T(.274,y,z)@R('Y',90))
    for y in (9.55,9.8,10.05):
        for z0,z1 in ((0,1.02),(2.03,4)): tubo(P,'vinho',[(.12,y,z0),(.12,y,z1)],.055,12);torno(P,'latao',[(.06,-.04),(.07,-.04),(.07,.04),(.06,.04)],14,T(.12,y,.5 if z0==0 else 2.35))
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
    # porta trancada (sul) soterrada
    caixa(P,'ferro',7.8,.0,0,10.2,.08,2.45,.02);
    for k in range(2): x=7.95+k*1.07;caixa(P,'petroleo',x,.05,.05,x+1.02,.13,2.35,.015);caixa(P,'latao',x+(.9 if k==0 else .04),.13,1.0,x+(.98 if k==0 else .12),.17,1.25,.01)
    for i in range(16): s=rg.uniform(.2,.75);pedra(P,rg.choice(['concreto','tijolo','concreto']),9+rg.gauss(0,.75),.45+rg.random()*.5,s*.3+rg.random()*.35,s,s*.8,s*.6,400+i,14)
    # bancos, lixeiras, estante, malas
    for x in (2.2,): 
        for k in range(5): caixa(P,'madeira',1.2,1.2+k*.1,.44,3.4,1.28+k*.1,.475,.006)
        for k in range(3): caixa(P,'madeira',1.2,1.06,.58+k*.12,3.4,1.09,.67+k*.12,.006)
        for xx in (1.4,3.2): tubo(P,'ferro',[(xx,1.1,0),(xx,1.07,.95)],.02,8);tubo(P,'ferro',[(xx,1.65,0),(xx,1.65,.44),(xx,1.1,.44)],.02,8)
    for x,y in ((4.55,13.9),(13.6,14.6)): torno(P,'vinho',[(0,.02),(.2,.0),(.23,.04),(.26,.72),(.28,.74),(.28,.77),(.24,.77),(.22,.1),(0,.09)],20,T(x,y,0))
    # tubulacao no teto ate o corredor
    for k,(r,m) in enumerate(((.05,'vinho'),(.035,'latao'),(.06,'vinho'),(.03,'ferro'),(.045,'petroleo'))): y=9.75+k*.15;tubo(P,m,[(.12,9.8,3.86-.0*k),(1.2,y,3.8),(17.6,y,3.8),(18.2,8.6+k*.12,2.86 if 0 else 3.8)],r,10,curva=.25)
    for x in range(2,18,2): caixa(P,'ferro',x-.02,9.6,3.7,x+.02,10.5,3.725,.004);tubo(P,'ferro',[(x,9.62,3.7),(x,9.62,4)],.01,5);tubo(P,'ferro',[(x,10.48,3.7),(x,10.48,4)],.01,5)
    # luzes
    for x,y in ((11.8,8.0),(5.0,11.4),(13.4,12.4)): luminaria(P,P,x,y,3.79);L['A'].append(((x,y,3.55),34,.09,AMB))
    for x,y,nx,ny in ((.0,3.4,1,0),(.0,12.2,1,0),(17.98,12.0,-1,0),(17.98,4.6,-1,0)): luminaria(P,P,x,y,2.35,(nx,ny));L['A'].append(((x+nx*.2,y+ny*.2,2.33),10,.06,AMB))
    # moldura do vao em azulejo
    for y in (6.5,9.5): caixa(P,'azulvinho',17.86,y-.16,0,18.3,y+.16,3.16,.05,3)
    caixa(P,'azulvinho',17.861,6.34,2.98,18.299,9.66,3.3,.05,3)
    painelplaca=lambda mat,a,b,c,d:quad(P,mat,a,b,c,d,[(0,0),(1,0),(1,1),(0,1)])
    painelplaca('art_placa_cacau',(17.85,8.85,3.36),(17.85,7.15,3.36),(17.85,7.15,3.95),(17.85,8.85,3.95))
    # ------------------------------------------------ CORREDOR x18..26
    fx=[(0,.32,'azulvinho'),(.32,1.6,'azulejo'),(1.6,1.82,'azulvinho'),(1.82,3.0,'reboco')]
    parede(P,[(18.3,6.5),(26,6.5)][::1],fx);parede(P,[(26,9.5),(18.3,9.5)],fx)
    for i in range(7):
        a,b=max(ys[i],6.5),min(ys[i+1],9.5)
        if b>a:
            for k in range(4): quad(P,mt[i],(18+k*2,a,0),(20+k*2,a,0),(20+k*2,b,0),(18+k*2,b,0))
    for k in range(4): quad(P,'concreto',(18+k*2,9.5,3),(20+k*2,9.5,3),(20+k*2,6.5,3),(18+k*2,6.5,3))
    for k,(r,m) in enumerate(((.06,'vinho'),(.04,'latao'),(.07,'vinho'),(.04,'petroleo'))): tubo(P,m,[(18.1,8.6+k*.17,2.84),(26.3,8.6+k*.17,2.84)],r,10)
    for x in (20.5,23.6): luminaria(P,P,x,7.4,2.82);L['A'].append(((x,7.4,2.58),13,.08,AMB))
    for i,(mat,x) in enumerate((('art_cartaz29',19.6),('art_retrato',21.9),('art_mapa',24.2))):
        w=.42 if i!=2 else .5;y=9.485;quad(P,mat,(x-w,y,1.2),(x+w,y,1.2),(x+w,y,1.2+2*w*1.38),(x-w,y,1.2+2*w*1.38),[(0,0),(1,0),(1,1),(0,1)])
        for a,b in (((x-w,1.2),(x+w,1.2)),((x+w,1.2),(x+w,1.2+2.76*w)),((x+w,1.2+2.76*w),(x-w,1.2+2.76*w)),((x-w,1.2+2.76*w),(x-w,1.2))): tubo(P,'madeira',[(a[0],y,a[1]),(b[0],y,b[1])],.024,6)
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
    parede(P,[(26,16),(26,0)],fx,[(6.5,9.5,0,3.0)]);parede(P,[(56,0),(56,16)],fx,[(6.5,9.5,0,3.0),(10.2,13.4,.9,2.3)])
    for z in (2.35,3.0): 
        for a,b in (((56,15.98),(26,15.98)),((26,.02),(56,.02)),((26.02,16),(26.02,0)),((55.98,0),(55.98,16))): tubo(P,'latao',[(*a,z),(*b,z)],.016,6)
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
            sy=1 if y<8 else -1;tubo(P,'ferro',[(x,y+sy*.1,3.3),(x,y+sy*1.1,4.32)],.06,6);sx=1 if x<41 else -1;tubo(P,'ferro',[(x+sx*.1,y,3.3),(x+sx*1.0,y,4.32)],.06,6)
    # bocal do chuveiro e ralo
    M=T(tx,8,0);torno(P,'ferro',[(.62,4.5),(.62,4.05),(.7,4.0),(.72,3.98),(.98,3.92),(1.02,3.88),(1.02,3.72),(.98,3.68),(.9,3.68)],32,M);torno(P,'xadrez',[(.92,3.7),(.0,3.7)],32,M)
    for i in range(7):
        for k in range(max(1,i*6)): r=i*.135;a=2*math.pi*k/max(1,i*6);torno(P,'latao',[(.022,3.705),(.026,3.66),(.012,3.655)],6,M@T(r*math.cos(a),r*math.sin(a),0))
    for k in range(24): a=k*math.pi/12;cil(P,'latao',.022,3.78,3.84,6,M@T(1.03*math.cos(a),1.03*math.sin(a),0)@R('X',0))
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
        tubo(P,'latao',[(x0,y,0),(x0,y,1.0),(x1,y,cz+1.05)],.022,8,curva=.06);tubo(P,'latao',[(x0,y,.55),(x1,y,cz+.58)],.014,6)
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
    tubo(P,'latao',[(33.15,15.93,1.6),(33.15,15.93,7.5),(40.2,15.5,7.5),(40.2,9.2,4.2)],.014,6,curva=.2)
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
    # paletes com sacos
    def palete(x,y,rz=0,h=3,seed=0):
        M=T(x,y,0)@R('Z',rz)
        for k in range(5): caixa(P,'madeira',-.6+k*.26,-.5,.11,-.6+k*.26+.18,.5,.135,.004,1,M)
        for k in range(3): caixa(P,'madeira',-.6,-.5+k*.45,.0,.62,-.5+k*.45+.09,.11,.004,1,M)
        for z in range(h):
            for i,(a,b,r) in enumerate(((-.33,-.25,0),(-.33,.25,0),(.36,0,90)) if z%2==0 else ((.33,-.25,0),(.33,.25,0),(-.36,0,90))): p=M@Vector((a,b,.135+z*.225));saco(P,p.x,p.y,p.z,rz+r,1.,seed*31+z*7+i)
    for i,(x,y,r,h) in enumerate(((30.6,14.9,4,4),(36.0,11.9,20,5),(35.6,3.4,-12,5),(46.6,11.2,8,5),(47.2,3.6,-20,5),(33.0,1.0,3,3),(37.6,.9,-4,4),(54.6,1.2,5,4),(38.2,15.1,2,3),(44.0,15.2,-5,3))): palete(x,y,r,h,i)
    for x,y in ((31.45,14.4),(36.9,12.5),(47.4,10.5)): saco(P,x,y,0,random.uniform(0,90),1.1,int(x),True);monte(P,'cacau',x,y,.2,.1,int(x),14,4,.7)
    for x,y,r,h in ((31.9,13.7,.75,.2),(36.4,10.9,.8,.18),(48.1,12.6,1.,.22),(34.5,2.6,.9,.2),(52.9,12.8,1.,.3),(28.0,11.9,.9,.24)): monte(P,'cacau',x,y,r,h,int(x*3),26,7)
    for x,y in ((27.0,5.4),(27.0,4.6),(48.9,14.9),(55.2,4.5),(55.3,5.4),(43.6,.8)): torno(P,random.choice(['petroleo','ferro','petroleo']),[(0,.0),(.29,.0),(.3,.02),(.29,.05),(.29,.29),(.305,.31),(.29,.33),(.29,.58),(.305,.6),(.29,.62),(.29,.85),(.3,.88),(.27,.88),(.265,.86),(0,.86)],20,T(x,y,0))
    # torrador ao fundo
    M=T(54.6,10.2,0) ; torno(P,'petroleo',[(0,-.8),(.62,-.8),(.68,-.72),(.68,.72),(.62,.8),(0,.8)],26,T(54.3,2.9,1.15)@R('X',90))
    for y in (2.35,3.45): caixa(P,'ferro',53.8,y-.08,0,54.8,y+.08,.65,.02)
    for y in (2.4,2.9,3.4): torno(P,'latao',[(.675,-.03),(.7,-.03),(.7,.03),(.675,.03)],26,T(54.3,y,1.15)@R('X',90))
    tubo(P,'ferro',[(54.3,2.9,1.8),(54.3,2.9,7.9)],.16,14)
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
