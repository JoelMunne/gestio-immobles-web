/*
 * Lector mínim de bases de dades SQLite, per importar la database.db de la versió anterior
 * directament al navegador. Només llegeix les pàgines que fan falta, així funciona encara que
 * el fitxer ocupi centenars de MB. Format: https://www.sqlite.org/fileformat2.html
 */
import { Avis } from './util.js';

const BLOC = 1 << 18;

export class Sqlite {
    #fitxer;
    #blocs = new Map();

    /** @param {Blob} fitxer */
    static async obre(fitxer) {
        const db = new Sqlite();
        db.#fitxer = fitxer;
        const cap = fitxer.size >= 100 ? await db.#bytes(0, 100) : new Uint8Array(100);
        if (new TextDecoder().decode(cap.subarray(0, 15)) !== 'SQLite format 3') throw new Avis('Aquest fitxer no és una base de dades SQLite.');
        const vista = new DataView(cap.buffer, cap.byteOffset);
        if (cap[18] === 2) throw new Avis("La base de dades té canvis pendents. Tanca l'aplicació antiga i torna-ho a provar.");
        if (vista.getUint32(56) !== 1) throw new Avis('La base de dades té una codificació de text que no es pot llegir.');
        db.midaPagina = vista.getUint16(16) === 1 ? 65536 : vista.getUint16(16);
        db.util = db.midaPagina - cap[20];
        db.taules = new Map();
        for await (const { valors: [tipus, nom, , arrel, sql] } of db.#files(1)) {
            if (tipus === 'table') db.taules.set(nom, { arrel, columnes: columnes(sql) });
        }
        return db;
    }

    async #bytes(inici, llargada) {
        const sortida = new Uint8Array(llargada);
        for (let fet = 0; fet < llargada;) {
            const num = Math.floor((inici + fet) / BLOC);
            if (!this.#blocs.has(num)) {
                if (this.#blocs.size > 64) this.#blocs.delete(this.#blocs.keys().next().value);
                this.#blocs.set(num, new Uint8Array(await this.#fitxer.slice(num * BLOC, (num + 1) * BLOC).arrayBuffer()));
            }
            const bloc = this.#blocs.get(num);
            const des = inici + fet - num * BLOC;
            const tros = bloc.subarray(des, des + llargada - fet);
            if (!tros.length) throw new Avis('La base de dades està incompleta o malmesa.');
            sortida.set(tros, fet);
            fet += tros.length;
        }
        return sortida;
    }

    /** Recorre l'arbre d'una taula en ordre i dona {rowid, valors} de cada fila. */
    async* #files(numPagina) {
        const pagina = await this.#bytes((numPagina - 1) * this.midaPagina, this.midaPagina);
        const vista = new DataView(pagina.buffer);
        const cap = numPagina === 1 ? 100 : 0;
        const tipus = pagina[cap];
        const celles = vista.getUint16(cap + 3);
        if (tipus === 5) {
            for (let i = 0; i < celles; i++) yield* this.#files(vista.getUint32(vista.getUint16(cap + 12 + 2 * i)));
            yield* this.#files(vista.getUint32(cap + 8));
        } else if (tipus === 13) {
            for (let i = 0; i < celles; i++) {
                const [mida, p1] = varint(pagina, vista.getUint16(cap + 8 + 2 * i));
                const [rowid, p2] = varint(pagina, p1);
                yield { rowid, valors: registre(await this.#contingut(pagina, p2, mida)) };
            }
        } else {
            throw new Avis('La base de dades està malmesa.');
        }
    }

    /** Contingut d'una fila; si no cap a la pàgina, continua en una cadena de pàgines. */
    async #contingut(pagina, inici, mida) {
        const u = this.util;
        const minim = Math.floor(((u - 12) * 32) / 255) - 23;
        const k = minim + ((mida - minim) % (u - 4));
        const local = mida <= u - 35 ? mida : k <= u - 35 ? k : minim;
        if (local === mida) return pagina.subarray(inici, inici + mida);

        const sortida = new Uint8Array(mida);
        sortida.set(pagina.subarray(inici, inici + local));
        let seguent = new DataView(pagina.buffer).getUint32(inici + local);
        for (let fet = local; fet < mida;) {
            const extra = await this.#bytes((seguent - 1) * this.midaPagina, u);
            seguent = new DataView(extra.buffer).getUint32(0);
            const tros = extra.subarray(4, 4 + Math.min(u - 4, mida - fet));
            sortida.set(tros, fet);
            fet += tros.length;
        }
        return sortida;
    }

    /** Totes les files d'una taula, com a objectes {columna: valor}. */
    async* files(taula) {
        const info = this.taules.get(taula);
        if (!info) throw new Avis(`A la base de dades hi falta la taula «${taula}». Segur que és la de l'aplicació?`);
        for await (const { rowid, valors } of this.#files(info.arrel)) {
            yield Object.fromEntries(info.columnes.map(({ nom, esId }, i) => [nom, esId ? rowid : valors[i] ?? null]));
        }
    }
}

function varint(bytes, pos) {
    let valor = 0n;
    for (let i = 0; i < 9; i++) {
        const b = bytes[pos++];
        if (i === 8) {
            valor = (valor << 8n) | BigInt(b);
            break;
        }
        valor = (valor << 7n) | BigInt(b & 0x7f);
        if (b < 0x80) break;
    }
    return [Number(BigInt.asIntN(64, valor)), pos];
}

const MIDES = [0, 1, 2, 3, 4, 6, 8, 8, 0, 0];
function registre(bytes) {
    const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let [fiCap, pos] = varint(bytes, 0);
    const valors = [];
    let dada = fiCap;
    while (pos < fiCap) {
        let tipus;
        [tipus, pos] = varint(bytes, pos);
        const mida = tipus >= 12 ? (tipus - 12 - (tipus % 2)) / 2 : MIDES[tipus];
        if (tipus === 0) valors.push(null);
        else if (tipus === 7) valors.push(vista.getFloat64(dada));
        else if (tipus === 8 || tipus === 9) valors.push(tipus - 8);
        else if (tipus < 7) {
            let enter = 0n;
            for (let i = 0; i < mida; i++) enter = (enter << 8n) | BigInt(bytes[dada + i]);
            valors.push(Number(BigInt.asIntN(mida * 8, enter)));
        } else {
            const tros = bytes.subarray(dada, dada + mida);
            valors.push(tipus % 2 ? new TextDecoder().decode(tros) : tros.slice());
        }
        dada += mida;
    }
    return valors;
}

/** Noms de les columnes a partir del CREATE TABLE, i quina és la clau primària entera. */
function columnes(sql) {
    const cos = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')'));
    const clau = /PRIMARY\s+KEY\s*\(\s*["`[]?(\w+)/i.exec(cos)?.[1];
    return cos.split(/,(?![^(]*\))/).map((t) => t.trim()).filter((t) => t && !/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/i.test(t)).map((t) => {
        const [, nom, resta] = /^["`[]?(\w+)["`\]]?\s*(.*)$/s.exec(t);
        return { nom, esId: /^INTEGER\b/i.test(resta) && (nom === clau || /PRIMARY\s+KEY/i.test(resta)) };
    });
}
