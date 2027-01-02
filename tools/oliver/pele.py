from base import *
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from scipy.spatial.transform import Rotation as R
Q,T,UV,M=le();F,G,O=tri(Q,T);mt=M[O];a=np.load(Vv+'ajuste2.npz');V=a['V'];q=a['q'];im=np.asarray(Image.open(Vv+'ref/56-oliver-rosto.jpg').convert('RGB'),float)/255;m=np.load(Vv+'marcos.npz')
cams=[(R.from_rotvec(q[k:k+3]).as_matrix(),q[k+3],q[k+4:k+6]) for k in (100,106,112)]
Fs=F[np.isin(mt,['M_Face','M_BackHead'])&(F.max(1)<11248)];Nv=normais(V,F)
# soma das normais na costura
k=np.round(V*1e4).astype(np.int64);_,inv=np.unique(k,axis=0,return_inverse=True);inv=inv.ravel();s=np.zeros((inv.max()+1,3));np.add.at(s,inv[:11248],Nv[:11248]);Nv[:11248]=(s/np.maximum(np.linalg.norm(s,axis=1,keepdims=True),1e-9))[inv[:11248]]
H,Wd=im.shape[:2];up=3;big=np.stack([nd.zoom(im[...,c],up,order=3) for c in range(3)],-1).clip(0,1)
r_,g_,b_=im[...,0]*255,im[...,1]*255,im[...,2]*255
pel=(r_>138)&(r_-b_>26)&(r_-b_<112)&(r_>g_+8)&(g_>b_)&(b_<196)
def casco(pts): i=Image.new('L',(Wd,H));ImageDraw.Draw(i).polygon([tuple(p) for p in pts],fill=255);return np.asarray(i)>0
from scipy.spatial import ConvexHull
def hull(p): return p[ConvexHull(p).vertices]
ids=[70,63,105,66,107,336,296,334,293,300,46,276,226,446,61,291,17,0,98,327,2,5,18,200,57,287]
LF=m['frente'][:,:2]+[30,0];LT=m['tresq'][:,:2]+[1448,0]
dentro=[casco(hull(LF[ids])),casco(hull(LT[ids])),casco([(1178,228),(1215,205),(1284,205),(1284,262),(1326,322),(1296,352),(1297,412),(1262,418),(1250,392),(1268,340),(1200,275)])]
olho=[np.zeros((H,Wd),bool) for _ in range(3)]
for c,L_ in ((0,LF),(1,LT)):
    for ids_ in ([33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],[263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249]): olho[c]|=casco(L_[ids_])
olho[2]|=casco([(1214,255),(1222,246),(1238,240),(1250,245),(1250,270),(1232,270)])
masc=[]
for c,(x0,x1) in enumerate(((0,760),(1440,2172),(790,1440))):
    z=pel.copy();z[:,:x0]=0;z[:,x1:]=0;z=nd.binary_opening(z,iterations=2);l,n=nd.label(z);t=np.bincount(l.ravel());t[0]=0;z=l==t.argmax() if c!=2 else z
    z=nd.binary_closing(z,iterations=3)|dentro[c];z&=~nd.binary_dilation(olho[c],iterations=3);z=nd.binary_erosion(z,iterations=3)|(dentro[c]&nd.binary_erosion(im.min(2)<.93,iterations=2)&~nd.binary_dilation(olho[c],iterations=3));masc.append(np.clip(nd.distance_transform_edt(z)/10,0,1))
Image.fromarray((np.clip(im*(.25+.75*sum(masc))[...,None],0,1)*255).astype('u1')).save(S+'/out/masc.png')
prof=[]
for c in cams: X=V@c[0].T;prof.append(raster(np.c_[X[:,:2]*[1,-1]*c[1]+c[2],X[:,2]],Fs,H,Wd)[2])
def amostra(I,x,y,o=1): return nd.map_coordinates(I,[y-.5,x-.5],order=o,mode='nearest')
def vista(P,N,c,i):
    X=P@c[0].T;xy=X[:,:2]*[1,-1]*c[1]+c[2];z=X[:,2];n=(N@c[0].T)[:,2];x,y=xy.T;zi=prof[i][np.clip(y.astype(int),0,H-1),np.clip(x.astype(int),0,Wd-1)];vis=(z>zi-.22);w=np.clip(n,0,1)*vis*amostra(masc[i],x,y)
    col=np.stack([amostra(big[...,k],x*up,y*up) for k in range(3)],1);return col,w
def assa(mat,TAM,du):
    f=mt==mat
    if mat=='M_BackHead': f&=F.max(1)<11248
    uv=UV.copy();uv[:,0]-=du;uv[:,1]=1-uv[:,1];P2=np.c_[uv*TAM,np.zeros(len(uv))];Tt,B,_=raster(P2,G[f],TAM,TAM);y,x=np.where(Tt>=0);fv=F[f][Tt[y,x]];b=B[y,x][:,:,None];P=(V[fv]*b).sum(1);N=(Nv[fv]*b).sum(1);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    E=P*[-1,1,1];NE=N*[-1,1,1]
    C=[];Wt=[]
    for k,(c,i,p) in enumerate(((cams[0],0,3.),(cams[2],2,3.),(cams[1],1,4.))):
        col,w=vista(P,N,c,i);col2,w2=vista(E,NE,c,i)
        if k==0: C.append(col);Wt.append(w**p)
        else: g=(.8,.10)[k-1];C+=[col,col2];Wt+=[w**p*g,w2**p*g*(.9 if k==1 else .3)]
    return (y,x),P,N,C,Wt
if __name__=='__main__':
    S2=2048;(y,x),P,N,C,Wt=assa('M_Face',S2,0);print('texels',len(y));cheio=sum(w>.02 for w in Wt)>0;print('coberto',cheio.mean().round(3))
    # casa a cor das vistas com a frente onde as duas veem
    for i in range(1,len(C)):
        o=(Wt[0]>.15)&(Wt[i]>.02)
        if o.sum()>500: g=np.median(C[0][o],0)/np.median(C[i][o],0);print('ganho',i,g.round(3),o.sum());C[i]=np.clip(C[i]*g,0,1)
    def img(v): I=np.zeros((S2,S2)+v.shape[1:]);I[y,x]=v;return I
    def bor(I,s): return nd.gaussian_filter(I,(s,s)+(0,)*(I.ndim-2))
    num=0;den=0;alta=0;dh=0
    for c,w in zip(C,Wt):
        wi=img(w);ci=img(c);wb=bor(wi,10);lo=bor(ci*wi[...,None],14)/np.maximum(bor(wi,14),1e-5)[...,None];hi=(ci-lo);num=num+lo*wb[...,None];den=den+wb;wh=bor(wi,2)**3;alta=alta+hi*wh[...,None];dh=dh+wh
    cob=den>.004;baixa=num/np.maximum(den,1e-6)[...,None];I=np.clip(baixa+alta/np.maximum(dh,1e-7)[...,None]*(np.clip(dh/1e-6,0,1))[...,None],0,1)
    dens=nd.zoom(np.asarray(0),1) if 0 else None
    Tx=np.zeros((S2,S2),bool);Tx[y,x]=True
    # preenche: piramide da cor de baixa frequencia e grao de pele copiado da bochecha
    W0=nd.binary_erosion(cob&Tx,iterations=6).astype(float)
    def enche(I,W):
        L=[(I*W[...,None],W)]
        while L[-1][1].shape[0]>4: a,b=L[-1];L.append((a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2],b[::2,::2]+b[1::2,::2]+b[::2,1::2]+b[1::2,1::2]))
        r=L[-1][0]/np.maximum(L[-1][1],1e-9)[...,None]
        for a,b in L[-2::-1]:
            r=nd.zoom(r,(2,2,1),order=1)[:a.shape[0],:a.shape[1]];r=nd.uniform_filter(r,(3,3,1));w=np.clip(b,0,1)[...,None];r=r*(1-w)+a/np.maximum(b,1e-9)[...,None]*w
        return r
    F0=enche(I,W0);baixo=np.stack([nd.gaussian_filter(F0[...,c],30) for c in range(3)],-1);gr=(I-np.stack([nd.gaussian_filter(I[...,c],9) for c in range(3)],-1))[1000:1256,330:586];j=np.abs(np.linspace(-1,1,256))[:,None];k_=np.maximum(j,j.T);tile=gr*np.clip((1-k_)*6,0,1)[...,None]
    gr2=sum(np.roll(np.tile(tile,(8,8,1)),d,(0,1)) for d in ((0,0),(128,128),(128,0),(0,128)))*.42
    F1=F0+gr2;wb=nd.gaussian_filter(W0,4)[...,None];I=np.clip(I*wb+F1*(1-wb),0,1)
    # couro cabeludo: o que nenhum lado da testa mostra como pele recebe a cor da raiz
    lin=nd.binary_closing(np.pad((cob|cob[:,::-1]),60,mode='edge'),iterations=25)[60:-60,60:-60];cab=~lin;yy,xx=np.mgrid[:S2,:S2];cab&=(yy<880)&~((yy>640)&((xx<250)|(xx>S2-250)))&~((np.abs(xx-S2/2)<700)&(yy>300));cab=nd.binary_opening(cab,iterations=8)
    r=np.random.default_rng(1);ru=nd.gaussian_filter(r.random((S2,S2)),(9,.8));ru=(ru-ru.mean())/ru.std();bm=nd.gaussian_filter(cab.astype(float),16)+ru*.10;bm=np.clip((bm-.35)/.35,0,1);cor=np.array([68,45,31])/255*(1+.18*ru[...,None]);I=I*(1-bm[...,None]*.93)+cor*bm[...,None]*.93
    lab=None;Image.fromarray((np.clip(I,0,1)*255).astype('u1')).save(Vv+'o/rosto_c.png');np.save(Vv+'o/cabelo_uv.npy',bm.astype('f2'))
    # relevo: poros e rugas finas da propria foto + poro sintetico
    lu=I@[.3,.59,.11];fo=(lu-nd.gaussian_filter(lu,7));fo=np.clip(fo,-.06,.06)*(1-bm);po=nd.gaussian_filter(r.random((S2,S2)),1.5)-nd.gaussian_filter(r.random((S2,S2)),1.5);po/=po.std();po=np.minimum(po,.3);esc=nd.gaussian_filter(((I[...,0]>.45)*1.),8);h=fo*26+po*.34*esc;gy,gx=np.gradient(nd.gaussian_filter(h,.7));n=np.stack([-gx*.55,gy*.55,np.ones_like(gx)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);Image.fromarray(((n*.5+.5)*255).astype('u1')).save(Vv+'o/rosto_n.png')
    # brilho: testa, nariz e labio mais lisos
    ve=np.load(Vv+'ajuste2.npz')['V'];rg=np.full((S2,S2),.52);zo=np.exp(-(((xx-1024)/230)**2+((yy-620)/360)**2));rg-=.10*zo;la=np.clip((I[...,0]-I[...,1]-.20)/.10,0,1)*np.exp(-(((xx-1024)/300)**2+((yy-1150)/240)**2));rg-=.14*nd.gaussian_filter(la,5);rg+=.05*po*esc+bm*.2;Image.fromarray((np.clip(rg,0,1)*255).astype('u1')).save(Vv+'o/rosto_r.png')
    # nuca e interior
    (y2,x2),P,N,C,Wt=assa('M_BackHead',1024,1);print(P.min(0),P.max(0))
    B=np.zeros((1024,1024,3));c=sum(a*w[:,None] for a,w in zip(C,Wt));w=sum(Wt);B[y2,x2]=np.where((w>.01)[:,None],c/np.maximum(w,1e-6)[:,None],0);W=np.zeros((1024,1024));W[y2,x2]=w>.05;W=nd.binary_erosion(W>0,iterations=3)*1.;B=enche(B,W)
    # cor do pescoco de tras sai da borda do rosto
    from scipy.spatial import cKDTree
    uvv=np.zeros((len(V),2));ff=mt=='M_Face';uvv[F[ff].ravel()]=UV[G[ff].ravel()];bb_=np.intersect1d(np.unique(F[ff]),np.unique(F[(mt=='M_BackHead')&(F.max(1)<11248)]));bd=bb_[(V[bb_,1]<1)];Is=np.stack([nd.gaussian_filter(I[...,c],14) for c in range(3)],-1);cb=Is[np.clip(((1-uvv[bd,1])*S2).astype(int),8,S2-9),np.clip((uvv[bd,0]*S2).astype(int),8,S2-9)];print('borda',len(bd),cb.mean(0).round(2))
    dd,ii2=cKDTree(V[bd]).query(P,k=12);w_=1/(dd+.15)**1.5;w_/=w_.sum(1,keepdims=True);cn=(cb[ii2]*w_[...,None]).sum(1);far=np.clip(dd[:,0]/6,0,1)[:,None]*.5;cn=cn*(1-far)+cb.mean(0)*far;B[y2,x2]=cn;tt=np.zeros((1024,1024),bool);tt[y2,x2]=1;jj=nd.distance_transform_edt(~tt,return_indices=True)[1];B=B[jj[0],jj[1]]+gr2[:1024,:1024]*.8
    f=(mt=='M_BackHead')&(F.max(1)<11248);hp=np.zeros((1024,1024));cc=np.clip((P[:,1]-(-7.6))/1.2+.35*np.sin(P[:,0]*3.1)*.5,0,1)*(P[:,2]<6);hp[y2,x2]=cc;tx=np.zeros((1024,1024),bool);tx[y2,x2]=1;ii=nd.distance_transform_edt(~tx,return_indices=True)[1];hp=hp[ii[0],ii[1]];ru2=ru[:1024,:1024];B=B*(1-hp[...,None])+np.array([68,45,31])/255*(1+.18*ru2[...,None])*hp[...,None]
    fi=np.isin(mt,['M_BackHead'])&(F.min(1)>=11248);uv=UV.copy();uv[:,0]-=1;uv[:,1]=1-uv[:,1];T3,_,_=raster(np.c_[uv*1024,np.zeros(len(uv))],G[fi],1024,1024);ms=nd.binary_dilation(T3>=0,iterations=4);vv=F[fi][np.maximum(T3,0)].min(-1)
    B[ms]=np.array([96,34,32])/255;so=ms&(vv>=13294);B[so]=np.array([150,86,76])/255;Image.fromarray((np.clip(B,0,1)*255).astype('u1')).save(Vv+'o/nuca_c.png')
