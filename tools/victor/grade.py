import sys
from tira import *
n,f,c=sys.argv[1],eval(sys.argv[2]),int(sys.argv[3]);faz(n,f,*(sys.argv[4:5] or ['victor_corpo.glb']),seca=len(sys.argv)>5,cols=c)
