"""folga entre pecas na pose de repouso"""
from pecas import *
from assa import solda
PC=pickle.load(open(SAI+'pecas.pkl','rb'));r=lambda f:[p for p in PC if f(p['nome'])]
def b(ps): V,F,_,_=solda(ps);return bvh(V,F)
cam=b(r(lambda n:n[:3] in('fre','cos','man')));cal=b(r(lambda n:n.startswith('c_')))
for p in PC:
    if p['no'] in('suspensorio','gravata','cinto','broche') or p['nome'] in('gola','vista','botao_gola') or p['nome'].startswith('punho'):
        d=[]
        for q in p['G'][::max(1,p['k'][0]),::p['k'][1]].reshape(-1,3):
            a,n=perto(cal if p['no']=='cinto' else cam,q);d.append((q-a)@n)
        d=np.array(d)*1000;print('%-12s folga mm min %.1f  mediana %.1f  max %.1f'%(p['nome'],d.min(),np.median(d),d.max()))
