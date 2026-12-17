/* Comptes bancaris i els seus moviments. */
import { html, icona, euros, llegirImport } from '../util.js';
import { taula, botonsFitxer, botonsFila, botonsOrdre, einesMoviments, enllacIcona, filtre, opcions, camp, campFitxer } from '../components.js';
import { Magatzem } from '../magatzem.js';
import * as q from '../consultes.js';

export function llistaComptes({ dades }) {
    return {
        titol: 'Gestió de comptes', enrere: '#/', seccio: 'comptes',
        cos: html`<div class="panell">
            <div class="menus">
                <h2>Comptes de banc <span class="pista">Presiona sobre la fila de qualsevol compte de banc per gestionar-lo</span></h2>
                <a href="#/banc/nou" class="boto boto-principal">${icona('afegir')}Afegir compte bancari</a>
            </div>
            ${taula({
            classe: 'taula-ampla', atributs: html`data-ordre="ordre_bancs_v1"`,
            columnes: [{ titol: 'Nom', paper: 'titol' }, { titol: 'Número de compte', paper: 'ample' }, { titol: 'Saldo', num: true, paper: 'ample' }, { titol: 'Info', paper: 'ample' }, { titol: 'Accions', paper: 'accions' }],
            files: q.bancs(dades).map((b) => ({
                atributs: html`class="fila-enllac" data-id="${b.id}" data-url="#/banc/${b.id}"`,
                celles: [html`<a class="enllac" href="#/banc/${b.id}">${b.Nom}</a>`, b.Numero_compte, { valor: euros(q.saldoBanc(dades, b.id)), classe: 'saldo' }, b.Info,
                    html`<div class="table-actions">${botonsOrdre()}${botonsFila(`#/banc/${b.id}/modificar`, 'bancs', b.id, `Estàs segur que vols eliminar el compte de banc: ${b.Nom} (es perdran totes les dades relacionades amb aquest compte)?`)}</div>`],
            })),
        })}
        </div>`,
    };
}

export function fitxaCompte({ dades, params: [id], consulta: f }) {
    const banc = Magatzem.troba(dades, 'bancs', id);
    const moviments = q.movimentsBanc(dades, banc.id, f, f.ordre);
    const actius = ['tipus', 'destinatari', 'immoble', 'des', 'fins', 'min', 'max'].filter((k) => f[k]).length;
    return {
        titol: `Gestió del compte: ${banc.Nom}`, enrere: '#/comptes', seccio: 'comptes', moviments, banc,
        cos: html`<div class="pila">
            <div class="panell">
                <h2>Resum econòmic</h2>
                <div class="tabla"><table class="taula-resum-banc">
                    <tr><th></th><th class="num" scope="col">Ingressos</th><th class="num" scope="col">Despeses</th><th class="num" scope="col">Import</th></tr>
                    ${q.resumBanc(dades, banc.id, moviments).map(([nom, t]) => html`<tr><th scope="row">${nom}</th><td class="num">${euros(t.ingressos)}</td><td class="num">${euros(t.despeses)}</td><td class="num resum-highlight">${euros(t.import)}</td></tr>`)}
                </table></div>
            </div>
            <div class="panell">
                ${einesMoviments({
            titol: 'Ingressos i despeses del compte', ordre: f.ordre, urlAfegir: `#/banc/${banc.id}/moviment/nou`, actius,
            filtres: html`
                        ${filtre('Tipus:', 'tipus', { opcions: opcions([['', 'Selecciona tipus'], ['Ingrés', 'Ingressos'], ['Despesa', 'Despeses']], f.tipus) })}
                        ${filtre('Destinatari/origen:', 'destinatari', { opcions: opcions([['', 'Selecciona destinatari/origen'], ...q.destinatarisFiltre(dades)], f.destinatari) })}
                        ${filtre('Immoble:', 'immoble', { opcions: opcions([['', 'Selecciona immoble'], ...q.immoblesBanc(dades, banc.id).map((p) => [p.id, p.nom])], f.immoble) })}
                        ${filtre('Data des de:', 'des', { type: 'month', value: f.des })}
                        ${filtre('Data fins:', 'fins', { type: 'month', value: f.fins })}
                        ${filtre('Import mínim (€):', 'min', { type: 'number', step: '0.01', value: f.min })}
                        ${filtre('Import màxim (€):', 'max', { type: 'number', step: '0.01', value: f.max })}`,
        })}
                ${moviments.length ? taula({
            classe: 'taula-ampla',
            columnes: [{ titol: 'Nom', paper: 'titol' }, { titol: 'Tipus' }, { titol: 'Import', num: true, paper: 'destacat' }, { titol: 'Data', data: true }, { titol: 'Immoble' }, { titol: 'Destinatari/origen' }, { titol: 'Info', paper: 'ample' }, { titol: 'Fitxer', paper: 'fitxer' }, { titol: 'Accions', paper: 'accions' }],
            files: moviments.map((m) => {
                const propi = m.Origen === 'i_d_bancs';
                return {
                    celles: [m.Nom, m.Ingres_despesa, { valor: euros(m.Import), classe: q.esDespesa(m) ? 'despesa' : 'ingres' }, m.Data1, m.Immoble, m.Destinatari, m.Info,
                        m.Fitxer ? botonsFitxer(m.Origen, m, 'fitxer', propi) : html`<span class="sense-fitxer">No hi ha cap fitxer per aquesta transacció</span>`,
                        html`<div class="table-actions">${propi
                            ? botonsFila(`#/banc/${banc.id}/moviment/${m.id}`, 'i_d_bancs', m.id, `Estàs segur que vols eliminar ${q.esIngres(m) ? 'ingrés' : 'despesa'} ${m.Nom}?`)
                            : enllacIcona(`#/immoble/${m.Pis}?ressalta=${m.id}`, 'veure', 'Veure transacció')}</div>`],
                };
            }),
        }) : html`<p>${actius ? 'Per aquest compte i filtre encara no hi ha cap ingrés ni despesa' : 'No hi ha transaccions per aquest banc.'}</p>`}
            </div>
        </div>`,
    };
}

export function formulariCompte({ dades, params: [id] }) {
    const b = id && Magatzem.troba(dades, 'bancs', id);
    return {
        titol: b ? `Modificar compte bancari: ${b.Nom}` : 'Afegir compte bancari', enrere: '#/comptes', seccio: 'comptes', esFormulari: true,
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="compte" data-id="${b?.id}">
                <div class="fitxers2">${camp('Nom del banc i compte:', 'Nom', { value: b?.Nom, required: true })}</div>
                <div class="info">${camp('Número de compte:', 'Numero_compte', { value: b?.Numero_compte })}${camp('Informació addicional:', 'Info', { value: b?.Info })}</div>
                <button type="submit">${b ? 'Modificar el compte bancari' : 'Afegir el compte bancari'}</button>
            </form>
        </div></div>`,
    };
}

/** Destinataris possibles segons si és un ingrés o una despesa. */
export function adaptaMovimentBanc(form, actual = form.elements.Destinatari.value || 'CAP') {
    const llista = q.DESTINATARIS[form.elements.Ingres_despesa.value];
    const triat = q.destinatariActual(actual);
    form.elements.Destinatari.innerHTML = opcions(llista.includes(triat) ? llista : [...llista, triat], triat).join('');
}

export function formulariMovimentBanc({ dades, mesActual, params: [idBanc, id] }) {
    const banc = Magatzem.troba(dades, 'bancs', idBanc);
    const m = id && Magatzem.troba(dades, 'i_d_bancs', id);
    return {
        titol: `${m ? 'Modificar un ingrés/despesa del' : 'Afegir un nou ingrés/despesa al'} compte bancari: ${banc.Nom}`, enrere: `#/banc/${banc.id}`, seccio: 'comptes', esFormulari: true,
        despres: (arrel) => adaptaMovimentBanc(arrel.querySelector('form'), m?.Destinatari || 'CAP'),
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="moviment-banc" data-banc="${banc.id}" data-id="${m?.id}">
                <div class="tipus_operacio">${camp("Tipus d'operació:", 'Ingres_despesa', { 'data-canvi': 'tipus-moviment-banc', opcions: opcions(['Despesa', 'Ingrés'], m?.Ingres_despesa) })}${camp('Import (€):', 'Import', { value: m?.Import, inputmode: 'decimal', required: true })}</div>
                <div class="info">${camp('Nom:', 'Nom', { value: m?.Nom, required: true })}${camp('Destinatari/origen:', 'Destinatari', { opcions: [] })}</div>
                <div class="info">${camp('Data:', 'Data1', { type: 'month', value: m?.Data1 ?? mesActual, required: true })}${camp('Info (opcional):', 'Info', { value: m?.Info })}</div>
                ${campFitxer(m, 'i_d_bancs')}
                <button type="submit">${m ? 'Modificar' : 'Afegir'}</button>
            </form>
        </div></div>`,
    };
}

export const llegeixMovimentBanc = (camps, { banc }) => ({ ...camps, Nom_banc: String(banc), Import: llegirImport(camps.Import) });
