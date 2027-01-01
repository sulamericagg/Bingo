"""Sons do setor 3 (sintese propria) e vozes provisorias do capitulo 2. sons2.py W OUT"""
import sys;src=open('tools/sons.py').read();exec(src.split('# ---- ambientes')[0]);R=np.random.default_rng(31)
i=src.index('def garganta(');exec(src[i:src.index("for i,(s,a,b) in enumerate(((2.2")])
def corda(f,s,d,puxa=.0):
    t=T(s);fq=f*(1+puxa*np.exp(-t/.12)+.012*np.sin(2*np.pi*6*t)*np.exp(-t/.5));ph=np.cumsum(fq)/SR;return sum(np.sin(2*np.pi*ph*k*(1+.0007*k*k))*np.exp(-t/(d/k**.6))/k**.9 for k in range(1,9))*np.minimum(t/.003,1)
def molha(s,a=180,b=1500): t=T(s);f=lento(s,26);return sum(bp(N(s),q*.8,q*1.3,1)*np.clip(lento(s,18)-.35,0,1)*g for q,g in ((a,1.),(a*2.2,.8),(b,.5)))*np.sin(np.pi*np.minimum(t/s,1))**.5
for i,f in enumerate((92,110,73)): grava(f'fio{i}',rev(sat(corda(f,1.8,.7,.5)+.4*corda(f*1.498,1.8,.5,.4)+put(np.zeros(int(1.8*SR)),molha(.25),0,.6),1.6),1.8,.5,.3,3000),.9)
for i in range(3): grava(f'molhado{i}',rev(molha(.6,160+40*i,1300)*2+np.sin(2*np.pi*(95*T(.6)-50*T(.6)**2))*env(T(.6),.01,.08)*.4,.9,.2,.2),.8)
def guincho(s,a,b): t=T(s);f=(a+(b-a)*t/s)*(1+.10*lento(s,16)+.03*np.sin(2*np.pi*31*t));ph=np.cumsum(f)/SR;x=sum(np.sin(2*np.pi*ph*k)*g for k,g in ((1,1),(2,.7),(3,.55),(5,.3),(7,.15)))+N(s)*.25;return sat(bp(x,250,5200)*2,2)
t=T(2.3);grava('guincho',rev(sat((guincho(2.3,520,240)*.7+garganta(2.3,120,60,1.)*.8+molha(2.3)*.5)*env(t,.05,.9),1.8),2.2,.6,.35,4200),.97)
t=T(1.5);grava('chama_goma',rev((corda(58,1.5,.9,-.3)+.5*guincho(1.5,190,250)*np.sin(np.pi*t/1.5)**2+.5*molha(1.5))*np.minimum(t/.1,1),2.,.6,.4,2400),.85)
s=5.;t=T(s);x=bp(brown(s),60,400)*1.2+.5*np.sign(np.sin(2*np.pi*50*t))*.2;[put(x,metal([240,410,760],.16,[.03,.02,.015])*.5+bp(N(.16),300,2400)*env(T(.16),.002,.02)*.4,q) for q in np.arange(.05,4.8,.194)];grava('esteira',loop(x,.5),.7,lp=True)
s=3.;t=T(s);x=bp(brown(s),50,500)*1.1+molha(s,140,1100)*2.2;[put(x,bp(N(.3),80,2200)*env(T(.3),.002,.05)+metal([130,260,520],.3,[.08,.05,.03])*.5,R.uniform(0,2.6),R.uniform(.5,1.1)) for _ in range(22)];grava('moedor',rev(sat(x*np.minimum(1,(s-t)/.4),1.8),1.4,.35,.25),.95)
s=2.1;x=np.zeros(int(s*SR));[put(x,metal([310,690,1240],.2,[.05,.03,.02])*.5+bp(N(.2),400,4200)*env(T(.2),.002,.03)*.6,q,.7) for q in np.arange(.0,1.8,.085)];x+=bp(brown(s),80,600)*.5;put(x,metal([85,170,300],.25,[.1,.08,.05])+bp(N(.25),60,900)*env(T(.25),.002,.05)*2,1.8,1.);grava('grade',rev(x,1.5,.4,.3),.85)
t=T(1.6);grava('guilhotina',rev(sat(np.sin(2*np.pi*(64*t-16*t*t))*env(t,.002,.25)*2.4+metal([97,161,274,455,930],1.6,[.6,.5,.35,.2,.1],[1,.8,.6,.4,.3])+bp(N(1.6),60,3500)*env(t,.001,.07)*2,2.2),2.2,.6,.32,3600),.98)
s=4.;t=T(s);e=np.clip(np.sin(2*np.pi*.5*t)*4,0,1);grava('alarme',loop(rev(bp(sum(np.sin(2*np.pi*np.cumsum(f*(1+.004*np.sin(2*np.pi*5*t)))/SR) for f in (311,466.5))*e,200,1800),1.5,.5,.5,1500)[:int(s*SR)],.2),.5,lp=True)
# perseguicao: pulso a 156 bpm, 16 tempos, feito para repetir
bt=60/156;n=32;s=bt*n;x=np.zeros(int((s+1.5)*SR))
def bumbo(f=52,d=.16): t=T(.5);return np.sin(2*np.pi*(f*t+26*(1-np.exp(-t/.03))*.03))*env(t,.002,d)+bp(N(.5),60,300)*env(t,.001,.02)
for k in range(n*2):
    q=k*bt/2
    if k%2==0: put(x,bumbo(),q,1.0 if k%8 in(0,6) else .55)
    put(x,metal([180,392,811],.18,[.04,.03,.02])*.35+bp(N(.18),1500,7000)*env(T(.18),.001,.018)*.3,q,.5 if k%2 else .25)
    f=[55,55,58.27,55,55,65.41,58.27,51.91][(k//8)%8];u=T(bt*.48);ph=f*2*u;put(x,bp(2*(ph%1)-1,60,900)*env(u,.004,.12),q,.75)
u=T(s);z=sum(np.sin(2*np.pi*np.cumsum(f*(1+.012*lento(s,7)))/SR) for f in (466.2,493.9,698.5,740))*.05*(.4+.6*(np.sin(2*np.pi*u/(bt*16))*.5+.5));x[:len(z)]+=z*1.6
m=int(s*SR);y=x[:m].copy();y[:len(x)-m]+=x[m:];grava('fuga',sat(y*.8,1.6),.9,'112k','musica',lp=True)
j=src.index('def ler(p)');exec(src[j:src.rindex('print(')].replace("'/voz/*.wav'","'/voz2/*.wav'"))
