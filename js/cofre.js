/*
 * Xifratge de les dades.
 *
 * Totes les dades es xifren amb una única clau aleatòria de 256 bits (AES-GCM), que no es
 * guarda mai tal qual. Cada usuari en té una còpia xifrada amb la seva contrasenya:
 *
 *     contrasenya --PBKDF2--> clau de l'usuari --obre--> clau de les dades --obre--> dades
 *
 * Aquestes còpies són a cofre.json, al repositori privat. Sense cap contrasenya vàlida no es
 * poden obrir les dades. Una contrasenya curta, però, es pot acabar endevinant provant-les
 * totes: llavors el que protegeix les dades és que ningú més tingui accés al repositori.
 */
import { aBase64, deBase64, Avis } from './util.js';

const VOLTES = 1_000_000;
export const CONTRASENYA_MINIM = 4;
const text = new TextEncoder();

const aleatori = (n) => crypto.getRandomValues(new Uint8Array(n));

async function derivaClau(contrasenya, sal, voltes) {
    const base = await crypto.subtle.importKey('raw', text.encode(contrasenya.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltes },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
}

/** Clau de les dades, llesta per xifrar i desxifrar. */
export const importaClau = (bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

/**
 * Xifra uns bytes. «lloc» (el camí del fitxer) queda lligat al resultat: si algú
 * canviés un fitxer xifrat per un altre, no es podria obrir.
 */
export async function xifra(clau, bytes, lloc) {
    const iv = aleatori(12);
    const xifrat = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(lloc) }, clau, bytes));
    const sortida = new Uint8Array(12 + xifrat.length);
    sortida.set(iv);
    sortida.set(xifrat, 12);
    return sortida;
}

export async function desxifra(clau, bytes, lloc) {
    const dades = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: text.encode(lloc) }, clau, bytes.subarray(12));
    return new Uint8Array(dades);
}

/* ---------- Usuaris ---------- */

export function problemaContrasenya(contrasenya, nom = '') {
    if ([...contrasenya].length < CONTRASENYA_MINIM) return `La contrasenya ha de tenir com a mínim ${CONTRASENYA_MINIM} caràcters.`;
    if (nom && contrasenya.toLowerCase().includes(nom.toLowerCase())) return "La contrasenya no pot contenir el nom d'usuari.";
    return null;
}

function comprovaNova(contrasenya, nom) {
    const problema = problemaContrasenya(contrasenya, nom);
    if (problema) throw new Avis(problema);
}

async function creaUsuari(bytesClau, nom, contrasenya) {
    const id = crypto.randomUUID();
    const sal = aleatori(16);
    const clauUsuari = await derivaClau(contrasenya, sal, VOLTES);
    return { id, nom, voltes: VOLTES, sal: aBase64(sal), clau: aBase64(await xifra(clauUsuari, bytesClau, `usuari:${id}`)) };
}

const cerca = (cofre, nom) => cofre.usuaris.find((u) => u.nom.toLowerCase() === nom.trim().toLowerCase());

async function bytesDeLaClau(cofre, nom, contrasenya) {
    const usuari = cerca(cofre, nom);
    // Si l'usuari no existeix es fa la mateixa feina, per no revelar-ho.
    const { id, sal, voltes, clau } = usuari ?? { id: '', sal: aBase64(aleatori(16)), voltes: VOLTES, clau: aBase64(aleatori(60)) };
    try {
        return { usuari, bytes: await desxifra(await derivaClau(contrasenya, deBase64(sal), voltes), deBase64(clau), `usuari:${id}`) };
    } catch {
        throw new Avis('Usuari o contrasenya incorrectes.');
    }
}

/**
 * Crea un cofre nou, amb una clau nova, i el seu primer usuari.
 * Amb «provisional» s'accepta una contrasenya fluixa, que la web demanarà de canviar.
 */
export async function nouCofre(nom, contrasenya, { provisional = false } = {}) {
    if (!provisional) comprovaNova(contrasenya, nom);
    const bytes = aleatori(32);
    const usuari = { ...await creaUsuari(bytes, nom.trim(), contrasenya), ...(provisional && { provisional }) };
    return { cofre: { versio: 1, usuaris: [usuari] }, usuari, bytes };
}

/** Obre el cofre amb un usuari i contrasenya. «bytes» és la clau de les dades. */
export const obreCofre = bytesDeLaClau;

/** Retorna un cofre amb un usuari més. Cal la contrasenya de qui l'afegeix. */
export async function afegeixUsuari(cofre, qui, contrasenyaQui, nom, contrasenya) {
    nom = nom.trim();
    if (!/^[\p{L}\p{N}._ -]{2,40}$/u.test(nom)) throw new Avis("El nom d'usuari ha de tenir entre 2 i 40 lletres o números.");
    if (cerca(cofre, nom)) throw new Avis(`Ja hi ha un usuari que es diu «${nom}».`);
    comprovaNova(contrasenya, nom);
    const { bytes } = await bytesDeLaClau(cofre, qui, contrasenyaQui);
    return { ...cofre, usuaris: [...cofre.usuaris, await creaUsuari(bytes, nom, contrasenya)] };
}

/** Retorna un cofre on l'usuari té la contrasenya nova. Canvia també el seu id: els altres dispositius hauran de tornar a entrar. */
export async function canviaContrasenya(cofre, nom, actual, nova) {
    comprovaNova(nova, nom);
    const { usuari, bytes } = await bytesDeLaClau(cofre, nom, actual);
    const nou = await creaUsuari(bytes, usuari.nom, nova);
    return { cofre: { ...cofre, usuaris: cofre.usuaris.map((u) => (u.id === usuari.id ? nou : u)) }, usuari: nou };
}

/**
 * Canvia una contrasenya provisional. Com que era fluixa, no n'hi ha prou de canviar-la: es fa
 * un cofre nou amb una altra clau i s'han de tornar a xifrar totes les dades (importacio.js).
 */
export async function substitueixProvisional(cofre, nom, actual, nova) {
    comprovaNova(nova, nom);
    const { usuari } = await bytesDeLaClau(cofre, nom, actual);
    return nouCofre(usuari.nom, nova);
}

export function esborraUsuari(cofre, id) {
    if (cofre.usuaris.length === 1) throw new Avis('No es pot esborrar l\'únic usuari.');
    return { ...cofre, usuaris: cofre.usuaris.filter((u) => u.id !== id) };
}
