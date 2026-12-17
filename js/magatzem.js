/*
 * Les dades de l'aplicació: es carreguen una vegada, es fan servir des de la memòria
 * i cada canvi es xifra i es guarda al repositori abans de donar-lo per fet.
 *
 * Les taules i les columnes es diuen igual que a la base de dades original. A «Fitxer», en
 * lloc del contingut, hi ha {id, ext, mida}; el contingut és a fitxers/<id>.bin, també xifrat.
 */
import { gzipSync, gunzipSync } from '../llibreria/fflate.js';
import { xifra, desxifra } from './cofre.js';
import { Conflicte } from './github.js';
import { Avis } from './util.js';

const DADES = 'dades.bin';
export const MIDA_MAXIMA = 25 * 1024 * 1024;
export const TAULES = ['pisos', 'bancs', 'docs', 'llogater', 'ingressos_despeses', 'i_d_bancs'];

export const dadesBuides = () => ({ versio: 1, ultimId: {}, ...Object.fromEntries(TAULES.map((t) => [t, []])) });
export const camiFitxer = (fitxer) => `fitxers/${fitxer.id}.bin`;

export class Magatzem {
    #repositori;
    #clau;
    #sha;
    #cua = Promise.resolve();

    constructor(repositori, clau) {
        this.#repositori = repositori;
        this.#clau = clau;
        this.dades = null;
    }

    async carrega() {
        const fitxer = await this.#repositori.llegeix(DADES);
        if (!fitxer) {
            this.dades = dadesBuides();
            this.#sha = undefined;
            return;
        }
        let bytes;
        try {
            bytes = await desxifra(this.#clau, fitxer.bytes, DADES);
        } catch {
            throw new Avis('Les dades no es poden obrir amb aquesta clau. Torna a entrar.');
        }
        this.dades = JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
        this.#sha = fitxer.sha;
    }

    async xifraDades(dades) {
        return xifra(this.#clau, gzipSync(new TextEncoder().encode(JSON.stringify(dades))), DADES);
    }

    /**
     * Aplica un canvi i el guarda. «canvi» rep una còpia de les dades i la modifica.
     * Si algú ha guardat mentrestant des d'un altre dispositiu, es llegeix la versió nova
     * i s'hi torna a aplicar el canvi a sobre: no es perd res de cap dels dos.
     */
    actualitza(canvi) {
        const feina = this.#cua.then(() => this.#actualitzaAra(canvi));
        this.#cua = feina.catch(() => {});
        return feina;
    }

    async #actualitzaAra(canvi) {
        for (let intent = 1; ; intent++) {
            const copia = structuredClone(this.dades);
            const resultat = canvi(copia);
            copia.revisio = crypto.randomUUID();
            try {
                this.#sha = await this.#repositori.guarda(DADES, await this.xifraDades(copia), this.#sha);
                this.dades = copia;
                return resultat;
            } catch (error) {
                const conflicte = error instanceof Conflicte;
                // Es llegeix l'última versió: potser el canvi sí que hi havia arribat i només s'ha perdut la resposta.
                try {
                    await this.carrega();
                } catch (errorCarrega) {
                    throw conflicte ? errorCarrega : error;
                }
                if (this.dades.revisio === copia.revisio) return resultat;
                if (!conflicte || intent === 5) throw error;
            }
        }
    }

    /** Afegeix una fila a una taula i li dona un id que no s'ha fet servir mai. */
    static afegeix(dades, taula, fila) {
        const id = Math.max(dades.ultimId[taula] ?? 0, ...dades[taula].map((f) => f.id)) + 1;
        dades.ultimId[taula] = id;
        dades[taula].push({ ...fila, id });
        return id;
    }

    static troba(dades, taula, id) {
        const fila = dades[taula].find((f) => f.id === Number(id));
        if (!fila) throw new Avis("Aquest element ja no existeix. Potser s'ha esborrat des d'un altre dispositiu.");
        return fila;
    }

    /* ---------- Adjunts ---------- */

    /** Puja un fitxer triat en un formulari. Retorna el que s'ha de guardar a la columna Fitxer. */
    async pujaFitxer(fitxer) {
        if (fitxer.size > MIDA_MAXIMA) throw new Avis(`El fitxer és massa gran. Pot tenir fins a ${MIDA_MAXIMA / 1024 / 1024} MB.`);
        const bytes = new Uint8Array(await fitxer.arrayBuffer());
        const referencia = { id: crypto.randomUUID(), ext: extensioDe(bytes), mida: bytes.length };
        await this.#repositori.guarda(camiFitxer(referencia), await this.xifraFitxer(referencia, bytes));
        return referencia;
    }

    xifraFitxer(referencia, bytes) {
        return xifra(this.#clau, bytes, camiFitxer(referencia));
    }

    async baixaFitxer(referencia) {
        return desxifra(this.#clau, await this.#repositori.baixa(camiFitxer(referencia)), camiFitxer(referencia));
    }

    /** Esborra el contingut d'un adjunt que ja no fa servir ningú. Si falla, només en queda una còpia xifrada. */
    async esborraFitxer(referencia) {
        if (referencia) await this.#repositori.esborra(camiFitxer(referencia)).catch(() => {});
    }
}

/* ---------- Tipus de fitxer segons el contingut, no segons el nom ---------- */

export const TIPUS = {
    pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', txt: 'text/plain;charset=utf-8',
    heic: 'image/heic', doc: 'application/msword', xls: 'application/vnd.ms-excel',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
/** Els que el navegador pot ensenyar sense perill. La resta sempre es descarreguen. */
export const ES_MOSTREN = ['pdf', 'jpg', 'png', 'webp', 'txt'];

export function extensioDe(bytes) {
    const inici = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
    const conte = (text) => new TextDecoder('latin1').decode(bytes).includes(text);
    if (inici.includes('%PDF-')) return 'pdf';
    if (inici.startsWith('\xFF\xD8\xFF')) return 'jpg';
    if (inici.startsWith('\x89PNG')) return 'png';
    if (inici.startsWith('RIFF') && inici.slice(8, 12) === 'WEBP') return 'webp';
    if (inici.slice(4, 8) === 'ftyp' && /hei|mif1|msf1/.test(inici.slice(8, 12))) return 'heic';
    if (inici.startsWith('PK\x03\x04')) return conte('word/document') ? 'docx' : conte('xl/workbook') ? 'xlsx' : 'bin';
    if (inici.startsWith('\xD0\xCF\x11\xE0')) {
        return conte('W\0o\0r\0d\0D\0o\0c') ? 'doc' : conte('W\0o\0r\0k\0b\0o\0o\0k') || conte('B\0o\0o\0k') ? 'xls' : 'bin';
    }
    try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        return text && !/[\0-\x08\x0E-\x1A\x1C-\x1F]/.test(text) && !/^\s*<(!doctype|html|svg|script|\?xml)/i.test(text) ? 'txt' : 'bin';
    } catch {
        return 'bin';
    }
}
