/* Peces de pantalla que es fan servir a més d'un lloc. */
import { html, icona } from './util.js';

export const etiqueta = (text) => html`aria-label="${text}" data-etiqueta="${text}"`;

/** Botó petit d'una fila, només amb el dibuix. */
export const boto = (accio, dibuix, text, { dades = '', classe = '' } = {}) => html`<button type="button" class="accio ${classe}" data-accio="${accio}" ${dades} ${etiqueta(text)}>${icona(dibuix)}</button>`;
export const enllacIcona = (url, dibuix, text) => html`<a class="accio" href="${url}" ${etiqueta(text)}>${icona(dibuix)}</a>`;

/** Botons per veure, descarregar i eliminar l'adjunt d'una fila. */
export function botonsFitxer(taula, fila, que = 'fitxer', potEliminar = false) {
    const dades = html`data-taula="${taula}" data-id="${fila.id}"`;
    return html`<div class="table-actions">
        ${boto('veure-fitxer', 'veure', `Mostrar ${que} en una pestanya nova`, { dades })}
        ${boto('finestra-fitxer', 'finestra', `Mostrar ${que} en una finestra nova`, { dades, classe: 'nomes-ordinador' })}
        ${boto('baixar-fitxer', 'descarregar', `Descarregar ${que}`, { dades })}
        ${potEliminar && boto('treure-fitxer', 'treure', `Eliminar ${que}`, { dades, classe: 'perill' })}
    </div>`;
}

/** Botons de modificar i eliminar. «pregunta» és el text de confirmació. */
export const botonsFila = (url, taula, id, pregunta) => html`${enllacIcona(url, 'editar', 'Modificar')}${boto('esborrar-fila', 'eliminar', 'Eliminar', { dades: html`data-taula="${taula}" data-id="${id}" data-pregunta="${pregunta}"`, classe: 'perill' })}`;

export const botonsOrdre = () => html`${boto('moure-fila', 'pujar', 'Pujar', { dades: html`data-dir="-1"` })}${boto('moure-fila', 'baixar', 'Baixar', { dades: html`data-dir="1"` })}`;

const esBuida = (cella) => {
    const text = String(html`${cella}`);
    return !text.includes('<svg') && /^[\s-]*$/.test(text.replace(/<[^>]*>/g, ''));
};

/**
 * Taula que al mòbil es converteix en targetes.
 * @param columnes [{titol, paper, num, data, capcalera}]  «paper» diu on va la dada a la targeta
 * @param files [{atributs, celles: [valor o {valor, classe}]}]
 */
export function taula({ classe = '', atributs = '', columnes, files }) {
    const cella = (contingut, { titol, paper, num, data, capcalera }) => {
        const { valor, classe: extra = '' } = contingut && typeof contingut === 'object' && 'valor' in contingut ? contingut : { valor: contingut };
        const classes = [num && 'num', data && 'data', extra, esBuida(valor) && 'cella-buida'].filter(Boolean).join(' ');
        return capcalera ? html`<th scope="row">${valor}</th>` : html`<td class="${classes}" data-titol="${titol}" ${paper && html`data-paper="${paper}"`}>${valor}</td>`;
    };
    return html`<div class="tabla"><table class="taula-targetes ${classe}" ${atributs}>
        <thead><tr>${columnes.map((c) => html`<th scope="col" class="${c.num ? 'num' : ''}">${c.titol}</th>`)}</tr></thead>
        <tbody>${files.map((f) => html`<tr ${f.atributs}>${f.celles.map((c, i) => cella(c, columnes[i]))}</tr>`)}</tbody>
    </table></div>`;
}

const AMPLADES = { ampla: matchMedia('(max-width: 1100px)'), normal: matchMedia('(max-width: 700px)') };
/** Posa o treu l'aspecte de targetes segons l'amplada de la pantalla. */
export function adaptaTaules() {
    document.querySelectorAll('table.taula-targetes').forEach((t) => {
        t.classList.toggle('en-targetes', AMPLADES[t.classList.contains('taula-ampla') ? 'ampla' : 'normal'].matches);
    });
}
Object.values(AMPLADES).forEach((m) => m.addEventListener('change', adaptaTaules));

export const opcions = (llista, triada) => llista.map((o) => {
    const [valor, text] = Array.isArray(o) ? o : [o, o];
    return html`<option value="${valor}" ${String(valor) === String(triada ?? '') && 'selected'}>${text}</option>`;
});

/** Etiqueta i camp d'un formulari. Els atributs que no es posen no surten. */
export function camp(etiquetaCamp, nom, atributs = {}) {
    const { opcions: llista, ...resta } = atributs;
    const at = Object.entries({ id: nom, name: nom, ...resta }).filter(([, v]) => v !== undefined && v !== null && v !== false)
        .map(([k, v]) => (v === true ? html` ${k}` : html` ${k}="${v}"`));
    return html`<label for="${atributs.id ?? nom}">${etiquetaCamp}</label>${llista ? html`<select${at}>${llista}</select>` : html`<input${at}>`}`;
}

export function campFitxer(fila, taulaFila, textSense = 'Fitxer adjunt (opcional):', com = 'guardat') {
    return html`<div class="fitxers">
        ${fila?.Fitxer
        ? html`<p>Actualment hi ha aquest <button type="button" class="boto-text" data-accio="baixar-fitxer" data-taula="${taulaFila}" data-id="${fila.id}">fitxer</button> ${com}. Si vols modificar el fitxer penja el nou fitxer (al penjar un nou fitxer es perd el que està guardat):</p>`
        : html`<p>${textSense}</p>`}
        <input type="file" name="fitxer" aria-label="Fitxer">
    </div>`;
}

export const filtre = (text, nom, atributs) => html`<div class="filter-group">${camp(text, nom, { id: `filtre-${nom}`, ...atributs })}</div>`;

const ORDRES = [['Data_DESC', 'Per data (decreixent)'], ['Data_ASC', 'Per data (creixent)'], ['Import_DESC', 'Per import (decreixent)'], ['Import_ASC', 'Per import (creixent)']];

/** Capçalera d'una llista de moviments: ordre, descàrregues, filtres i botó d'afegir. */
export function einesMoviments({ titol, ordre, urlAfegir, filtres, actius }) {
    return html`<div class="menus">
        <h2>${titol}</h2>
        <div class="menus2">
            <label for="ordre">Ordre</label>
            <select id="ordre" data-canvi="ordre">${opcions(ORDRES, ordre || 'Data_DESC')}</select>
            <button type="button" class="boto" data-accio="baixar-zip" aria-label="Descarregar fitxers">${icona('carpeta')}Fitxers</button>
            <button type="button" class="boto" data-accio="baixar-excel" aria-label="Descarregar excel">${icona('excel')}Excel</button>
            <button type="button" class="boto" data-accio="mostrar-filtres" aria-label="Filtrar cerca" aria-expanded="false">${icona('filtre')}Filtrar${actius > 0 && ` (${actius})`}</button>
            <a href="${urlAfegir}" class="boto boto-principal">${icona('afegir')}Afegir ingrés/despesa</a>
        </div>
    </div>
    <form class="animacio-filtre" data-formulari="filtres">
        <div class="filters-panel">
            ${filtres}
            <div class="button-container">
                <button type="submit" class="boto boto-principal">Aplicar filtre</button>
                <button type="button" class="boto" data-accio="treure-filtres">Restablir filtre</button>
            </div>
        </div>
    </form>`;
}
