from base import *
from PIL import Image
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R
Q,T,UV,M=le();F,G,O=tri(Q,T);d=np.load(I+'ict.npz');v0=d['base'].astype(float);ID=d['idn'].astype(float)
im=np.asarray(Image.open(Vv+'ref/56-oliver-rosto.jpg').convert('RGB'),float);m=np.load(Vv+'marcos.npz');c=np.load(Vv+'corr.npz');ok=c['ok'].copy()
LF=m['frente'][:,:2]+[30,0];LT=m['tresq'][:,:2]+[1448,0]
f,b=c['f'][ok],c['b'][ok][:,:,None];bas=(v0[f]*b).sum(1);idb=(ID[:,f]*b[None]).sum(2)       # 100,n,3
# contorno do perfil
A=(np.abs(im-im[5,1400]).max(2)>26);con=[]
for y in range(176,486): x=np.where(A[y,900:1445])[0]; con.append((900+x.max()+.5,y+.5))
con=np.array(con);con2=[]                                                # por baixo do queixo: limite inferior por coluna
for x in range(1182,1282,2): y=np.where(A[300:560,x])[0]; g=np.where(np.diff(y)>1)[0]; con2.append((x+.5,300+(y[g[0]] if len(g) else y.max())+.5))
con=np.r_[con,np.array(con2)];kc=cKDTree(con);print('contorno',len(con),con[::40].round().tolist())
meio=np.where((np.abs(v0[:,0])<.05)&(np.arange(len(v0))<9409)&(v0[:,2]>0))[0];meio=meio[np.argsort(-v0[meio,1])]
mz=v0[meio];print('linha media',len(meio),mz[:,1].min(),mz[:,1].max())
L68=[1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857,1140,2075,1147,4269,3360,1507,1542,1537,1528,1518,1511,3742,3751,3756,3721,3725,3732,5708,5695,2081,0,4275,6200,6213,6346,6461,5518,5957,5841,5702,5711,5533,6216,6207,6470,5517,5966]
PX={27:(1268,247),30:(1322,325),33:(1288,348),51:(1292,376),57:(1285,411),8:(1262,487),48:(1259,393),36:(1219,252),31:(1266,333)}
iP=[L68[k] for k in PX];xP=np.array(list(PX.values()),float)
def cam(p,X): return (R.from_rotvec(p[:3]).apply(X)[:,:2]*[1,-1])*p[3]+p[4:6]
pf=np.r_[0,0,0,16.,387,300];pt=np.r_[0,.55,0,16.,1900,300];pp=np.r_[0,np.pi/2,0,18.,1110,300]
def res(q,lam,wc,wp=2.):
    w=q[:100];X=bas+np.tensordot(w,idb,1);r=[(cam(q[100:106],X)-LF[ok]).ravel(),(cam(q[106:112],X)-LT[ok]).ravel()*.7]
    Y=mz+np.tensordot(w,ID[:,meio],1);P=cam(q[112:118],Y);dd,i=kc.query(P);n=(P-con[i])*((dd<14)[:,None]);lim=(P[:,1]>182)
    r+=[((cam(q[112:118],v0[iP]+np.tensordot(w,ID[:,iP],1))-xP)*wp).ravel()];r+=[(n*lim[:,None]).ravel()*wc,lam*w,[(q[103]-q[115])*8,(q[103]-q[109])*4,q[100]*40,q[102]*40,q[112]*30,(q[113]-1.50)*260,q[114]*20]];return np.concatenate(r)
pp[1]=1.5;q=np.r_[np.zeros(100),pf,pt,pp]
for lam,wc in ((30,0),(12,.6),(7,1.5),(5,2.)):
    s=least_squares(res,q,args=(lam,wc,2.5 if wc<1 else .8),loss='soft_l1',f_scale=4,max_nfev=14);q=s.x;X=bas+np.tensordot(q[:100],idb,1);print(lam,'frente px',np.abs(cam(q[100:106],X)-LF[ok]).mean().round(2),'3/4',np.abs(cam(q[106:112],X)-LT[ok]).mean().round(2),'perfil',kc.query(cam(q[112:118],mz+np.tensordot(q[:100],ID[:,meio],1)))[0][40:110].mean().round(2),'|w|max',np.abs(q[:100]).max().round(2),'esc',q[[103,109,115]].round(2))
V=v0+np.tensordot(q[:100],ID,1);np.savez(Vv+'ajuste1.npz',V=V,q=q,con=con)
print(R.from_rotvec(q[106:109]).as_euler('yxz',True).round(1),R.from_rotvec(q[112:115]).as_euler('yxz',True).round(1))
# ver
vis=np.isin(M[O],['M_Face','M_BackHead','M_ScleraLeft','M_ScleraRight']);Fv=F[vis];cor=np.tile([.8,.62,.52],(len(Fv),1));cor[np.isin(M[O][vis],['M_ScleraLeft','M_ScleraRight'])]=.95
W=np.zeros((1448,2172,3));W[:724]=im/255
for k in (100,106,112):
    r=R.from_rotvec(q[k:k+3]);X=r.apply(V);P=np.c_[(X[:,:2]*[1,-1])*q[k+3]+q[k+4:k+6],X[:,2]];N=r.apply(normais(V,Fv));a,t,_,_=pinta(P,N,Fv,cor,724,2172);h=t>=0;W[724:][h]=.25*a[h]+.75*a[h];W[724:][~h&(W[724:].sum(2)==0)]=1
    for y_,x_ in zip(*np.where(h^np.roll(h,1,1))): W[y_,x_]=[0,1,0]
Image.fromarray((np.clip(W,0,1)*255).astype('u1')).save(S+'/out/aj.png')
