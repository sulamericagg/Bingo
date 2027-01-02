import numpy as np,gzip,os,sys
S=os.environ['VICTOR_TRAB']+'/'
D=os.environ['VICTOR_BASE']+'/';A=os.environ['VICTOR_PECAS']+'/'
def obj(p):
    v=[];vt=[];F=[];g=''
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f': q=[c.split('/') for c in s[1:]];F.append((g,[int(c[0])-1 for c in q],[int(c[1])-1 for c in q]))
    return np.array(v),np.array(vt),F
def delta(n,N=19158):
    Z=np.zeros((N,3))
    for l in gzip.open(D+'targets/'+n+'.target.gz','rt'):
        s=l.split()
        if len(s)==4 and s[0][0]!='#': Z[int(s[0])]=[float(x) for x in s[1:]]
    return Z
def corpo(alvos):
    V,T,F=obj(D+'3dobjs/base.obj');V0=V.copy();o=.75
    for ag,w in (('young',1-o),('old',o)):
        V+=w*delta(f'macrodetails/caucasian-male-{ag}')
        V+=w*.6*delta(f'macrodetails/universal-male-{ag}-averagemuscle-minweight')+w*.4*delta(f'macrodetails/universal-male-{ag}-averagemuscle-averageweight')
    for n,w in alvos.items():
        for q in ((n.replace('*','l'),n.replace('*','r')) if '*' in n else (n,)): V+=w*delta(q)
    return V,T,F
