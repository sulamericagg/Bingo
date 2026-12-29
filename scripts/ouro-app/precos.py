"""Preço dos combustíveis: lê o resumo semanal da ANP e escreve src/games/ouro/precos-anp.ts.
Página: gov.br/anp > Preços > Levantamento de preços de combustíveis, arquivo resumo_semanal_lpc_*.xlsx
  python3 scripts/ouro-app/precos.py resumo.xlsx"""
import sys, re, unicodedata, json
import openpyxl

UFS = {'RIO GRANDE DO SUL': 'RS', 'SANTA CATARINA': 'SC', 'PARANA': 'PR', 'PARA': 'PA', 'AMAZONAS': 'AM'}
PRODUTO = {'OLEO DIESEL S10': 0, 'OLEO DIESEL': 1, 'GASOLINA COMUM': 2, 'ETANOL HIDRATADO': 3}
lim = lambda s: re.sub(r'\s+', ' ', unicodedata.normalize('NFD', str(s)).encode('ascii', 'ignore').decode().upper().replace("'", ' ')).strip()
rede = json.load(open('src/ouro-app/brasil/dados/rede.json', encoding='utf8'))
nome = {(c[2], lim(c[1])): c[0] for c in rede['cidades']}
w = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
uf, cid, semana = {}, {}, ''
for aba, alvo in (('ESTADOS', 0), ('MUNICIPIOS', 1)):
    for r in w[aba].iter_rows(values_only=True):
        v = list(r)
        if lim(v[4] or '') not in PRODUTO: continue
        p, preco = PRODUTO[lim(v[4])], round(float(v[7]), 2)
        if alvo == 0:
            u = UFS.get(lim(v[3])); semana = f'{str(v[0])[:10]} a {str(v[1])[:10]}'
            if u: uf.setdefault(u, [0] * 4)[p] = preco
        else:
            i = nome.get((UFS.get(lim(v[2])), lim(v[3])))
            if i: cid.setdefault(i, [0] * 4)[p] = preco
assert len(uf) == 5 and all(all(x) for x in uf.values()), uf
linha = lambda d: ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in d.items())
open('src/games/ouro/precos-anp.ts', 'w', encoding='utf8').write(f'''/* gerado por scripts/ouro-app/precos.py. Fonte: ANP, Levantamento de Preços de Combustíveis, preço médio de revenda, {semana}.
 * Ordem: diesel S10, diesel S500, gasolina comum, etanol; reais por litro; 0 = a cidade não teve pesquisa desse produto (vale o do estado). */
export type Quatro = [number, number, number, number];
export const SEMANA = '{semana}';
export const ESTADOS: Record<string, Quatro> = {{
{linha(uf)}}};
export const CIDADE: Record<string, Quatro> = {{
{linha(cid)}}};
''')
print(len(nome), 'cidades do jogo;', len(cid), 'com pesquisa própria;', semana)
