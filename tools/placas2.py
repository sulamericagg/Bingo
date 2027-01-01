"""Placas, relogio de pressao e folha das salas do corredor. Reaproveita as funcoes de placas.py sem regravar o resto."""
import os,sys
D=os.path.dirname(os.path.abspath(__file__));t=open(D+'/placas.py').read();OUT=D+'/../jogo/assets/art'
ini=t.index('import sys');a=t.index("logo=Image.open");b=t.index('def placa(');c=t.index("placa('placa_cacau'");d=t.index('def papel(');e=t.index("papel('mapa'")
sys.argv=['x','.',OUT];exec(t[ini:a]+t[b:c]+t[d:e])
import math
placa('placa_caldeira','CASA DA CALDEIRA','SÓ FUNCIONÁRIOS  •  VAPOR QUENTE');placa('placa_torra','TORREFAÇÃO','SETOR 01  •  NÃO ABRA O TAMBOR')
# relogio: arte enviada pela Team Ross, com folga na borda para o aro nao cortar os numeros
r=Image.open(D+'/arte/relogio_pressao.png').convert('RGB').resize((940,940),3);a=np.pad(np.asarray(r),((42,42),(42,42),(0,0)),'reflect');Image.fromarray(a).save(OUT+'/relogio.jpg',quality=90)
papel('doc_pressao','PRESSÃO DE TRABALHO','Porta da Peneira  •  '+ANO,['A porta só sobe com os três relógios no verde.','Cada registro mexe em dois relógios.','No vermelho, continue girando: a válvula alivia e volta ao zero.'],'Casa da caldeira')
papel('doc_chaves','QUADRO DE CHAVES','Torrefação  •  '+ANO,['Cada chave troca mais de uma lâmpada.','A porta só recebe força com as cinco acesas.','O cabo da terceira chave caiu dentro do tambor. Rodar até soltar.'],'Setor 01',mao='Não fui eu que acendi a caldeira.')
