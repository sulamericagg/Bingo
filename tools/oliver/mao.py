"""Maos do Oliver: malha e pele do MakeHuman (CC0), postas em T-pose com a palma para baixo. Metros, z para cima, frente = -y, esquerda dele = +x."""
import os,json,gzip,numpy as np
T=os.environ.get('TRAB','/tmp/oliver_1930');MH=T+'/mh/data/'
DED=('thumb','index','middle','ring','pinky');NOM=dict(thumb='polegar',index='indicador',middle='medio',ring='anelar',pinky='minimo')
un=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def le():
    V=[];VT=[];G='';F=[];FT=[];J={}
    for l in open(MH+'base.obj',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': VT.append([float(x) for x in s[1:3]])
        elif s[0]=='g': G=s[1] if len(s)>1 else ''
        elif s[0]=='f':
            c=[q.split('/') for q in s[1:]];i=[int(q[0])-1 for q in c]
            if G=='body': F.append(i);FT.append([int(q[1])-1 for q in c])
            elif G.startswith('joint'): J.setdefault(G,set()).update(i)
    V=np.array(V)
    for n,w in (('caucasian-male-young',1.),('universal-male-young-averagemuscle-minweight',1.)):
        for l in gzip.open(MH+n+'.target.gz','rt'):
            s=l.split()
            if len(s)==4 and s[0][0]!='#': V[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
    return V,np.array(VT),F,FT,{k:V[sorted(v)].mean(0) for k,v in J.items()}
def junta(r,J,o,p='head'): c=r[o][p];return J[c['cube_name']] if c.get('cube_name') in J else np.array(c['default_position'])
def faz(pulso,ponta):
    """pulso e ponta do dedo medio da mao esquerda, no mundo. Devolve malha subdividida, uv, pesos por osso e juntas."""
    V,VT,F,FT,J=le();r=json.load(open(MH+'rig.game_engine.json'));r=r.get('bones',r);W=json.load(open(MH+'weights.game_engine.json'));W=W.get('weights',W)
    os_=['lowerarm_l','hand_l']+[f'{d}_0{k}_l' for d in DED for k in (1,2,3)];w=np.zeros((len(V),len(os_)))
    for j,o in enumerate(os_):
        for i,x in W[o]: w[i,j]=x
    jt={o:junta(r,J,o) for o in os_};tp={o:junta(r,J,o,'tail') for o in os_}
    # base da mao: eixo pulso->medio, e lado indicador->minimo
    a=jt['hand_l'];m=V[np.argmax(((V-a)@un(jt['middle_01_l']-a))*(w[:,os_.index('middle_03_l')]>.5))];e1=un(m-a);e2=jt['pinky_01_l']-jt['index_01_l'];e2=un(e2-e1*(e2@e1));e3=np.cross(e1,e2)
    d=ponta-pulso;L=np.linalg.norm(d);esc=L/np.linalg.norm(m-a);f1=un(d);f2=np.array([0,1.,0]);f2=un(f2-f1*(f2@f1));f3=np.cross(f1,f2)       # minimo para tras (+y), dorso para cima
    M=(np.c_[f1,f2,f3]@np.c_[e1,e2,e3].T)*esc;pos=lambda X:(X-a)@M.T+pulso
    X=pos(V);jt={k:pos(v) for k,v in jt.items()};tp={k:pos(v) for k,v in tp.items()}
    # dedos mais retos: gira cada falange para o plano da mao
    def gira(X,c,ax,ang): k=un(ax);K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);R=np.eye(3)+np.sin(ang)*K+(1-np.cos(ang))*K@K;return (X-c)@R.T+c
    for dd in DED[1:]:
        for k in (1,2,3):
            o=f'{dd}_0{k}_l';c=jt[o];fim=jt[f'{dd}_0{k+1}_l'] if k<3 else tp[o];v=fim-c;ang=np.arctan2(v[2],np.hypot(v[0],v[1]));alvo=(-.10,-.16,-.14)[k-1];da=(alvo-ang)*.8;ax=np.cross(un(v*[1,1,0]),[0,0,1.]);js=[os_.index(f'{dd}_0{q}_l') for q in range(k,4)];ws=w[:,js].sum(1)[:,None];X=X*(1-ws)+gira(X,c,ax,da)*ws
            for q in range(k,4):
                n=f'{dd}_0{q}_l'
                if q>k: jt[n]=gira(jt[n],c,ax,da)
                tp[n]=gira(tp[n],c,ax,da)
    keep=(w[:,1:].sum(1)>.02)|((w[:,0]>.5)&(((X-pulso)@f1)>-.055));FQ=[(f,t) for f,t in zip(F,FT) if all(keep[i] for i in f)]
    import bpy
    u=np.unique([i for f,_ in FQ for i in f]);mp={v:k for k,v in enumerate(u)};me=bpy.data.meshes.new('m');me.from_pydata([tuple(x) for x in X[u]],[],[[mp[i] for i in f] for f,_ in FQ]);ul=me.uv_layers.new(name='uv');k=0
    for f,t in FQ:
        for q in t: ul.data[k].uv=VT[q];k+=1
    ob=bpy.data.objects.new('m',me);bpy.context.scene.collection.objects.link(ob);g=[ob.vertex_groups.new(name=o) for o in os_]
    for i,v in enumerate(u):
        for j in range(len(os_)):
            if w[v,j]>0: g[j].add([i],float(w[v,j]),'REPLACE')
    def sub(n):
        ob.modifiers.clear();s=ob.modifiers.new('s','SUBSURF');s.levels=n;bpy.context.view_layer.update();e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get());m2=e.data;m2.calc_loop_triangles();nv=len(m2.vertices);P=np.empty(nv*3);m2.vertices.foreach_get('co',P);t=np.empty(len(m2.loop_triangles)*3,int);m2.loop_triangles.foreach_get('vertices',t);l=np.empty(len(m2.loop_triangles)*3,int);m2.loop_triangles.foreach_get('loops',l);uv=np.empty(len(m2.loops)*2);m2.uv_layers[0].data.foreach_get('uv',uv);pw=np.zeros((nv,len(os_)))
        for q,v in enumerate(m2.vertices):
            for h in v.groups: pw[q,h.group]=h.weight
        P=P.reshape(-1,3);t=t.reshape(-1,3);uv=uv.reshape(-1,2)[l].reshape(-1,3,2);c=P.mean(0);vol=(np.cross(P[t[:,0]]-c,P[t[:,1]]-c)*(P[t[:,2]]-c)).sum();return (P,t,uv,pw) if vol>0 else (P,t[:,::-1],uv[:,::-1],pw)
    nomes=['antebraco','mao']+[f'{NOM[d]}_{k}' for d in DED for k in (1,2,3)];return sub(1),sub(2),nomes,{n:jt[o] for n,o in zip(nomes,os_)}
if __name__=='__main__':
    a,b,n,j=faz(np.array([.632,.018,1.428]),np.array([.803,.018,1.424]));print(len(a[1]),len(b[1]),a[0].min(0).round(3),a[0].max(0).round(3),a[2].min((0,1)),a[2].max((0,1)));print({k:v.round(3).tolist() for k,v in j.items()})
