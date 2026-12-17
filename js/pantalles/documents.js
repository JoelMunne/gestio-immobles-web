/* Pàgina d'inici i documentació extra. */
import { html, icona } from '../util.js';
import { taula, botonsFitxer, botonsFila, opcions, camp, campFitxer } from '../components.js';
import { Magatzem } from '../magatzem.js';

export function inici({ mesActual }) {
    const any = Number(mesActual.slice(0, 4));
    const anys = Array.from({ length: any + 3 - 2020 }, (_, i) => any + 2 - i);
    return {
        titol: "Benvingut a la gestió d'immobles i patrimoni", enrere: null, seccio: 'inici',
        cos: html`<div class="portada">
            <a href="#/immobles" class="porta" data-seccio="immobles"><img src="imatges/inici-immobles.svg" alt=""><span class="porta-nom">${icona('immobles')}Gestió d'immobles</span></a>
            <a href="#/comptes" class="porta" data-seccio="comptes"><img src="imatges/inici-comptes.svg" alt=""><span class="porta-nom">${icona('comptes')}Gestió de comptes</span></a>
            <a href="#/documents" class="porta porta-baixa" data-seccio="documents"><span class="porta-nom">${icona('documents')}Documentació extra</span></a>
            <div class="panell descarregues">
                <label for="any">Descarregar l'any</label>
                <select id="any">${opcions(anys, any)}</select>
                <button type="button" class="boto" data-accio="excel-any">${icona('excel')}Excel</button>
                <button type="button" class="boto" data-accio="zip-any">${icona('carpeta')}Fitxers</button>
            </div>
        </div>`,
    };
}

export function llistaDocuments({ dades }) {
    return {
        titol: 'Documentació extra', enrere: '#/', seccio: 'documents',
        cos: html`<div class="panell">
            <div class="menus"><h2>Documentació extra</h2><a href="#/document/nou" class="boto boto-principal">${icona('afegir')}Afegir un nou document</a></div>
            ${dades.docs.length ? taula({
            columnes: [{ titol: 'Nom', paper: 'titol' }, { titol: 'Informació addicional', paper: 'ample' }, { titol: 'Fitxer', paper: 'fitxer' }, { titol: 'Accions', paper: 'accions' }],
            files: dades.docs.map((d) => ({
                celles: [d.Nom, d.Info, d.Fitxer ? botonsFitxer('docs', d, 'el fitxer') : html`<span class="sense-fitxer">No hi ha cap fitxer</span>`,
                    html`<div class="table-actions">${botonsFila(`#/document/${d.id}`, 'docs', d.id, `Estàs segur que vols eliminar el document: ${d.Nom}?`)}</div>`],
            })),
        }) : html`<p>Encara no hi ha documentació extra</p>`}
        </div>`,
    };
}

export function formulariDocument({ dades, params: [id] }) {
    const d = id && Magatzem.troba(dades, 'docs', id);
    return {
        titol: d ? `Modificar el document: ${d.Nom}` : 'Afegir un nou document', enrere: '#/documents', seccio: 'documents', esFormulari: true,
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="document" data-id="${d?.id}">
                <div class="fitxers2">${camp('Nom del document:', 'Nom', { value: d?.Nom, required: true })}</div>
                <div class="fitxers2">${camp('Informació addicional (opcional):', 'Info', { value: d?.Info })}</div>
                ${campFitxer(d, 'docs')}
                <button type="submit">${d ? 'Modificar' : 'Afegir'}</button>
            </form>
        </div></div>`,
    };
}
