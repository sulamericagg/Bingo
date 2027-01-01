"""Corta a arte do titulo em camadas para animar: corpo, palpebras, braco, manga (pintada) e logo."""
import sys,numpy as np,cv2
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as G,label,binary_fill_holes,binary_dilation as D,binary_closing
from scipy.interpolate import PchipInterpolator as P
a=Image.open(sys.argv[1]).convert('RGB');O=sys.argv[2]+'/';A=np.asarray(a).astype(np.float32);H,L,_=A.shape;yy,xx=np.mgrid[0:H,0:L].astype(np.float32);lu=A.max(2)
def pol(p,f=1.):
    m=Image.new('L',(L*3,H*3),0);ImageDraw.Draw(m).polygon([(x*3,y*3) for x,y in p],fill=255);m=np.asarray(m.resize((L,H),Image.LANCZOS)).astype(np.float32)/255;return G(m,f) if f else m
def salva(n,rgb,al,cx,q=92):
    x0,y0,x1,y1=cx;im=np.dstack([np.clip(rgb,0,255),np.clip(al,0,1)*255]).astype(np.uint8)[y0:y1,x0:x1];Image.fromarray(im).save(O+n,quality=q,exact=True);print(n,cx)
maior=lambda m:(lambda l:l==np.argmax(np.bincount(l.ravel())[1:])+1)(label(m)[0])
# --- logo sem as garras
lg=pol([(0,455),(160,445),(1010,455),(1228,560),(1238,700),(1238,765),(1205,818),(1125,838),(1040,884),(985,941),(0,941)],0)>.5
dedos=pol([(150,380),(150,500),(196,503),(226,472),(262,462),(282,470),(290,560),(330,612),(345,530),(372,470),(392,470),(396,575),(434,632),(452,572),(458,470),(548,470),(548,575),(566,632),(606,566),(612,505),(655,545),(715,545),(745,500),(790,474),(900,470),(900,380)],0)>.5
garra=pol([(183,455),(186,498),(196,500),(208,470),(226,472),(236,440),(183,430)],0)>.5
dd=(pol([(286,440),(290,545),(328,606),(338,604),(338,530),(372,505),(372,440)],0)>.5)|(pol([(392,440),(394,565),(432,629),(442,626),(456,555),(456,440)],0)>.5)|(pol([(546,440),(546,565),(560,628),(574,624),(610,555),(612,440)],0)>.5)|garra
base=A.copy();base[(pol([(160,250),(960,250),(960,474),(790,478),(742,500),(712,545),(655,548),(560,548),(480,560),(400,548),(376,500),(286,490),(262,478),(160,452)],0)>.5)&~lg]=0
B=cv2.inpaint(np.clip(base,0,255).astype(np.uint8)[:,:,::-1],((dd&lg)*255).astype(np.uint8),7,cv2.INPAINT_TELEA)[:,:,::-1].astype(np.float32)
pele=(pol([(262,470),(286,440),(600,440),(660,545),(620,560),(550,560),(470,566),(380,560),(372,510)],0)>.5)
fora=pol([(570,440),(570,530),(600,577),(655,568),(706,556),(716,520),(742,494),(790,473),(925,470),(975,462),(975,440)],0)>.5
for q in([(165,430),(165,462),(250,462),(250,430)],[(276,430),(276,503),(318,488),(348,470),(348,430)],[(395,540),(395,572),(460,572),(460,540)],[(540,540),(540,573),(605,573),(605,540)]): fora|=pol(q,0)>.5
ml=lg&(B.max(2)>9)&~fora;ml=maior(binary_closing(ml,iterations=2));salva('logo.webp',B,G(ml.astype(np.float32),.8),(0,440,1260,900))
# --- corpo
c=A.copy();lg2=lg|(D(lg,iterations=12)&(xx>1160));zona=lg2&(xx>1000)&D(~lg2&(lu>12)&(xx>1000),iterations=26)
c=cv2.inpaint(np.clip(c,0,255).astype(np.uint8)[:,:,::-1],(zona*255).astype(np.uint8),5,cv2.INPAINT_TELEA)[:,:,::-1].astype(np.float32)
z3=G(zona.astype(np.float32),2)[...,None];l1=G(c,(2,2,0)).mean(2,keepdims=True);c=c*(1-z3)+l1*.85*np.array([1.1,.95,.95])*z3
m=(c.max(2)>9)&(xx>975)&(~lg2|zona);m|=pol([(1015,941),(1050,885),(1235,832),(1330,705),(1420,700),(1560,470),(1672,520),(1672,941)],0)>.5;pad=np.pad(binary_closing(m,iterations=4),((0,40),(0,40)),mode='edge');m=binary_fill_holes(maior(pad))[:H,:L]
# pupilas saem da foto (o jogo desenha, para poderem olhar)
for ex,ey in((1222.6,327.5),(1396.7,271)):
    w=np.exp(-(((xx-ex)**2+(yy-ey)**2)/(2*17**2))**2)[...,None];c=c*(1-w)+np.array([2,1,1])*w
salva('corpo.webp',c,G(m.astype(np.float32),.9),(972,0,L,H))
# --- palpebras: cor da pele fechada + mascara + altura
X0,Y0,X1,Y1=1150,190,1470,370;cor=np.zeros((H,L,3),np.float32);mk=np.zeros((H,L),np.float32);vv=np.zeros((H,L),np.float32);rng=np.random.default_rng(3)
hp=A[60:200,1180:1330]-G(A[60:200,1180:1330],(4,4,0));hp=np.pad(hp,((0,140),(0,150),(0,0)),mode='reflect')
for ex,ey,rx,ry,inc in((1228,326,62,40,.10),(1400,272,58,46,-.28)):
    s=(c.max(2)<30)&(((xx-ex)/rx)**2+((yy-ey-inc*(xx-ex))/ry)**2<1.25);s=maior(s);s=D(s,iterations=3);col=np.where(s.any(0))[0];tp=np.array([np.where(s[:,k])[0].min() for k in col],np.float32);bt=np.array([np.where(s[:,k])[0].max() for k in col],np.float32);tp=np.polyval(np.polyfit(col,tp,2),col);bt=np.polyval(np.polyfit(col,bt,3),col)
    w0,w1=col[0],col[-1];print('olho',w0,w1,tp.min(),bt.max())
    T=np.interp(xx[0],col,tp);Bt=np.interp(xx[0],col,bt);u=np.clip((xx-w0)/(w1-w0),0,1);v=(yy-T)/np.maximum(Bt-T,4)
    r=(u-.45)*2;sh=.36+.72*np.clip(1-((v-.62)/.62)**2,0,1)*(1-.55*r*r);sh*=1-.25*np.clip(u-.5,0,1)*2
    for k,am in((.30,.20),(.42,.10)): sh*=1-am*np.exp(-((v-k-.10*r*r)/.035)**2)
    sh*=1-.72*np.exp(-((v-.97)/.05)**2);k=np.array([118,74,58],np.float32)*sh[...,None]+hp[(yy.astype(int)%280),(xx.astype(int)%300)]*.3
    g=G(s.astype(np.float32),1.6);z=g>.004;cor[z]=k[z];mk=np.maximum(mk,g);q=(xx>w0-14)&(xx<w1+14)&(yy>ey-80)&(yy<ey+80);vv[q]=v[q]
cor[mk<.004]=cor[mk>.5].mean(0);e=np.concatenate([cor[Y0:Y1,X0:X1],np.dstack([mk*255,np.clip(vv*.5+.25,0,1)*255,mk*0])[Y0:Y1,X0:X1]],1);Image.fromarray(np.clip(e,0,255).astype(np.uint8)).save(O+'palpebra.png')
# --- mao e manga original
mao=[(165,395),(186,430),(184,455),(185,475),(190,495),(195,481),(201,465),(222,466),(241,455),(251,432),(270,429),(289,430),(287,455),(291,492),(296,520),(303,545),(315,575),(329,599),(329,570),(327,537),(337,526),(343,490),(344,450),(352,432),(400,440),(400,470),(396,500),(398,530),(402,562),(412,586),(432,626),(438,600),(442,579),(449,545),(450,500),(453,452),(500,441),(540,455),(552,480),(555,510),(551,545),(553,570),(563,579),(564,623),(575,610),(588,578),(599,562),(607,525),(604,500),(612,509),(640,523),(655,535),(700,538),(716,530),(736,500),(770,474),(820,466),(900,466),(960,470),(960,250),(165,250)]
mm=pol(mao,.7);al=np.maximum(mm*np.clip((lu-3)/16,0,1),mm*np.clip(G((lu>14).astype(np.float32),3)*1.6-.5,0,1));al*=1-np.clip((xx-850)/60,0,1);salva('braco.webp',A,al,(150,270,950,640))
# --- continuacao da manga ate o ombro
S=np.linspace(0,1,2600);V=np.linspace(-.02,1,1500);ks=np.linspace(0,1,7)
T=[P(ks,q)(S) for q in zip((650,343),(790,409),(925,474),(1045,546),(1128,640),(1180,738),(1222,812))];Bo=[P(ks,q)(S) for q in zip((632,540),(680,650),(745,760),(820,860),(900,950),(1000,985),(1110,1005))]
sm=np.full((H,L),-1,np.float32);vm=np.full((H,L),-1,np.float32)
for v in V: px=(T[0]*(1-v)+Bo[0]*v).round().astype(int);py=(T[1]*(1-v)+Bo[1]*v).round().astype(int);o=(px>=0)&(px<L)&(py>=0)&(py<H);sm[py[o],px[o]]=S[o];vm[py[o],px[o]]=v
f=sm>=0;ok=binary_closing(f,iterations=2);wg=G(f.astype(np.float32),1.2)+1e-6;sm=np.where(f,sm,G(np.where(f,sm,0),1.2)/wg);vm=np.where(f,vm,G(np.where(f,vm,0),1.2)/wg)
real=(al>.95)&(xx>690)&(xx<840)&ok;bins=np.linspace(0,.6,25);pr=[];vc=[]
for i in range(24):
    q=real&(vm>=bins[i])&(vm<bins[i+1])
    if q.sum()>40: pr.append(np.median(A[q],0));vc.append((bins[i]+bins[i+1])/2)
pr=np.array(pr);vc=np.array(vc);print('perfil',[(round(float(x),2),p.astype(int).tolist()) for x,p in zip(vc[::3],pr[::3])])
K=np.dstack([np.interp(vm,np.append(vc,[1.]),np.append(G(pr[:,i],1),pr[-1,i]*.45)) for i in range(3)])
dob=0
for s0,v0,inc,lar,am in((.50,.1,.20,.016,.5),(.56,.0,.10,.02,-.42),(.63,.1,-.02,.018,.5),(.70,.05,-.10,.02,-.38),(.80,.1,-.16,.022,.4),(.42,.2,.26,.018,-.3)): dob=dob+am*np.exp(-((sm-s0-inc*(vm-v0))/lar)**2)*np.exp(-((vm-.25)/.33)**2)
K=K*np.clip(1+dob,.3,1.8)[...,None]*(1+.25*np.exp(-((sm-.55)/.2)**2))[...,None]
t=A[412:472,700:768];t=t-G(t,(3,3,0));t=np.pad(t,((0,60),(0,68),(0,0)),mode='symmetric');K+=t[yy.astype(int)%120,xx.astype(int)%136]*np.clip(1.1-vm,.3,1)[...,None]*.9
bor=np.exp(-(np.clip(vm,0,1)/.011)**2)*(.75+.25*np.sin(sm*40));K+=bor[...,None]*np.array([120,62,34])*(1-.6*np.clip((sm-.7)/.3,0,1))[...,None]
ma=G((ok&(vm>=0)).astype(np.float32),.9)*(1-np.clip((sm-.80)/.16,0,1)**1.2);salva('manga.webp',K,ma,(620,330,1260,H))
