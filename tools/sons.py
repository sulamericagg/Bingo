"""Efeitos sonoros por sintese (obra propria) + tratamento das vozes provisorias."""
import sys,os,subprocess,wave,glob,numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
W,OUT=sys.argv[1],sys.argv[2];SR=44100;R=np.random.default_rng(11);T=lambda s:np.arange(int(s*SR))/SR
def bp(x,a,b,o=2):
    if a<=0: return sosfilt(butter(o,b,'low',fs=SR,output='sos'),x)
    if b>=SR/2-100: return sosfilt(butter(o,a,'high',fs=SR,output='sos'),x)
    return sosfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x)
N=lambda s:R.standard_normal(int(s*SR));env=lambda t,a,d:np.minimum(t/a,1)*np.exp(-np.maximum(t-a,0)/d)
def pink(s):
    n=int(s*SR);f=np.fft.rfftfreq(n,1/SR);f[0]=1;x=np.fft.irfft(np.fft.rfft(R.standard_normal(n))/np.sqrt(f),n);return x/x.std()
def brown(s):
    n=int(s*SR);f=np.fft.rfftfreq(n,1/SR);f[f<18]=18;x=np.fft.irfft(np.fft.rfft(R.standard_normal(n))/f,n);return x/x.std()
def lento(s,hz):
    k=int(s*hz)+4;return np.interp(np.linspace(0,k-1,int(s*SR)),np.arange(k),R.random(k))
def ir(s,d,lp=5000): t=T(s);return bp(R.standard_normal(len(t))*np.exp(-t/d),120,lp)*np.minimum(t/.004,1)
def rev(x,s=1.6,d=.35,mix=.3,lp=4500):
    k=ir(s,d,lp);k/=np.sqrt((k**2).sum());y=fftconvolve(np.r_[x,np.zeros(int(s*SR*.8))],k)[:len(x)+int(s*SR*.8)];return np.r_[x,np.zeros(len(y)-len(x))]*(1-mix)+y*mix
def metal(fs,s,ds,amps=None):
    t=T(s);return sum((1 if amps is None else amps[i])*np.sin(2*np.pi*f*t+R.random()*6)*np.exp(-t/d) for i,(f,d) in enumerate(zip(fs,ds)))
def loop(x,s=1.):
    n=int(s*SR);f=np.linspace(0,1,n);y=x[:-n].copy();y[:n]=x[:n]*np.sqrt(f)+x[-n:]*np.sqrt(1-f);return y
def put(a,b,s,g=1.): i=int(s*SR);n=min(len(b),len(a)-i);a[i:i+n]+=b[:n]*g;return a
def sat(x,g): return np.tanh(x*g)/np.tanh(g)
def grava(nome,x,pico=.9,q='96k',pasta='som',lp=False):
    x=np.asarray(x,float);x=x-x.mean();x=x/np.abs(x).max()*pico
    if not lp: n=min(int(.006*SR),len(x)//4);x[:n]*=np.linspace(0,1,n);m=min(int(.03*SR),len(x)//4);x[-m:]*=np.linspace(1,0,m)
    p=f'{W}/_{nome}.wav';w=wave.open(p,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes());w.close()
    subprocess.run(['ffmpeg','-v','error','-y','-i',p,'-ac','1','-b:a',q,f'{OUT}/{pasta}/{nome}.mp3'],check=True);os.remove(p)
# ---- ambientes
def gota(): 
    t=T(.35);f=R.uniform(900,1900);return rev(np.sin(2*np.pi*(f*t+f*1.6*t*t))*np.exp(-t/.03),1.6,.4,.6)
def rangido(s=1.4,f=140):
    t=T(s);ph=np.cumsum(f*(1+.35*lento(s,3)))/SR;x=((ph%1)<.12)*1.-.12;x=x*(.3+lento(s,18));y=sum(bp(x,q*.94,q*1.06,1) for q in (410,730,1180,2100));return y/np.abs(y).max()*np.sin(np.pi*t/s)
s=26;a=brown(s)*.5+bp(N(s),45,75,2)*3*(.4+.6*lento(s,.3))+bp(pink(s),200,700)*.12*(.3+lento(s,.4))
for _ in range(9): put(a,gota(),R.uniform(1,23),.35)
for q,f in ((7,95),(17,150)): put(a,rev(rangido(1.8,f),2.4,.7,.8,2200),q,.3)
grava('amb_a',loop(a,2),.6,lp=True)
s=30;t=T(s);a=brown(s)*.55+sum(np.sin(2*np.pi*f*t+.6*np.sin(2*np.pi*.13*t+f))*g for f,g in ((49,.5),(58.5,.35),(98.4,.18),(147,.07)))*(.7+.3*lento(s,.3))+bp(pink(s),300,1100)*.1
for _ in range(7): put(a,gota(),R.uniform(1,26),.3)
for q,f in ((5,70),(14,110),(23,85)): put(a,rev(rangido(2.4,f),2.8,.9,.85,1800),q,.34)
grava('amb_b',loop(a,2),.6,lp=True)
s=20;a=bp(pink(s),120,900)*(.25+.75*lento(s,.35))*.5
t=T(s)
for _ in range(17):
    f=R.uniform(2300,4600);n=R.integers(2,6);i=R.uniform(.5,17)
    for k in range(n): d=R.uniform(.05,.12);u=T(d);put(a,np.sin(2*np.pi*(f*u+R.uniform(-9000,9000)*u*u))*np.sin(np.pi*u/d)**2,i+k*R.uniform(.11,.17),R.uniform(.05,.22))
cig=bp(N(s),4800,6200)*(.5+.5*np.sign(np.sin(2*np.pi*31*t)))*(.2+.8*lento(s,.25));grava('amb_ext',loop(a+cig*.05,2),.5,lp=True)
# ---- passos
def passo(kind):
    t=T(.34)
    if kind=='piso': x=bp(N(.34),90,420)*env(t,.003,.035)*1.6+bp(N(.34),1500,5200)*env(t,.002,.02)*.35+put(np.zeros(len(t)),bp(N(.2),700,3200)*env(T(.2),.01,.03),.075,.35)
    if kind=='metal': x=metal([212,347,611,980,1630],.34,[.09,.07,.05,.04,.02],[.7,.6,.4,.3,.15])*.4+bp(N(.34),300,2400)*env(t,.002,.02)
    if kind=='terra': x=bp(N(.34),300,3500)*env(t,.02,.05)*(.4+lento(.34,60))+bp(N(.34),60,200)*env(t,.004,.03)
    return rev(x,.7,.14,.18) if kind!='terra' else x
for k in ('piso','metal','terra'):
    for i in range(4): grava(f'passo_{k}{i}',passo(k),.7,'64k')
# ---- monstro: graos + ressonancia grave, sem usar gravacao de animal
def garganta(s,f0,f1,asp=.6):
    t=T(s);f=np.linspace(f0,f1,len(t))*(1+.16*lento(s,9)+.05*np.sin(2*np.pi*23*t));ph=np.cumsum(f)/SR;x=2*(ph%1)-1+.7*(2*((ph*.5+.2)%1)-1);x+=N(s)*asp*(.4+.6*((ph%1)<.4));y=sum(g*bp(x,q*(.8),q*1.25,1) for q,g in ((130,1.),(310,.9),(620,.6),(1150,.3),(2300,.12)));return sat(y/np.abs(y).max()*2.2,2)
def areia(s,a=1500,b=9000): return bp(N(s),a,b)*(R.random(int(s*SR))**5)*2.2*(.5+.5*lento(s,14))
for i,(s,a,b) in enumerate(((2.2,46,33),(1.7,58,41),(2.8,39,30))): t=T(s);grava(f'rosnado{i}',rev(garganta(s,a,b)*np.sin(np.pi*np.minimum(t/s,1))**.6+areia(s)*.16,1.6,.4,.3,2600))
t=T(2.4);x=garganta(2.4,95,48,1.1)*env(t,.09,.9);x=x+.6*np.r_[np.zeros(900),garganta(2.4,142,60,1.2)[:-900]]*env(t,.12,.7);grava('rugido',sat(rev(x+areia(2.4)*.2*env(t,.1,.8),2.2,.6,.35,3800),1.6),.97)
for i in range(3):
    t=T(.7);x=np.sin(2*np.pi*(62*t-28*t*t))*env(t,.004,.12)*1.5+bp(N(.7),60,260)*env(t,.004,.08)+areia(.7)*env(t,.02,.16)*.4;grava(f'pata{i}',rev(sat(x,1.6),1.1,.25,.22,2200))
t=T(.9);x=np.sin(2*np.pi*(70*t-30*t*t))*env(t,.002,.2)*2+bp(N(.9),80,500)*env(t,.002,.1)*1.4+metal([88,143,231,377],.9,[.4,.3,.2,.1],[.5,.4,.3,.2]);grava('pancada',rev(sat(x,2.4),2.,.5,.32,3000),.98)
s=4.6;t=T(s);x=areia(s,500,9000)*np.minimum(t/1.2,1)*(.4+.8*lento(s,5))+brown(s)*.3*np.minimum(t/3,1);put(x,garganta(2.4,30,44)*np.sin(np.pi*T(2.4)/2.4),1.9,.7);grava('forma',rev(x,1.8,.5,.25))
s=4.2;t=T(s);x=garganta(s,88,24,1.2)*np.exp(-t/1.7)+areia(s,300,7000)*np.minimum(t/.5,1)*np.exp(-np.maximum(t-1.5,0)/1.1)*.7;[put(x,bp(N(.35),90,800)*env(T(.35),.004,.06),q,g) for q,g in ((1.1,.9),(1.55,.7),(1.9,1.),(2.5,.6))];grava('desmancha',rev(x,2.,.5,.3,3500))
s=3.;t=T(s);grava('respira_bicho',bp(pink(s),140,900)*np.sin(np.pi*t/s)**2*(.7+.5*lento(s,12))+areia(s)*.12*np.sin(np.pi*t/s)**2,.6)
# ---- maquinas
t=T(1.3);x=rev(put(put(metal([190,322,540,870,1430],1.3,[.16,.12,.1,.06,.04])*.5+bp(N(1.3),200,2600)*env(t,.002,.03),bp(N(.4),500,2500)*env(T(.4),.05,.08),.09,.4),metal([140,236,410,760],.8,[.2,.16,.1,.05])+bp(N(.8),90,1600)*env(T(.8),.002,.03)*1.4,.42,1.1),1.4,.35,.25);grava('alavanca',x)
t=T(.5);grava('rele',rev(sat(metal([420,910,1700],.5,[.03,.025,.015])+bp(N(.5),600,5000)*env(t,.001,.012)*1.5+np.sin(2*np.pi*60*t)*env(t,.002,.09),2),1.2,.35,.4))
s=4.;t=T(s);z=sum(np.sin(2*np.pi*60*k*t)*g for k,g in ((1,.6),(2,1),(3,.3),(4,.4),(6,.2),(10,.1)));grava('zumbido',loop(z*(.85+.15*lento(s,7))+bp(N(s),3000,7000)*.02,.5),.4,'64k',lp=True)
t=T(.7);x=np.zeros(len(t));[put(x,bp(N(.08),1500,9000)*env(T(.08),.001,.014),q,g) for q,g in ((0,1),(.05,.6),(.12,.9),(.2,.4),(.31,.7))];x+=np.sign(np.sin(2*np.pi*120*t))*lento(.7,40)**3*np.exp(-t/.2)*.3;grava('faisca',rev(x,.9,.2,.2))
s=2.6;t=T(s);z=np.minimum(t/s,1);ph=np.cumsum(38+60*z)/SR;grava('energia',rev(sat(sum(np.sin(2*np.pi*ph*k)*g for k,g in ((1,1),(2,.6),(3,.3),(5,.15)))*z*np.exp(-np.maximum(t-2.1,0)/.15),1.5)+bp(N(s),90,300)*z*.3,1.4,.4,.25))
grava('catraca',rev(sum(put(np.zeros(int(1.1*SR)),metal([610,1210,2300],.12,[.02,.015,.01])+bp(N(.12),900,6000)*env(T(.12),.001,.008),q,g) for q,g in ((.02,.6),(.13,.5),(.25,.6),(.4,.55),(.58,1.))),.9,.25,.25))
s=1.5;x=np.zeros(int(s*SR));[put(x,bp(N(.05),900,5000)*env(T(.05),.002,.01),.05+k*.052,.5+.2*R.random()) for k in range(15)];put(x,metal([2450,3900],.5,[.18,.1])*.6,.92);put(x,metal([330,720],.2,[.03,.02])+bp(N(.2),300,4000)*env(T(.2),.001,.015),.9);grava('bilhete',rev(x,.7,.2,.15))
grava('papel',areia(.45,1800,11000)*env(T(.45),.05,.12)*(.3+lento(.45,40)),.6,'64k')
grava('rangido',rev(rangido(1.6,170)+.5*rangido(1.6,96),1.5,.4,.3))
s=5.;t=T(s);w=bp(pink(s),350,9000)*.9+bp(N(s),120,500)*.5;grava('chuveiro',loop(w*(.9+.2*lento(s,9)),.8),.8,lp=True)
t=T(.6);x=np.zeros(int(1.6*SR));[put(x,gota(),q,g) for q,g in ((0,1),(.33,.6),(.71,.8),(1.02,.4))];grava('gotas',x,.7)
s=4.;t=T(s);grava('agua_cano',loop(bp(pink(s),160,1100)*(.7+.5*lento(s,6)),.6),.6,lp=True)
t=T(3.4);grava('sino',rev(metal([1046,1052,2110,2794,3920,5600],3.4,[1.1,1.,.6,.4,.25,.1],[1,.8,.55,.4,.25,.15])+bp(N(3.4),2000,9000)*env(t,.001,.006),2.2,.6,.28,6000),.85)
s=3.2;t=T(s);x=np.zeros(len(t));put(x,sat(bp(N(1.2),40,900)*env(T(1.2),.01,.3)*2,2),0,1);[put(x,bp(N(.3),80,1800)*env(T(.3),.002,.05),R.uniform(.1,2.2),R.uniform(.2,.9)) for _ in range(26)];x+=brown(s)*np.exp(-t/.8)*.5;grava('desaba',rev(x,1.8,.5,.25,3200),.97)
t=T(1.6);x=np.sin(2*np.pi*(58*t-14*t*t))*env(t,.003,.18)*2+bp(N(1.6),50,700)*env(t,.003,.12)*1.4;put(x,areia(1.1,800,7000)*env(T(1.1),.02,.3),.12,.5);grava('queda',rev(sat(x,2),1.6,.4,.25,2000),.97)
s=1.8;x=np.zeros(int(s*SR));[put(x,np.sin(2*np.pi*(56*T(.25)-40*T(.25)**2))*env(T(.25),.008,.05),q,g) for q,g in ((.05,1),(.33,.7),(.95,1),(1.23,.7))];grava('coracao',x,.85,lp=True)
s=3.4;t=T(s);b=lambda a,z:bp(N(s),a,z);grava('respira',b(500,2600)*np.clip(np.sin(2*np.pi*t/s),0,1)**1.5*.6+b(300,1700)*np.clip(-np.sin(2*np.pi*t/s),0,1)**1.3,.5,lp=True)
t=T(.35);x=bp(N(.35),1500,8000)*env(t,.001,.006);put(x,bp(N(.2),900,6000)*env(T(.2),.002,.012),.07,.8);grava('foto',x,.7)
t=T(.09);grava('clique',bp(N(.09),1200,7000)*env(t,.001,.006)+np.sin(2*np.pi*900*t)*env(t,.001,.008)*.5,.6,'64k');grava('ui',np.sin(2*np.pi*330*T(.16))*env(T(.16),.003,.03)+bp(N(.16),700,2500)*env(T(.16),.001,.008)*.5,.4,'64k')
t=T(3.);x=sum(np.sin(2*np.pi*np.cumsum(f*(1+.02*lento(3.,14)))/SR+k) for k,f in enumerate((311,329,466,493,698,740,1108)))*env(t,.012,.55)*.3+np.sin(2*np.pi*(52*t-7*t*t))*env(t,.004,.5)*1.6+bp(N(3.),200,5000)*env(t,.004,.09);grava('susto',rev(sat(x,1.6),2.4,.7,.3),.97)
s=5.;t=T(s);z=t/s;grava('tensao',rev(sum(np.sin(2*np.pi*np.cumsum(f*(1+.06*z+.01*lento(s,8)))/SR) for f in (73,77.8,110,116.5,220.4,233))*np.minimum(z*1.6,1)*np.minimum((1-z)*8,1),2.,.6,.4),.7)
s=2.4;t=T(s);x=bp(pink(s),160,1400)*(.25+.75*np.abs(np.sin(2*np.pi*3.1*t)))*np.minimum(t/.3,1);put(x,np.sin(2*np.pi*(90*T(1.)+70*T(1.)**2))*np.sin(np.pi*T(1.))**2,.8,1.2);grava('goma',rev(x,1.2,.3,.25,2500))
t=T(.8);grava('estouro',rev(sat(bp(N(.8),120,4000)*env(t,.001,.03)*2+np.sin(2*np.pi*(150*t-90*t*t))*env(t,.002,.07),2),1.,.3,.25))
t=T(1.);x=metal([780,1630,2950],1.,[.1,.07,.04])+bp(N(1.),400,7000)*env(t,.02,.09);grava('gancho',rev(x,1.,.25,.2))
s=.5;grava('chiado',bp(N(.5),900,5200)*env(T(.5),.004,.13)+put(np.zeros(int(.5*SR)),bp(N(.1),400,6000)*env(T(.1),.001,.01),.0,1.6),.5)
t=T(2.4);grava('vento_corre',bp(pink(2.4),150,2400)*np.minimum(t/1.9,1)**2*np.exp(-np.maximum(t-2.0,0)/.1),.8)
s=5.2;t=T(s);x=np.zeros(len(t));x+=bp(pink(s),150,2600)*np.clip(t/1.9,0,1)**2*np.exp(-np.maximum(t-2.0,0)/.12)*1.1;put(x,rangido(.6,120),1.45,.5)
ba=T(2.8);k=sat(np.sin(2*np.pi*(56*ba-6*ba*ba))*env(ba,.002,.35)*2.4+metal([74,121,187,302,466,811],2.8,[.9,.7,.5,.35,.2,.1],[1,.8,.7,.5,.3,.2])+bp(N(2.8),70,2200)*env(ba,.002,.1)*2,2);x=np.r_[x,np.zeros(SR)];put(x,k,2.06,2.2);put(x,metal([420,900],.4,[.05,.03])+bp(N(.4),500,5000)*env(T(.4),.001,.02),3.75,.7);grava('vinheta',rev(x,2.6,.75,.3,3600),.97,'128k')
# ---- vozes
def ler(p): w=wave.open(p);x=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768;return resample_poly(x,SR//100,w.getframerate()//100)
for p in sorted(glob.glob(W+'/voz/*.wav')):
    n=os.path.basename(p)[:-4];x=ler(p);x/=np.abs(x).max()
    if n[0]=='g':
        x=np.r_[np.zeros(int(.35*SR)),x,np.zeros(int(.3*SR))];i=np.arange(len(x));x=np.interp(i+26*np.sin(2*np.pi*.9*i/SR)+7*np.sin(2*np.pi*6.3*i/SR),i,x);x=sat(bp(x,380,3300,3)*2.2,2.6)*.8;x+=bp(N(len(x)/SR+1)[:len(x)],700,4200)*.028
        for _ in range(int(len(x)/SR*7)): put(x,bp(N(.01),1000,8000)*env(T(.01),.0005,.002),R.uniform(0,len(x)/SR-.02),R.uniform(.05,.25))
        put(x,bp(N(.12),500,6000)*env(T(.12),.001,.02),0.02,.6);x=rev(x,1.8,.45,.22,3000)
    elif n[0]=='c': x=sat(bp(x,260,3800,3)*2,1.8)
    else: x=rev(x,1.1,.25,.12)
    grava(n,x,.9,'80k','voz')
print(len(os.listdir(OUT+'/som')),'sons',sum(os.path.getsize(p) for p in glob.glob(OUT+'/som/*')+glob.glob(OUT+'/voz/*'))//1024,'KB')
