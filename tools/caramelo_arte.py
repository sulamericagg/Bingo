"""Setor 05, caramelo: placas, papeis, mostrador do relogio de calor e sons (sintese propria).
Uso: caramelo_arte.py <pasta assets>"""
import sys,os,math,subprocess,numpy as np
D=os.path.dirname(os.path.abspath(__file__));J=(sys.argv[1] if len(sys.argv)>1 else D+'/../jogo/assets').rstrip('/')+'/'
# ---------- placas e papeis, com o mesmo desenho dos outros setores
t=open(D+'/placas.py').read();OUT=J+'art';a=t.index("logo=Image.open");ini=t.index('import sys');b=t.index('def placa(');c=t.index("placa('placa_cacau'");d=t.index('def papel(');e=t.index("papel('mapa'")
sys.argv=['x','.',OUT];exec(t[ini:a]+t[b:c]+t[d:e])
placa('placa_tacho','COZIMENTO','SETOR 05  •  NÃO TOQUE NO TACHO');placa('placa_serpentina','RESFRIAMENTO','SETOR 05  •  PISE SÓ NO CARAMELO DURO');placa('placa_galeria','TANQUE GERAL','SETOR 05  •  SEGURE NO CORRIMÃO');placa('placa_menta','CÂMARA DE MENTA','SETOR 06');placa('placa_ducha','DUCHA FRIA','SÓ COM A PONTE LIVRE',768,300);placa('placa_purga','PURGA QUENTE','PUXE ANTES DA DUCHA',768,300)
papel('doc_tacho','PONTO DO CARAMELO','Cozimento  •  '+ANO,['Cada receita tem o seu desenho. O desenho do dia fica no relógio de calor.','Procure o desenho na tabela gravada no tacho e pendure um peso em cada gancho.','Ligue a pá e segure o ponteiro na faixa. Fogo sobe, água desce.'],'Setor 05',mao='Sem vidro, só eu sei a faixa.')
papel('doc_serpentina','SERPENTINA DE GELO','Resfriamento  •  '+ANO,['O cartão de calibração traz o ciclo e a cor do caramelo.','A tabela gravada no tanque diz quantos litros por minuto usar.','As válvulas somam: uma dá 1 litro, outra dá 2, outra dá 4.','Com frio de menos ele afunda. Com frio demais ele racha.'],'Setor 05',mao='Antes de pisar, bata com o pé.')
papel('doc_galeria','AVISO AOS OPERADORES','Tanque geral  •  '+ANO,['Cinco ralos drenam a galeria. Todos têm que ficar secos.','O caramelo corre para onde tem calor e para onde tem movimento.','Quem encosta nos canos de vapor e fica parado não chama a atenção dele.'],'Setor 05',mao='Contei seis ralos ontem.')
# ---------- mostrador do relogio de calor: numeros apagados, faixa queimada (a faixa certa so aparece no celular)
n=768;im=Image.new('RGB',(n,n),(222,206,166));d=ImageDraw.Draw(im);rg=np.random.default_rng(9)
for k in range(51):
    g=math.radians(220-260*k/50);r0=300 if k%5 else 276;d.line([384+r0*math.cos(g),384-r0*math.sin(g),384+330*math.cos(g),384-330*math.sin(g)],fill=(40,24,18),width=7 if k%5==0 else 4)
d.text((384,560),'CALOR',font=F('b',46),fill=(60,26,22),anchor='mm');d.text((384,608),'PONTO DO CARAMELO',font=F('r',26),fill=(90,50,40),anchor='mm')
a=np.asarray(im,np.float32);y,x=np.mgrid[0:n,0:n];R_=np.hypot(x-384,y-384);ru=np.zeros((n,n),np.float32)
for s in (6,14,30): q=Image.fromarray((rg.random((s,s))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC);ru+=np.asarray(q,np.float32)/255/3
m=np.clip((ru-.47)*7+np.clip((R_-180)/160,0,1)*.9,0,1)*np.clip((380-R_)/50,0,1);m=np.clip(m*(ru>.36),0,1)*.86
a=a*(1-m[...,None])+np.array([58,32,16])*m[...,None];velho(Image.fromarray(a.astype(np.uint8)),1.1).save(OUT+'/mostrador_calor.jpg',quality=88)
# ---------- ficha (arte de frente) para o inventario
# ---------- sons
from scipy.signal import butter,sosfilt
SR=44100;R=np.random.default_rng(27);O=J+'som/';T=lambda s:np.arange(int(s*SR))/SR;N=lambda s:R.standard_normal(int(s*SR))
bp=lambda x,a,b:sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x);lp=lambda x,f:sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
def lento(s,f): n=int(s*f)+3;return np.interp(np.arange(int(s*SR))/SR*f,np.arange(n),R.random(n))
def put(x,y,t,g=1): i=int(t*SR);m=min(len(y),len(x)-i);x[i:i+m]+=y[:m]*g
def grava(n,x,p,volta=False):
    x=x/np.abs(x).max()*p
    if volta: k=int(.25*SR);f=np.linspace(0,1,k);ini=x[:k]*f+x[-k:]*(1-f);x=np.concatenate([ini,x[k:-k]])
    else: x[-900:]*=np.linspace(1,0,900)
    subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=(x*32767).astype('<i2').tobytes(),check=True)
def bolha(f,dur,grosso=1.):   # bolha grossa: tom que sobe e estala no fim
    t=T(dur);ph=2*np.pi*np.cumsum(f*(1+.9*(t/dur)**2.2))/SR;y=np.sin(ph)*np.sin(np.pi*np.minimum(t/dur,1))**.8;y+=.35*np.sin(2*ph+.5)*(t/dur)
    k=int(.03*SR);e=bp(N(.03),300,2200)*np.exp(-T(.03)/.006);y[-k:]+=e[:k]*.9*grosso;return y
def ferve(s,taxa,fa,fb,chao=.10):
    x=chao*lp(N(s),240)*(.6+.8*lento(s,5))
    for _ in range(int(s*taxa)): du=R.uniform(.05,.20);put(x,bolha(R.uniform(fa,fb),du),R.uniform(0,s-du),R.uniform(.2,1)**1.6)
    return x
grava('borbulha',ferve(6.25,22,70,210),.6,True)
s=2.6;x=ferve(s,16,42,110,.25);e=np.clip(T(s)/1.2,0,1)**1.4;x=x*e;put(x,bolha(38,.55,2.2),1.75,2.6);put(x,bolha(52,.3,2),2.2,1.6);grava('bolhao',np.tanh(x*.9),.9)
for i in range(3):   # fio grosso esticando: atrito que muda de tom
    s=1.1;t=T(s);f=R.uniform(150,210)*(1+.7*(t/s)**1.5);ph=2*np.pi*np.cumsum(f*(1+.05*lento(s,40)))/SR;y=np.tanh(3*np.sin(ph)*(lento(s,34)>.35))*.35+bp(N(s),380,1700)*np.clip(lento(s,48)-.35,0,1);grava(f'estica{i}',lp(y,2600)*np.sin(np.pi*t/s)**.7,.6)
s=2.8;x=.25*bp(N(s),2400,9000)*np.exp(-T(s)/1.3)   # gelo correndo: chiado e estalos finos que aceleram
for _ in range(170): f=R.uniform(1800,7600);y=np.sin(2*np.pi*f*T(.05))*np.exp(-T(.05)/R.uniform(.002,.010));put(x,y,s*R.beta(1.5,2.1)*.97,R.uniform(.1,.8))
grava('gelo',x*np.minimum(1,T(s)/.06),.7)
for i in range(2):   # bala dura quebrando
    s=.9;x=np.zeros(int(s*SR));put(x,bp(N(.12),200,1500)*np.exp(-T(.12)/.02),0,2.4)
    for _ in range(60): f=R.uniform(1400,6800);y=(np.sin(2*np.pi*f*T(.07))+.5*np.sin(2*np.pi*f*2.3*T(.07)))*np.exp(-T(.07)/R.uniform(.004,.018));put(x,y,min(.8,R.exponential(.11)),R.uniform(.15,.9))
    grava(f'trinca{i}',x,.85)
s=5.25;t=T(s);x=lp(N(s),420)*(.7+.5*lento(s,7))*1.2+bp(N(s),300,1100)*lento(s,16)*.5
for _ in range(50): du=R.uniform(.06,.16);put(x,bolha(R.uniform(90,240),du),R.uniform(0,s-du),.5)
grava('calda',x,.7,True)
s=3.25;x=bp(N(s),1200,8800)*(.75+.35*lento(s,26))+.4*bp(N(s),220,800);grava('jato',x,.55,True)
s=1.6;t=T(s);x=ferve(s,20,60,150,.2)*np.sin(np.pi*t/s)**.6+.5*bp(N(s),160,900)*np.clip(lento(s,18)-.3,0,1)*np.sin(np.pi*t/s);grava('escorre',x,.8)
s=2.4;t=T(s);f=74+26*np.sin(np.pi*t/s)+6*lento(s,9);ph=2*np.pi*np.cumsum(f)/SR;v=np.tanh(2.2*(np.sin(ph)+.5*np.sin(2*ph+.4)+.3*np.sin(3.02*ph)));x=(v*(.55+.45*np.sin(2*np.pi*13*t+3*lento(s,4)))+.8*ferve(s,26,50,140,.15))*np.sin(np.pi*t/s)**.6;grava('gorgolo',lp(x,1500),.9)   # voz do bicho: garganta cheia de calda
print('arte e sons ok')
