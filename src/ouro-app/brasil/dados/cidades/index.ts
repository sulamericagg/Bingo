/* feito por scripts/brasil/5-cidade.py — vias e prédios: © colaboradores do OpenStreetMap, ODbL 1.0 */
import type { Cru } from '../../cidade';
import chapeco from './chapeco.json';
import cruzalta from './cruzalta.json';
import erechim from './erechim.json';
import floripa from './floripa.json';
import itajai from './itajai.json';
import joinville from './joinville.json';
import osorio from './osorio.json';
import passofundo from './passofundo.json';
import poa from './poa.json';
import rosario from './rosario.json';
import santacruz from './santacruz.json';
import santamaria from './santamaria.json';
import saogabriel from './saogabriel.json';
import tubarao from './tubarao.json';
export const CIDADES_REAIS: Record<string, Cru> = { chapeco, cruzalta, erechim, floripa, itajai, joinville, osorio, passofundo, poa, rosario, santacruz, santamaria, saogabriel, tubarao } as unknown as Record<string, Cru>;
