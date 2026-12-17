/*
 * Lectura i escriptura al repositori privat de dades, amb l'API de GitHub.
 * Tot el que surt d'aquí cap a GitHub ja va xifrat (menys els noms d'usuari de cofre.json).
 */
import { aBase64, deBase64, Avis } from './util.js';

const API = 'https://api.github.com';
const PAUSA_PUJADES = 850; // GitHub accepta fins a 80 pujades per minut
const espera = (ms) => new Promise((resol) => setTimeout(resol, ms));

/** El fitxer ha canviat des de l'última vegada que el vam llegir. */
export class Conflicte extends Error {}

export class Repositori {
    /** @param {{propietari: string, repo: string, token: string}} connexio */
    constructor(connexio) {
        this.connexio = connexio;
        this.base = `/repos/${encodeURIComponent(connexio.propietari)}/${encodeURIComponent(connexio.repo)}`;
    }

    async peticio(metode, cami, { cos, accepta = 'application/vnd.github+json', absent = false, intents = 4 } = {}) {
        for (let intent = 1; ; intent++) {
            let resposta;
            try {
                resposta = await fetch(API + cami, {
                    method: metode,
                    cache: 'no-store', // GitHub permet guardar respostes 60 segons i veuríem dades antigues
                    referrerPolicy: 'no-referrer',
                    headers: { Accept: accepta, Authorization: `Bearer ${this.connexio.token}`, 'X-GitHub-Api-Version': '2022-11-28' },
                    body: cos === undefined ? undefined : JSON.stringify(cos),
                });
            } catch {
                throw new Avis("No s'ha pogut connectar amb GitHub. Comprova la connexió a internet.");
            }
            if (resposta.ok) return resposta;
            if (resposta.status === 404 && absent) return null;

            const missatge = (await resposta.json().catch(() => ({}))).message ?? '';
            const massaPeticions = resposta.status === 429 || (resposta.status === 403 && /rate limit/i.test(missatge));
            // Un error 5xx en escriure no es repeteix: el canvi podria haver arribat igualment.
            const repetible = massaPeticions || (resposta.status >= 500 && (metode === 'GET' || metode === 'POST'));
            if (repetible && intent < intents) {
                await espera(Math.min(Number(resposta.headers.get('retry-after')) || 5 * intent, 90) * 1000);
                continue;
            }
            throw this.error(resposta.status, missatge);
        }
    }

    error(codi, missatge) {
        if (codi === 409 || (codi === 422 && /sha/i.test(missatge))) return new Conflicte(missatge);
        if (codi === 401) return new Avis("El token de GitHub ha caducat o s'ha esborrat. Crea'n un de nou i torna a connectar aquest dispositiu.");
        if (codi === 403) return new Avis('El token de GitHub no té permís per fer això. Ha de tenir «Contents: Read and write» sobre el repositori de dades.');
        if (codi === 404) return new Avis('No es troba el repositori de dades. Comprova el nom i que el token hi tingui accés.');
        if (codi === 429) return new Avis('GitHub ha rebut massa peticions seguides. Espera uns minuts i torna-ho a provar.');
        return new Avis(`GitHub ha respost amb un error (${codi}). Torna-ho a provar.`);
    }

    /** Comprova que el repositori existeix, és privat i s'hi pot escriure. */
    async comprova() {
        const info = await (await this.peticio('GET', this.base)).json();
        if (!info.private) throw new Avis('Aquest repositori és públic. Les dades només es poden guardar en un repositori privat.');
        if (info.permissions && !info.permissions.push) throw new Avis('Amb aquest compte no es pot escriure al repositori de dades.');
        this.branca = info.default_branch || 'main';
    }

    /** Llegeix un fitxer. Retorna {bytes, sha}, o null si no existeix. */
    async llegeix(cami) {
        const info = await this.peticio('GET', `${this.base}/contents/${cami}`, { accepta: 'application/vnd.github.object+json', absent: true });
        if (!info) return null;
        const { sha, content, encoding } = await info.json();
        if (encoding === 'base64') return { sha, bytes: deBase64(content) };
        return { sha, bytes: await this.baixa(cami) }; // més d'1 MB
    }

    /** Baixa el contingut d'un fitxer de qualsevol mida (fins a 100 MB). */
    async baixa(cami) {
        const resposta = await this.peticio('GET', `${this.base}/contents/${cami}`, { accepta: 'application/vnd.github.raw+json' });
        return new Uint8Array(await resposta.arrayBuffer());
    }

    /** Guarda un fitxer. Si «sha» no és l'última versió, llança Conflicte. Retorna el sha nou. */
    async guarda(cami, bytes, sha) {
        const resposta = await this.peticio('PUT', `${this.base}/contents/${cami}`, { cos: { message: 'Actualització', content: aBase64(bytes), sha } });
        return (await resposta.json()).content.sha;
    }

    /** Esborra un fitxer, si hi és. */
    async esborra(cami) {
        const info = await this.peticio('GET', `${this.base}/contents/${cami}`, { accepta: 'application/vnd.github.object+json', absent: true });
        if (!info) return;
        const { sha } = await info.json();
        await this.peticio('DELETE', `${this.base}/contents/${cami}`, { cos: { message: 'Actualització', sha } });
    }

    /**
     * Puja molts fitxers com un sol canvi: o hi són tots o no n'hi ha cap.
     * Amb «desDeZero», el repositori queda només amb aquests fitxers i sense l'historial anterior.
     * @param {AsyncIterable<{cami: string, bytes: Uint8Array}>} fitxers
     */
    async guardaConjunt(fitxers, progres = () => {}, { desDeZero = false } = {}) {
        if (!this.branca) await this.comprova();
        const ultimCommit = async () => (await (await this.peticio('GET', `${this.base}/git/ref/heads/${this.branca}`)).json()).object.sha;
        const inicial = await ultimCommit();
        const arbre = [];
        for await (const { cami, bytes } of fitxers) {
            const inici = Date.now();
            const blob = await (await this.peticio('POST', `${this.base}/git/blobs`, { cos: { content: aBase64(bytes), encoding: 'base64' }, intents: 8 })).json();
            arbre.push({ path: cami, mode: '100644', type: 'blob', sha: blob.sha });
            progres(arbre.length);
            await espera(Math.max(0, PAUSA_PUJADES - (Date.now() - inici)));
        }
        const pare = await ultimCommit();
        if (desDeZero && pare !== inicial) throw new Avis("Mentrestant s'han guardat canvis des d'un altre dispositiu. Torna-ho a provar.");
        const base = desDeZero ? undefined : (await (await this.peticio('GET', `${this.base}/git/commits/${pare}`)).json()).tree.sha;
        const nouArbre = await (await this.peticio('POST', `${this.base}/git/trees`, { cos: { base_tree: base, tree: arbre } })).json();
        const commit = await (await this.peticio('POST', `${this.base}/git/commits`, { cos: { message: 'Actualització', tree: nouArbre.sha, parents: desDeZero ? [] : [pare] } })).json();
        await this.peticio('PATCH', `${this.base}/git/refs/heads/${this.branca}`, { cos: { sha: commit.sha, force: desDeZero } });
    }
}
