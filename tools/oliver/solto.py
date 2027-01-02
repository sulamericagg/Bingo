from base import *
from PIL import Image
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R
import scipy.sparse as sp,scipy.sparse.linalg as sl
Q,T,UV,M=le();F,G,O=tri(Q,T);a=np.load(Vv+'ajuste1.npz');V=a['V'].copy();q=a['q'];con=a['con'];m=np.load(Vv+'marcos.npz');c=np.load(Vv+'corr.npz');ok=c['ok'];im=np.asarray(Image.open(Vv+'ref/56-oliver-rosto.jpg').convert('RGB'),float)
n=11248;Ff=F[(F<n).all(1)];e=np.concatenate([Ff[:,[0,1]],Ff[:,[1,2]],Ff[:,[2,0]]]);e=np.r_[e,e[:,::-1]]
# solda vertices repetidos (costura de uv) para a suavidade atravessar
k=np.round(V[:n]*1e4).astype(np.int64);_,i0,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();N=len(i0);e=inv[e];e=e[e[:,0]!=e[:,1]]
A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(N,N)).tocsr();A.data[:]=1;Lp=sp.diags(1/np.asarray(A.sum(1)).ravel())@A-sp.eye(N)
cams=[(R.from_rotvec(q[k:k+3]).as_matrix(),q[k+3],q[k+4:k+6]) for k in (100,106,112)]
proj=lambda X,c:(X@c[0].T)[:,:2]*[1,-1]*c[1]+c[2]
linhas=[]
def poe(f,b,alvo,c,w):
    """linha: peso*(proj(V+D)-alvo)=0, D nos vertices f com pesos b"""
    for (fi,bi,al) in zip(f,b,alvo): linhas.append((fi,bi,al,c,w))
LF=m['frente'][:,:2]+[30,0];LT=m['tresq'][:,:2]+[1448,0];f0,b0=c['f'][ok],c['b'][ok]
# contorno do rosto no detector escorrega: pesa pouco
oval=np.isin(np.where(ok)[0],[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109])
meio=np.where((np.abs(np.load(I+'ict.npz')['base'][:,0])<.05)&(np.arange(len(V))<9409)&(V[:,2]>0))[0]
kc=cKDTree(con)
# contorno de frente: mandibula e orelhas, medido na prancha
def acha(reg,f): i=np.where(reg)[0];return i[np.argmin(f(i))]
nv=np.arange(len(V))<n;v0=np.load(I+'ict.npz')['base'];OR=[]
for s,lad in ((-1,'d'),(1,'e')):
    reg=nv&(s*v0[:,0]>7.75)&(v0[:,1]>-5)&(v0[:,1]<3);OR.append((reg.sum(),acha(reg,lambda i:-s*v0[i,0]),acha(reg,lambda i:-v0[i,1]),acha(reg,lambda i:v0[i,1]),acha(reg,lambda i:v0[i,2])))
print('orelhas',OR)
EA=[[(191,300),(216,264),(250,383)],[(581,303),(557,265),(528,383)]]
D=np.zeros((N,3))
# orelhas: gira, aumenta e desloca inteiras antes do ajuste livre
PZ=dict(topo=1030,base=1076,tras=993)
for o,t_,s in zip(OR,EA,(-1,1)):
    _,ext,topo,base,tras=o;al=[];src=[]
    def alvo3(x,y,zx):
        # resolve x,y pela frente e z pelo perfil
        A_=np.r_[cams[0][0][:2]*cams[0][1]*np.array([[1],[-1]]),cams[2][0][:1]*cams[2][1]];b_=np.r_[np.array([x,y])-cams[0][2],zx-cams[2][2][0]];return np.linalg.solve(A_,b_)
    xs=[t_[1],t_[2]];src=[topo,base];al=[alvo3(*t_[1],1030),alvo3(*t_[2],1076)]
    src+=[ext];al+=[alvo3(*t_[0],1004)]
    src=V[src];al=np.array(al);X0=src-src.mean(0);Y0=al-al.mean(0);U_,S_,Vt=np.linalg.svd(X0.T@Y0);Dg=np.diag([1,1,np.sign(np.linalg.det(Vt.T@U_.T))]);Rr=Vt.T@Dg@U_.T;es=(S_*np.diag(Dg)).sum()/(X0**2).sum();print('orelha escala',es.round(3),'giro',R.from_matrix(Rr).as_euler('yxz',True).round(1),'erro',np.linalg.norm(X0@Rr.T*es-Y0,axis=1).round(2))
    g=(s*v0[:n,0]>8.05)&(v0[:n,1]>-5.2)&(v0[:n,1]<3.6);wN=np.zeros(N);np.maximum.at(wN,inv,g*1.);se=wN>0;Am=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
    for _ in range(26): wN=Am@wN;wN[se]=1
    w=np.clip(wN*1.15,0,1)[inv];w=w*w*(3-2*w);novo=(V[:n]-src.mean(0))@Rr.T*es+al.mean(0);V[:n]+=(novo-V[:n])*w[:,None]
orl=np.zeros(N);np.maximum.at(orl,inv,((np.abs(v0[:n,0])>7.0)&(v0[:n,1]>-5.2)&(v0[:n,1]<3.2))*1.)
for it in range(3):
    linhas=[];X=V[:n]+D[inv]
    wl=np.where(oval,.25,1.);[linhas.append((fi,bi,al,cams[0],w)) for fi,bi,al,w in zip(f0,b0,LF[ok],wl)];[linhas.append((fi,bi,al,cams[1],w*.45)) for fi,bi,al,w in zip(f0,b0,LT[ok],wl)]
    P=proj(X[meio],cams[2]);d,j=kc.query(P);bom=(d<16)&(P[:,1]>184)&(P[:,1]<492)&(np.arange(len(P))>=0);[linhas.append((np.array([v]*3),np.array([1,0,0]),con[jj],cams[2],1.6)) for v,jj,b in zip(meio,j,bom) if b]
    r_=[];c_=[];d_=[];y_=[];k=0
    for fi,bi,al,ca,w in linhas:
        Mx=ca[0][:2]*ca[1]*np.array([[1],[-1]]);p=(Mx@(X[fi]*bi[:,None]).sum(0))+ca[2]-Mx@(D[inv[fi]]*bi[:,None]).sum(0)
        for r in range(2):
            for vi,b in zip(fi,bi):
                for z in range(3): r_.append(k);c_.append(inv[vi]*3+z);d_.append(w*b*Mx[r,z])
            y_.append(w*(al[r]-p[r]));k+=1
    C=sp.coo_matrix((d_,(r_,c_)),(k,3*N)).tocsr();L3=sp.kron(Lp,sp.eye(3)).tocsr();lam=70.;AtA=C.T@C+lam**2*(L3.T@L3)*1.+sp.kron(sp.diags(.5**2+orl*400),sp.eye(3));x=sl.spsolve(AtA.tocsc(),C.T@np.array(y_));D=x.reshape(-1,3)
    X=V[:n]+D[inv];pf=(X[f0]*b0[:,:,None]).sum(1);print(it,'frente',np.linalg.norm(proj(pf,cams[0])-LF[ok],axis=1)[~oval].mean().round(2),'3/4',np.linalg.norm(proj(pf,cams[1])-LT[ok],axis=1)[~oval].mean().round(2),'perfil',d[bom].mean().round(2),'desloc max',np.linalg.norm(D,axis=1).max().round(2))
# resto (boca, olhos, dentes) acompanha por base radial
from scipy.interpolate import RBFInterpolator
s=np.unique(np.r_[np.arange(0,n,9),f0.ravel()[::5]]);_,su=np.unique(np.round(V[s],3),axis=0,return_index=True);s=s[su];rb=RBFInterpolator(V[s],D[inv[s]],neighbors=60,kernel='linear',smoothing=.02);V2=V.copy();V2[:n]+=D[inv];V2[n:]+=rb(V[n:]);np.savez(Vv+'ajuste2.npz',V=V2,q=q)
vis=np.isin(M[O],['M_Face','M_BackHead','M_ScleraLeft','M_ScleraRight']);Fv=F[vis];cor=np.tile([.8,.62,.52],(len(Fv),1));cor[np.isin(M[O][vis],['M_ScleraLeft','M_ScleraRight'])]=.95
W=np.zeros((1448,2172,3));W[:724]=im/255
for ca in cams:
    X=V2@ca[0].T;P=np.c_[X[:,:2]*[1,-1]*ca[1]+ca[2],X[:,2]];aa,t,_,_=pinta(P,normais(V2,Fv)@ca[0].T,Fv,cor,724,2172);h=t>=0;W[724:][h]=aa[h];W[724:][~h&(W[724:].sum(2)==0)]=1
    for y_,x_ in zip(*np.where(h^np.roll(h,1,1))): W[y_,x_]=[0,1,0]
Image.fromarray((np.clip(W,0,1)*255).astype('u1')).save(S+'/out/aj.png')
