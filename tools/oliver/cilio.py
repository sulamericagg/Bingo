from base import *
from PIL import Image,ImageDraw
from scipy.spatial import cKDTree
Q,T,UV,M=le();F,G,O=tri(Q,T);V=np.load(Vv+'ajuste2.npz')['V'];f=M[O]=='M_EyeLashes';v_=F[f].ravel();g=UV[G[f].ravel()].copy();g[:,0]-=6
kd=cKDTree(V[:9409]);d,_=kd.query(V[v_]);S_=1024;im=Image.new('L',(S_*2,S_*2),0);D=ImageDraw.Draw(im);rg=np.random.default_rng(8)
lin=[];
for c in range(2):
    for r in range(6):
        k=(g[:,0]>=c*.5)&(g[:,0]<c*.5+.5)&(g[:,1]>.005+r*.166)&(g[:,1]<.171+r*.166);b0,b1=g[k].min(0),g[k].max(0)
        lo=d[k&(g[:,1]<b0[1]+.02)].mean();hi=d[k&(g[:,1]>b1[1]-.02)].mean();yv=V[v_][k][:,1].mean();rz=b1[1] if hi<lo else b0[1];tp=b0[1] if hi<lo else b1[1];lin.append((c,r,round(lo,2),round(hi,2),round(yv,2)))
        cima=yv>3.42;n=30 if cima else 26
        for i in range(n):
            u=b0[0]+(b1[0]-b0[0])*((i+.5+rg.normal(0,.28))/n);L=(.62+.38*rg.random())*(1 if cima else .8);du=rg.normal(0,.006)+(u-(b0[0]+b1[0])/2)*.05;P=[]
            for t in np.linspace(0,1,9): P.append((u+du*t**1.6,rz+(tp-rz)*L*t))
            for j,(p,q) in enumerate(zip(P[:-1],P[1:])): D.line([(p[0]*S_*2,(1-p[1])*S_*2),(q[0]*S_*2,(1-q[1])*S_*2)],fill=255,width=max(1,int(round(7.5*(1-j/8.5)))))
print(lin);im=im.resize((S_,S_),Image.LANCZOS);o=Image.merge('RGBA',[Image.new('L',(S_,S_),c) for c in (22,15,12)]+[im]);o.save(Vv+'o/cilio.png')
