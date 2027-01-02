"""gel: gotas e fios das orelhas, escorridos sobre a pele e contas; malha propria, pode ser desligada"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cabelo import *
def gel(det=1):
    V=[];N=[];F=[];rng=np.random.RandomState(21);T3=BVHTree.FromPolygons([Vector(p) for p in P1],[tuple(int(i) for i in f) for f in F1q])
    def tubo(C,R,lados=6,achat=None):
        C=np.array(C);R=np.array(R);n=len(C);b=len(V);d=np.gradient(C,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]
        for i in range(n):
            e=np.array([1.,0,0]);a=e-d[i]*(e@d[i]);a/=np.linalg.norm(a);c=np.cross(d[i],a)
            for k in range(lados):
                t=2*np.pi*k/lados;u=a*np.cos(t)*(achat[i] if achat is not None else 1)+c*np.sin(t);V.append(C[i]+u*R[i]);N.append(u/np.linalg.norm(u))
        for i in range(n-1):
            for k in range(lados): p,q=b+i*lados+k,b+i*lados+(k+1)%lados;r,s=p+lados,q+lados;F.append([p,q,s]);F.append([p,s,r])
        for o,i in((1,0),(-1,n-1)):
            m=len(V);V.append(C[i]-o*d[i]*R[i]*.4);N.append(-o*d[i]);
            for k in range(lados): p,q=b+i*lados+k,b+i*lados+(k+1)%lados;F.append([m,q,p] if o>0 else [m,p,q])
    def frente(px,pyy,z0=-.02):
        z=z0
        for _ in range(4):
            h=T3.ray_cast(Vector((fx(px,z),fy(pyy),.25)),Vector((0,0,-1)))
            if h[0] is None: return None
            z=h[0][2]
        return np.array([fx(px,z),fy(pyy),z]),h[2]
    # fios: (x,y da prancha), comprimento ate a gota, raio de cima, do fio e da gota, em px
    for x,y,x2,y2,r0,r1,rg,ac in [(*mv((a_,b_)),*(mv((a_,b_))+[c_-a_,d_-b_]),*resto) for a_,b_,c_,d_,*resto in [(203,960,216,1288,17,4.2,13.5,1.9),(333,1072,333,1128,10,4,9,1.3),(367,1065,370,1246,9,3,11,1.3),(1218,960,1192,1312,16,4.2,14.5,1.9),(1090,1068,1090,1142,12,5,12,1.3),(706,1462,706,1476,6,5,5,1.1),(846,1444,844,1458,6,5,5,1.1),(182,905,188,985,6,2.5,3,1.5),(1240,925,1232,985,6,2.5,3,1.5)]]:
        a=frente(x,y);z=a[0][2] if a else -.012
        if z<-.03: z=-.015
        n=13;t=np.linspace(0,1,n);yy=y+(y2-y)*t;xx=x+(x2-x)*t**.7;L=abs(y2-y)
        r=np.maximum(r1+(r0-r1)*np.exp(-t*L/32.),0);g=rg*np.sqrt(np.clip(1-((yy-(y2-rg*1.25))/(rg*1.25))**2,0,1));g[yy<y2-rg*1.25]=rg*np.exp(-((yy[yy<y2-rg*1.25]-(y2-rg*1.25))/(rg*1.15))**2)
        t=np.r_[t[:8]*((L-rg*3.4)/L if L>rg*4 else .4)/t[7],1-np.array([2.9,2.1,1.4,.75,.25,.02])*rg/L] if L>rg*4 else t
        yy=y+(y2-y)*t;xx=x+(x2-x)*np.clip(t,0,1)**.7;r=r1+(r0-r1)*np.exp(-np.clip(t,0,1)*L/32.);cy=y2-rg;g=np.where(yy<cy,rg*np.exp(-((yy-cy)/(rg*1.25))**2),rg*np.sqrt(np.clip(1-((yy-cy)/rg)**2,.0,1)));r=np.where(yy<cy,np.maximum(r,g),g);o=np.argsort(yy);yy,xx,r=yy[o],xx[o],r[o]
        ach=1+(ac-1)*np.exp(-np.clip((yy-y)/40.,0,9));tubo(np.stack([fx(xx,z),fy(yy),np.full(len(yy),z)],1),np.maximum(r,.4)*ESC,6,ach)
    global NFIO,NV_;NFIO=len(F);NV_=len(V)
    # escorridos sobre a pele
    for P_,L_ in []:
        m=max(5,int(np.linalg.norm(np.diff(np.array(P_,float),axis=0),axis=1).sum()/38));q=reamostra(P_,m);q[:,0]+=np.cumsum(rng.normal(0,1.2,m));b=len(V);w=min(L_,18)*.52*ESC*(rng.uniform(.6,1.,m));w=np.convolve(np.pad(w,1,mode='edge'),[.25,.5,.25],'valid');w*=np.sin(np.linspace(.25,np.pi-.12,m))**.6;w[-2]*=1.5;ok=True;Q=[]
        for i in range(m):
            h=frente(*q[i],z0=.08)
            if h is None: ok=False;break
            c,nn=perto(h[0]);Q.append((c,nn))
        if not ok: continue
        C=np.array([a for a,_ in Q]);d=np.gradient(C,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]
        for i in range(m):
            nn=Q[i][1];s=np.cross(d[i],nn);s/=np.linalg.norm(s);h=w[i]*.26
            for a,e in((-1,-.0002),(-.55,h*.75),(.0,h),(.55,h*.75),(1,-.0002)): V.append(C[i]+s*a*w[i]+nn*e);N.append((nn+s*a*1.1)/np.linalg.norm(nn+s*a*1.1))
        for i in range(m-1):
            for k in range(4): p=b+i*5+k;F.append([p,p+1,p+6]);F.append([p,p+6,p+5])
    # contas
    for i in range(84):
        x,y=[(rng.uniform(430,1010),rng.uniform(290,680)),(rng.uniform(400,620),rng.uniform(900,1380)),(rng.uniform(860,1040),rng.uniform(900,1380)),(rng.uniform(450,960),rng.uniform(1500,1780))][i%4];x,y=mv((x,y));h=frente(x,y,.08)
        if h is None: continue
        c,nn=perto(h[0]);r=rng.uniform(.0005,.0012);a=np.cross(nn,[0,1,0]);a/=np.linalg.norm(a);e=np.cross(nn,a);b=len(V);V.append(c+nn*r*.55);N.append(nn)
        for k in range(6): t=k*np.pi/3;u=a*np.cos(t)+e*np.sin(t)*1.35;V.append(c+u*r-nn*.0001);N.append((u+nn*.6)/np.linalg.norm(u+nn*.6))
        for k in range(6): F.append([b,b+1+k,b+1+(k+1)%6])
    global COR;COR=np.ones((len(V),4),'f');COR[NV_:]=[1.2,1.1,1.9,.05];V,N,F=map(np.array,(V,N,F));n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);k=(n*N[F].mean(1)).sum(1)<0;F[k]=F[k][:,[0,2,1]];return V,N,F
if __name__=='__main__': V,N,F=gel();print('gel',len(V),len(F));np.savez(S+'w/gel.npz',V=V,N=N,F=F,nfio=NFIO,C=COR)
