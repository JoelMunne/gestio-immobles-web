/* Importar la database.db antiga o una còpia de seguretat, i fer còpies de seguretat. */
import { zipSync, unzipSync, strToU8, strFromU8 } from '../llibreria/fflate.js';
import { Avis, ara, descarrega } from './util.js';
import { Sqlite } from './sqlite.js';
import { dadesBuides, TAULES, extensioDe, camiFitxer } from './magatzem.js';

/** Llegeix la base de dades. Retorna les dades i el contingut dels adjunts per separat. */
export async function deSqlite(fitxer) {
    const db = await Sqlite.obre(fitxer);
    const dades = dadesBuides();
    const adjunts = [];
    for (const taula of TAULES) {
        for await (const fila of db.files(taula)) {
            if ('Fitxer' in fila) {
                const bytes = typeof fila.Fitxer === 'string' ? strToU8(fila.Fitxer) : fila.Fitxer;
                fila.Fitxer = null;
                if (bytes?.length) {
                    fila.Fitxer = { id: crypto.randomUUID(), ext: extensioDe(bytes), mida: bytes.length };
                    adjunts.push({ referencia: fila.Fitxer, bytes });
                }
            }
            dades[taula].push(fila);
        }
    }
    return { dades, adjunts };
}

async function deCopia(fitxer) {
    let contingut;
    try {
        contingut = unzipSync(new Uint8Array(await fitxer.arrayBuffer()));
    } catch {
        throw new Avis('Aquest ZIP està malmès.');
    }
    if (!contingut['dades.json']) throw new Avis('Aquest ZIP no és una còpia de seguretat d\'aquesta web.');
    const dades = JSON.parse(strFromU8(contingut['dades.json']));
    const adjunts = [];
    for (const fila of TAULES.flatMap((t) => dades[t])) {
        if (!fila.Fitxer) continue;
        const bytes = contingut[`fitxers/${fila.Fitxer.id}.${fila.Fitxer.ext}`];
        if (!bytes) throw new Avis('A la còpia de seguretat hi falten documents.');
        fila.Fitxer = { ...fila.Fitxer, id: crypto.randomUUID() };
        adjunts.push({ referencia: fila.Fitxer, bytes });
    }
    return { dades, adjunts };
}

/** Substitueix totes les dades per les del fitxer. Primer puja els adjunts i després les dades. */
export async function importa(fitxer, magatzem, repositori, progres) {
    progres(0, 0, 'Llegint el fitxer…');
    const { dades, adjunts } = /\.zip$/i.test(fitxer.name) ? await deCopia(fitxer) : await deSqlite(fitxer);
    const total = adjunts.length;
    const text = (n) => `Xifrant i pujant els documents: ${n} de ${total}. No tanquis aquesta pàgina.`;

    async function* xifrats() {
        for (const { referencia, bytes } of adjunts) yield { cami: camiFitxer(referencia), bytes: await magatzem.xifraFitxer(referencia, bytes) };
    }
    if (total) {
        progres(0, total, text(0));
        await repositori.guardaConjunt(xifrats(), (fets) => progres(fets, total, text(fets)));
    }
    progres(total, total, 'Guardant les dades…');
    await magatzem.actualitza((actuals) => {
        for (const clau of Object.keys(actuals)) delete actuals[clau];
        Object.assign(actuals, structuredClone(dades));
    });
    return `Importat: ${dades.pisos.length} immobles, ${dades.bancs.length} comptes, ${dades.ingressos_despeses.length + dades.i_d_bancs.length} moviments i ${total} documents.`;
}

/** Torna a xifrar totes les dades amb la clau d'un altre magatzem i substitueix el repositori sencer, historial inclòs. */
export async function renovaClau(magatzem, magatzemNou, cofreNou, repositori, progres) {
    await magatzem.carrega();
    const { dades } = magatzem;
    const referencies = TAULES.flatMap((t) => dades[t]).map((f) => f.Fitxer).filter(Boolean);
    const total = referencies.length + 2;
    const text = (n) => `Tornant a xifrar les dades: ${Math.round((100 * n) / total)} %. No tanquis aquesta pàgina.`;
    async function* fitxers() {
        yield { cami: 'cofre.json', bytes: strToU8(JSON.stringify(cofreNou, null, 1)) };
        yield { cami: 'dades.bin', bytes: await magatzemNou.xifraDades(dades) };
        for (const r of referencies) yield { cami: camiFitxer(r), bytes: await magatzemNou.xifraFitxer(r, await magatzem.baixaFitxer(r)) };
    }
    progres(0, total, text(0));
    await repositori.guardaConjunt(fitxers(), (fets) => progres(fets, total, text(fets)), { desDeZero: true });
}

/** Descarrega un ZIP amb totes les dades i documents sense xifrar. */
export async function exporta(magatzem, progres) {
    const { dades } = magatzem;
    const referencies = TAULES.flatMap((t) => dades[t]).map((f) => f.Fitxer).filter(Boolean);
    const contingut = { 'dades.json': strToU8(JSON.stringify(dades, null, 1)) };
    let fets = 0;
    const pendents = [...referencies];
    await Promise.all(Array.from({ length: 5 }, async () => {
        for (let r = pendents.shift(); r; r = pendents.shift()) {
            contingut[`fitxers/${r.id}.${r.ext}`] = [await magatzem.baixaFitxer(r), { level: 0 }];
            progres(++fets, referencies.length);
        }
    }));
    descarrega(zipSync(contingut), `copia_gestio_immobles_${ara().compacte}.zip`, 'application/zip');
}
