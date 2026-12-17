/* Els tres Excel de l'aplicació: resum d'un any, moviments d'un immoble i moviments d'un compte. */
import { ara } from './util.js';
import { Full, lletra } from './xlsx.js';
import * as q from './consultes.js';

const MESOS = ['GENER', 'FEBRER', 'MARÇ', 'ABRIL', 'MAIG', 'JUNY', 'JULIOL', 'AGOST', 'SETEMBRE', 'OCTUBRE', 'NOVEMBRE', 'DESEMBRE'];
const FI = ['thin', '000000'];
const VERD = 'd1edd5';
const colorImmoble = (pis) => (pis.us === 'Lloguer' ? 'c8dfe0' : 'cdd1d1');
const suma = (valors) => valors.reduce((a, b) => a + b, 0);

/* ---------- Resum econòmic d'un any ---------- */

function anotacio(m, detall, immoble, tipus) {
    return `${tipus ? `${tipus}: ` : ''}${m.Nom ?? ''} - ${m.Import}€ - DETALL: ${String(detall ?? '').trim() || '-'} - Data: ${m.Data1}${immoble?.trim() ? ` - Immoble: ${immoble}` : ''}`;
}

export function excelAny(dades, any) {
    const full = new Full('Worksheet');
    const mesos = MESOS.map((_, i) => `${any}-${String(i + 1).padStart(2, '0')}`);
    const pisos = q.pisos(dades);
    const bancs = q.bancs(dades);
    const propis = dades.i_d_bancs;
    const pagats = dades.ingressos_despeses.filter(q.esPagat);
    const esDelTipus = { 'Ingrés': q.esIngres, Despesa: q.esDespesa };
    const col = (i) => lletra(i + 2); // la columna A és el nom; el gener comença a la B
    const deBanc = (files, camp, banc) => files.filter((m) => String(m[camp] ?? '') === String(banc.id));
    const textPropi = (m, tipus) => anotacio(m, q.destinatariActual(m.Destinatari), null, tipus);
    const textImmoble = (m, tipus) => anotacio(m, m.Tipus, q.nomPis(dades, m.Pis), tipus);

    full.combina('A1:N1');
    full.posa('A1', `Resum economic any ${any}`);
    full.estil('A1:N1', { negreta: true, mida: 16, horitzontal: 'center', fons: 'edf3ea' });

    full.posa('P2', 'LLEGENDA:');
    full.posa('Q4', 'COMPTES CORRENTS DE BANCS');
    full.posa('Q6', 'IMMOBLES EN LLOGUER');
    full.posa('Q8', "IMMOBLES D'ÚS PROPI");
    full.posa('P10', "LES DESPESES I INGRESOS NOMÉS ES PODEN INTRODUIR UNA ÚNICA VEGADA. LES DESPESES D'IMMOBLES NOMÉS ES PODEN INTRODUIR A LA SECCIÓ IMMOBLES MARCANT EL BANC CORRESPONENT");
    full.estil('P4', { fons: VERD });
    full.estil('P6', { fons: 'c8dfe0' });
    full.estil('P8', { fons: 'cdd1d1' });

    const capcalera = (fila, titol, ultima) => {
        full.posa(`A${fila}`, titol);
        MESOS.forEach((mes, i) => full.posa(col(i) + fila, mes));
        full.posa(`N${fila}`, ultima);
        full.estil(`A${fila}:N${fila}`, { negreta: true });
    };
    const totalFila = (fila, valors) => full.formula(`N${fila}`, `SUM(B${fila}:M${fila})`, suma(valors));

    /** Una fila amb el total de cada mes i, al comentari, el detall dels moviments. */
    const filaMesos = (fila, nom, color, movimentsDelMes, signe = 1) => {
        full.posa(`A${fila}`, nom);
        const valors = mesos.map((mes, i) => {
            const files = movimentsDelMes(mes);
            const total = files.reduce((t, { m }) => t + signe * m.Import, 0);
            full.posa(col(i) + fila, total);
            if (files.length) full.nota(col(i) + fila, files.map((f) => f.text).join('\r\n'));
            return total;
        });
        totalFila(fila, valors);
        if (color) full.estil(`A${fila}:M${fila}`, { fons: color });
    };

    /** Bloc d'ingressos o de despeses. Retorna la fila de la suma i els seus valors. */
    const bloc = (inici, tipus, titol, titolSuma, voresDes) => {
        let fila = inici;
        capcalera(fila++, titol, 'TOTAL');
        const es = esDelTipus[tipus];
        for (const banc of bancs) {
            const delCompte = deBanc(propis, 'Nom_banc', banc).filter(es);
            const delsImmobles = deBanc(pagats, 'Banc', banc).filter(es);
            filaMesos(fila++, banc.Nom, VERD, (mes) => [
                ...delCompte.filter((m) => m.Data1 === mes).map((m) => ({ m, text: textPropi(m) })),
                ...delsImmobles.filter((m) => m.Data1 === mes).map((m) => ({ m, text: textImmoble(m) })),
            ]);
        }
        for (const pis of pisos) {
            const seus = pagats.filter((m) => String(m.Pis) === String(pis.id) && es(m));
            filaMesos(fila++, pis.nom, colorImmoble(pis), (mes) => seus.filter((m) => m.Data1 === mes).map((m) => ({ m, text: textImmoble(m) })));
        }
        full.posa(`A${fila}`, titolSuma);
        const valors = mesos.map((mes) => suma([...propis, ...pagats].filter((m) => m.Data1 === mes && es(m)).map((m) => m.Import)));
        valors.forEach((v, i) => full.posa(col(i) + fila, v));
        totalFila(fila, valors);
        full.estil(`A${fila}:N${fila}`, { negreta: true });
        full.vores(`A${voresDes}:N${fila}`, { totes: FI });
        return { fila, valors: [...valors, suma(valors)] };
    };

    const ingressos = bloc(3, 'Ingrés', `Anotacions d’ INGRESSOS ${any}`, `SUMA INGRESSOS ${any}`, 1);
    const iniciDespeses = ingressos.fila + 3;
    const despeses = bloc(iniciDespeses, 'Despesa', `Anotacions de DESPESES ${any}`, `SUMA DESPESES ${any}`, iniciDespeses);

    let fila = despeses.fila + 3;
    full.posa(`A${fila}`, 'SALDO (DIFERÈNCIA I.-D.)');
    ingressos.valors.forEach((v, i) => full.formula(col(i) + fila, `${col(i)}${ingressos.fila}-${col(i)}${despeses.fila}`, v - despeses.valors[i]));
    full.estil(`A${fila}:N${fila}`, { negreta: true, fons: 'cf8686' });
    full.vores(`A${fila}:N${fila}`, { totes: FI });

    // Saldo de cada compte a final de mes
    fila += 3;
    const iniciSaldos = fila;
    capcalera(fila++, `SALDO COMPTES ${any}`, `A 31-12-${any - 1}`);
    const totals = MESOS.map(() => 0);
    const signe = (m) => (q.esIngres(m) ? m.Import : -m.Import);
    for (const banc of bancs) {
        const moviments = [
            ...deBanc(pagats, 'Banc', banc).map((m) => ({ m, text: textImmoble })),
            ...deBanc(propis, 'Nom_banc', banc).map((m) => ({ m, text: textPropi })),
        ];
        full.posa(`A${fila}`, banc.Nom);
        full.nota(`A${fila}`, `Número de compte: ${banc.Numero_compte ?? ''}\r\nInformació: ${banc.Info ?? ''}`);
        mesos.forEach((mes, i) => {
            const ref = col(i) + fila;
            if (mes > ara().mes) {
                full.posa(ref, 0);
                return;
            }
            const finsAra = moviments.filter(({ m }) => m.Data1 <= mes);
            const total = suma(finsAra.map(({ m }) => signe(m)));
            totals[i] += total;
            full.posa(ref, total);
            const delMes = finsAra.filter(({ m }) => m.Data1.slice(0, 7) === mes).map(({ m, text }) => text(m, q.esIngres(m) ? 'Ingrés' : 'Despesa'));
            if (delMes.length) full.nota(ref, delMes.join('\r\n'));
            else if (finsAra.length) full.nota(ref, 'Aquest mes no hi ha hagut cap movimient relacionat amb aquest banc');
        });
        full.estil(`A${fila}:M${fila}`, { fons: VERD });
        full.posa(`N${fila}`, suma(moviments.filter(({ m }) => m.Data1.slice(0, 4) <= String(any - 1)).map(({ m }) => signe(m))));
        fila++;
    }
    full.posa(`A${fila}`, `SUMA COMPTES ${any}`);
    totals.forEach((v, i) => full.formula(col(i) + fila, `SUM(${col(i)}${iniciSaldos + 1}:${col(i)}${fila - 1})`, v));
    full.estil(`A${fila}:N${fila}`, { negreta: true });
    full.vores(`A${iniciSaldos}:N${fila}`, { totes: FI });

    // Despeses i ingressos segons el destinatari o origen
    fila += 3;
    const iniciDestinataris = fila;
    for (const [tipus, nom, factor] of [['Despesa', 'DESPESES', -1], ['Ingrés', 'INGRESSOS', 1]]) {
        capcalera(fila, `${nom} DESTINATARI/ORIGEN:`, 'TOTAL');
        full.nota(`A${fila}`, `${nom} SEGONS DESTINATARI/ORIGEN (NO SUMA AL TOTAL, JA ESTAN CONTABILITZADES ALS COMPTES CORRENTES CORRESPONENTS)`);
        fila++;
        const seus = propis.filter(esDelTipus[tipus]).map((m) => ({ m, Desti: q.destinatariActual(m.Destinatari) }));
        const noms = [...new Set(seus.map((s) => s.Desti))].map((Desti) => ({ Desti })).sort(q.perText('Desti'));
        for (const { Desti } of noms) {
            filaMesos(fila++, Desti, null, (mes) => seus.filter((s) => s.Desti === Desti && s.m.Data1 === mes).map(({ m }) => ({ m, text: textPropi(m, tipus) })), factor);
        }
        full.vores(`A${iniciDestinataris}:N${fila - 1}`, { totes: FI });
        fila += 2;
    }

    // Despeses repercutibles
    const iniciRepercutibles = fila;
    ['DESPESES REPERCUTIBLES', 'RETORNAT', 'IMPORT', 'DATA'].forEach((t, i) => full.posa(lletra(i + 1) + fila, t));
    fila++;
    const repercutibles = dades.ingressos_despeses
        .filter((m) => ['Repercutible, pendent de devolució', 'Repercutible, devolució pagada'].includes(m.Estat) && m.Data1.slice(0, 4) === String(any))
        .sort((a, b) => q.perText('Estat')(b, a));
    for (const m of repercutibles) {
        [m.Nom, m.Estat === 'Repercutible, pendent de devolució' ? 'No' : 'Sí', m.Import, m.Data1].forEach((v, i) => full.posa(lletra(i + 1) + fila, v));
        fila++;
    }
    full.vores(`A${iniciRepercutibles}:D${fila - 1}`, { totes: FI });

    full.ajustaAmplades('A', 'N');
    return full;
}

/* ---------- Moviments d'un immoble o d'un compte ---------- */

/**
 * Taula de moviments amb el mateix aspecte per als dos casos.
 * @param {{titol, pestanya, filtres: string[], columnes: [titol, valor, amplada][], import: string, colors}} opcions
 */
function excelMoviments(files, { nomFull, titol, filtres, columnes, colImport, colTextTotals, centrades, colors }) {
    const full = new Full(nomFull);
    const ultima = lletra(columnes.length);
    const cap = filtres.length ? 4 : 3;
    full.graella = false;
    full.pestanya = colors.cap;
    full.alcades = { 1: 28, 2: 24, [cap]: 23 };
    columnes.forEach(([, , amplada], i) => { full.amplades[lletra(i + 1)] = amplada; });

    full.combina(`A1:${ultima}1`);
    full.posa('A1', `${titol} ${ara().llegible}`);
    full.estil(`A1:${ultima}1`, { negreta: true, mida: 15, color: 'FFFFFF', horitzontal: 'center', vertical: 'center', fons: colors.titol });
    if (filtres.length) {
        full.combina(`A2:${ultima}2`);
        full.posa('A2', [{ text: 'Filtres aplicats: ', negreta: true }, { text: filtres.join(' | '), cursiva: true }]);
        full.estil(`A2:${ultima}2`, { vertical: 'center', ajusta: true, fons: colors.filtres });
        full.vores(`A2:${ultima}2`, { sota: ['thin', colors.liniaFiltres] });
    }

    columnes.forEach(([nom], i) => full.posa(lletra(i + 1) + cap, nom));
    full.estil(`A${cap}:${ultima}${cap}`, { negreta: true, color: 'FFFFFF', horitzontal: 'center', vertical: 'center', fons: colors.cap });
    files.forEach((m, n) => columnes.forEach(([, valor], i) => full.posa(lletra(i + 1) + (cap + 1 + n), valor(m))));

    const primera = cap + 1;
    const darrera = cap + files.length;
    const total = darrera + 2;
    const ingressos = suma(files.filter((m) => /^ingr/i.test(m.Ingres_despesa.trim())).map((m) => m.Import));
    const despeses = suma(files.filter(q.esDespesa).map((m) => m.Import));
    [['Total ingressos', ingressos], ['Total despeses', despeses], ['Total net', ingressos - despeses]].forEach(([text, valor], i) => {
        full.combina(`A${total + i}:${colTextTotals}${total + i}`);
        full.posa(`A${total + i}`, text);
        full.posa(colImport + (total + i), valor);
    });

    full.vores(`A${cap}:${ultima}${total + 2}`, { totes: ['thin', colors.linies], fora: ['medium', colors.cap] });
    if (files.length) {
        full.estil(`A${primera}:${ultima}${darrera}`, { vertical: 'center', ajusta: true });
        full.estil(`${centrades[0]}${primera}:${centrades[1]}${darrera}`, { horitzontal: 'center' });
        for (let f = primera + 1; f <= darrera; f += 2) full.estil(`A${f}:${ultima}${f}`, { fons: colors.parells });
    }
    full.estil(`${colImport}${primera}:${colImport}${total + 2}`, { format: '#,##0.00', horitzontal: 'right', fons: colors.imports });
    full.estil(`A${total}:${colImport}${total + 2}`, { negreta: true });
    full.estil(`A${total}:${colTextTotals}${total + 2}`, { horitzontal: 'right' });
    full.estil(`A${total}:${ultima}${total}`, { fons: colors.ingressos });
    full.estil(`A${total + 1}:${ultima}${total + 1}`, { fons: 'FBEDEA' });
    full.estil(`A${total + 2}:${ultima}${total + 2}`, { negreta: true, color: 'FFFFFF', fons: colors.titol });
    return full;
}

const textosFiltre = (parells) => parells.filter(([, valor]) => valor && valor !== '0').map(([nom, valor]) => `${nom}: ${valor}`);

export function excelImmoble(dades, pis, files, f) {
    return excelMoviments(files, {
        nomFull: 'Ingressos i Despeses',
        titol: `Resum economic immoble ${pis.nom}`,
        filtres: textosFiltre([['Tipus', f.tipus], ['Subtipus', f.subtipus], ['Data des de', f.des], ['Data fins', f.fins], ['Estat', f.estat], ['Import minim', f.min], ['Import maxim', f.max]]),
        columnes: [['Nom', (m) => m.Nom, 30], ['Tipus', (m) => m.Ingres_despesa, 14], ['Subtipus', (m) => m.Tipus, 22], ['Data', (m) => m.Data1, 13], ['Estat del pagament', (m) => m.Estat, 20], ['Import', (m) => m.Import, 14]],
        colImport: 'F', colTextTotals: 'E', centrades: ['D', 'E'],
        colors: { titol: '3E6673', cap: '61848F', filtres: 'EFF7FA', liniaFiltres: 'C7DDE4', linies: 'C8DCE2', parells: 'F5FAFB', imports: 'E7F1F5', ingressos: 'E5F0F4' },
    });
}

export function excelBanc(dades, banc, files, f) {
    return excelMoviments(files, {
        nomFull: 'Transaccions banc',
        titol: `Resum economic banc ${banc.Nom}`,
        filtres: textosFiltre([['Tipus', f.tipus], ['Destinatari/origen', f.destinatari], ['Immoble', f.immoble && (q.nomPis(dades, f.immoble) ?? f.immoble)], ['Data des de', f.des], ['Data fins', f.fins], ['Import minim', f.min], ['Import maxim', f.max]]),
        columnes: [['Nom', (m) => m.Nom, 30], ['Tipus', (m) => m.Ingres_despesa, 14], ['Import', (m) => m.Import, 14], ['Data', (m) => m.Data1, 13], ['Immoble', (m) => m.Immoble, 26], ['Destinatari/origen', (m) => m.Destinatari ?? '', 24], ['Info', (m) => m.Info ?? '', 38]],
        colImport: 'C', colTextTotals: 'B', centrades: ['D', 'F'],
        colors: { titol: '4F6F3F', cap: '66824F', filtres: 'F3F8EF', liniaFiltres: 'D5E2CD', linies: 'D8E2D3', parells: 'F8FBF6', imports: 'FFF4D6', ingressos: 'E6F2E2' },
    });
}
