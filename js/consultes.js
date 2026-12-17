/* Llistes i totals que surten a les pantalles i als Excel. No toquen res: només calculen. */
import { ara } from './util.js';

const igual = (a, b) => String(a ?? '') === String(b ?? '');
const suma = (files) => files.reduce((total, f) => total + f.Import, 0);

/** Un moviment d'immoble compta al banc si està pagat o és repercutible. */
export const esPagat = (m) => m.Estat === 'Pagat' || /^repercutible,/i.test(m.Estat ?? '');
export const esIngres = (m) => m.Ingres_despesa === 'Ingrés';
export const esDespesa = (m) => m.Ingres_despesa === 'Despesa';

const ALIES_DESTINATARI = {
    'Venda actius': 'Compra/venda d’actius',
    'Venda d’actius': 'Compra/venda d’actius',
    'Desp.Bancs': 'Desp. Bancs',
    Cap: 'CAP',
    'Serv.Medics - SANITAS': 'Serveis Mèdics - SANITAS',
    'IRPF-Exerc.anter/Altres impost.': 'IRPF-IP - Exer.ante-Altres impost.',
};
/** Nom actual d'un destinatari que s'havia guardat amb un nom antic. */
export const destinatariActual = (nom) => ALIES_DESTINATARI[nom] ?? nom;

export const DESTINATARIS = {
    'Ingrés': ['Interessos', 'AXA', 'INSS', 'Serveis Mèdics - SANITAS', 'IRPF-Exer.ante-Altres impost.', 'Entre comptes', 'Compra/venda d’actius', 'CAP', 'Altres'],
    'Despesa': ['Vacances', 'Desp. Bancs', 'Pròpies', 'Descendents', 'Família', 'Entre comptes', 'Serveis Mèdics - SANITAS', 'IRPF-IP - Exer.ante-Altres impost.', 'Compra/venda d’actius', 'CAP', 'Altres'],
};
export const SUBTIPUS = {
    'Ingrés': ['Lloguer', 'Fiança i Dipòsit', 'Devolució de INCASOL', 'Repercutits', 'Altres'],
    'Despesa': ['IBI', 'Escala', 'Assegurança', 'Reparacions', 'Brosses', 'A càrrec propietat', 'Devolució Fiança i Dipòsit', 'Ingrés a INCASOL', 'Altres'],
};
export const ESTATS = {
    'Ingrés': ['Pagat', 'No pagat', 'Repercutible, devolució pagada'],
    'Despesa': ['Pagat', 'No pagat', 'Repercutible, pendent de devolució'],
};

/** Ordre per text com el de la base de dades (per codi de caràcter, no alfabètic). */
export const perText = (camp) => (a, b) => {
    const [x, y] = [String(a[camp] ?? ''), String(b[camp] ?? '')];
    return x < y ? -1 : x > y ? 1 : 0;
};

const ORDRES = {
    Data_DESC: (a, b) => perText('Data1')(b, a),
    Data_ASC: perText('Data1'),
    Import_DESC: (a, b) => b.Import - a.Import,
    Import_ASC: (a, b) => a.Import - b.Import,
};
const ordena = (files, ordre) => files.sort(ORDRES[ordre] ?? ORDRES.Data_DESC);

const numero = (text) => (text ? Number(text) : 0);
function passaFiltres(m, f) {
    return (!f.tipus || m.Ingres_despesa === f.tipus)
        && (!f.des || m.Data1 >= f.des)
        && (!f.fins || m.Data1 <= f.fins)
        && (!numero(f.min) || m.Import >= numero(f.min))
        && (!numero(f.max) || m.Import <= numero(f.max));
}

export const pisos = (dades) => dades.pisos.toSorted(perText('us'));
export const bancs = (dades) => dades.bancs.toSorted(perText('Nom'));
export const nomPis = (dades, id) => dades.pisos.find((p) => igual(p.id, id))?.nom ?? null;
export const nomBanc = (dades, id) => dades.bancs.find((b) => igual(b.id, id))?.Nom ?? '';

/* ---------- Immobles ---------- */

export function movimentsImmoble(dades, idPis, f = {}, ordre) {
    return ordena(dades.ingressos_despeses.filter((m) => igual(m.Pis, idPis)
        && passaFiltres(m, f)
        && (!f.subtipus || m.Tipus === f.subtipus)
        && (!f.estat || (f.estat === 'Pagat' ? esPagat(m) : m.Estat === f.estat))), ordre);
}

function totalsImmoble(files) {
    const part = (tipus, filtre) => suma(files.filter((m) => tipus(m) && filtre(m)));
    const pendent = (m) => m.Estat === 'No pagat';
    return {
        cobrats: part(esIngres, esPagat),
        pagades: part(esDespesa, esPagat),
        perCobrar: part(esIngres, pendent),
        perPagar: part(esDespesa, pendent),
        net: suma(files.filter(esIngres)) - suma(files.filter(esDespesa)),
    };
}

/** Files del resum econòmic d'un immoble. */
export function resumImmoble(dades, idPis, filtrats) {
    const tots = movimentsImmoble(dades, idPis, {}, 'Data_ASC');
    const { any, mes } = ara();
    return [
        ['Acumulat', totalsImmoble(tots)],
        ['Any (actual)', totalsImmoble(tots.filter((m) => m.Data1.slice(0, 4) === any))],
        ['Mes (actual)', totalsImmoble(tots.filter((m) => m.Data1 === mes))],
        ['Filtre (actual)', totalsImmoble(filtrats)],
    ];
}

export const llogaters = (dades, idPis) => dades.llogater.filter((l) => igual(l.Pis, idPis)).sort((a, b) => perText('Data_fi')(b, a));

export function llogaterActual(dades, idPis) {
    const avui = ara().dia;
    return dades.llogater.find((l) => igual(l.Pis, idPis) && l.Data_inici <= avui && avui <= l.Data_fi) ?? null;
}

/** Hi ha un altre contracte del mateix immoble que se solapa amb aquestes dates? */
export function contracteSolapat(dades, idPis, inici, fi, idLlogater) {
    return dades.llogater.some((l) => igual(l.Pis, idPis) && !igual(l.id, idLlogater)
        && ((l.Data_inici < fi && l.Data_fi > inici) || (l.Data_inici < inici && l.Data_fi > inici)));
}

/* ---------- Comptes ---------- */

/**
 * Moviments d'un compte: els dels immobles que hi estan vinculats i els propis del compte.
 * «Origen» diu de quina taula ve cada un.
 */
export function movimentsBanc(dades, idBanc, f = {}, ordre) {
    const noms = new Map(dades.pisos.map((p) => [String(p.id), p.nom]));
    const immobles = f.destinatari ? [] : dades.ingressos_despeses
        .filter((m) => igual(m.Banc, idBanc) && esPagat(m) && passaFiltres(m, f) && (!f.immoble || igual(m.Pis, f.immoble)))
        .map((m) => ({ ...m, Destinatari: '-', Immoble: noms.get(String(m.Pis)) ?? '-', Origen: 'ingressos_despeses' }));
    const propis = f.immoble ? [] : dades.i_d_bancs
        .filter((m) => igual(m.Nom_banc, idBanc) && passaFiltres(m, f) && (!f.destinatari || destinatariActual(m.Destinatari) === f.destinatari))
        .map((m) => ({ ...m, Destinatari: destinatariActual(m.Destinatari), Immoble: '-', Origen: 'i_d_bancs' }));
    return ordena([...immobles, ...propis], ordre);
}

const totalsBanc = (files) => {
    const [ingressos, despeses] = [suma(files.filter(esIngres)), suma(files.filter(esDespesa))];
    return { ingressos, despeses, import: ingressos - despeses };
};

export function resumBanc(dades, idBanc, filtrats) {
    const tots = movimentsBanc(dades, idBanc, {}, 'Data_ASC');
    const { any, mes } = ara();
    return [
        ['Acumulat', totalsBanc(tots)],
        ['Any (actual)', totalsBanc(tots.filter((m) => m.Data1.slice(0, 4) === any))],
        ['Mes (actual)', totalsBanc(tots.filter((m) => m.Data1 === mes))],
        ['Filtre (actual)', totalsBanc(filtrats)],
    ];
}

export const saldoBanc = (dades, idBanc) => totalsBanc(movimentsBanc(dades, idBanc)).import;

/** Opcions del filtre «Destinatari/origen». */
export function destinatarisFiltre(dades) {
    const noms = new Set([...DESTINATARIS['Ingrés'], ...DESTINATARIS.Despesa]);
    dades.i_d_bancs.forEach((m) => m.Destinatari?.trim() && noms.add(destinatariActual(m.Destinatari)));
    return [...noms].sort((a, b) => a.localeCompare(b, 'ca', { sensitivity: 'base', numeric: true }));
}

/** Immobles que tenen algun moviment en un compte. */
export function immoblesBanc(dades, idBanc) {
    const ids = new Set(dades.ingressos_despeses.filter((m) => igual(m.Banc, idBanc) && esPagat(m)).map((m) => String(m.Pis)));
    return dades.pisos.filter((p) => ids.has(String(p.id))).sort(perText('nom'));
}
