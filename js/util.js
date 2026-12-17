/* Funcions petites compartides per totes les pantalles. */

/** HTML ja segur. El crea la funció html``; tot el que s'hi posa dins queda escapat. */
class Html {
    constructor(text) {
        this.text = text;
    }
    toString() {
        return this.text;
    }
}

const ENTITATS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapa = (valor) => String(valor).replace(/[&<>"']/g, (c) => ENTITATS[c]);

function aText(valor) {
    if (valor === null || valor === undefined || valor === false) return '';
    if (valor instanceof Html) return valor.text;
    if (Array.isArray(valor)) return valor.map(aText).join('');
    return escapa(valor);
}

/** html`<p>${nom}</p>`: els valors s'escapen sols, així cap dada pot colar codi a la pàgina. */
export function html(parts, ...valors) {
    return new Html(parts.reduce((text, part, i) => text + aText(valors[i - 1]) + part));
}

/** Error que s'ensenya tal qual a la persona. */
export class Avis extends Error {}

export const icona = (nom) => html`<svg class="icona" aria-hidden="true"><use href="imatges/icones.svg#${nom}"></use></svg>`;

const formatEuros = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const euros = (valor) => formatEuros.format(Number(valor) || 0).replace(/^-(0,00)$/, '$1') + '\u00A0€';

/**
 * Import escrit en un formulari. Accepta «12,50», «12.50», «1.234,56» i «1,234.56».
 */
export function llegirImport(text) {
    let net = String(text ?? '').replace(/[\s€]+/g, '');
    if (net.includes(',')) {
        net = net.lastIndexOf(',') > net.lastIndexOf('.')
            ? net.replaceAll('.', '').replace(',', '.')
            : net.replaceAll(',', '');
    }
    const valor = Number(net);
    if (net === '' || !Number.isFinite(valor)) {
        throw new Avis(`«${text}» no és un import vàlid.`);
    }
    return valor;
}

/** Data i hora de Barcelona, per als noms de fitxer i els títols dels Excel. */
export function ara() {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date()).map((p) => [p.type, p.value]));
    const { year: a, month: m, day: d, hour: h, minute: min } = parts;
    return { any: a, mes: `${a}-${m}`, dia: `${a}-${m}-${d}`, compacte: `${a}${m}${d}_${h}${min}`, fitxer: `${a}-${m}-${d}_${h}-${min}`, llegible: `${d}/${m}/${a} ${h}:${min}` };
}

/** Nom apte per a un fitxer: sense accents ni símbols. */
export function nomFitxer(nom, alternativa, maxim = 200) {
    const neteja = (t) => t.replace(/^[._-]+|[._-]+$/g, '');
    let net = String(nom ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");
    net = neteja(net.replace(/[^A-Za-z0-9._-]+/g, '_')) || alternativa;
    return net.length > maxim ? net.slice(0, maxim).replace(/[._-]+$/, '') || alternativa : net;
}

const b64 = {
    codifica(bytes) {
        let text = '';
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(text);
    },
    descodifica(text) {
        return Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));
    },
};
export const aBase64 = b64.codifica;
export const deBase64 = b64.descodifica;

/** Ofereix un fitxer per descarregar. */
export function descarrega(bytes, nom, tipus = 'application/octet-stream') {
    const url = URL.createObjectURL(new Blob([bytes], { type: tipus }));
    const enllac = Object.assign(document.createElement('a'), { href: url, download: nom });
    document.body.append(enllac);
    enllac.click();
    enllac.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
