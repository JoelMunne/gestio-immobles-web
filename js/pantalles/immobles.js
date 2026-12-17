/* Immobles, els seus ingressos i despeses, i els llogaters. */
import { html, icona, euros, llegirImport, Avis } from '../util.js';
import { taula, botonsFitxer, botonsFila, botonsOrdre, einesMoviments, filtre, opcions, camp, campFitxer } from '../components.js';
import { Magatzem } from '../magatzem.js';
import * as q from '../consultes.js';

const estat = (text) => html`<span class="estat ${text === 'Pagat' ? '' : text === 'No pagat' ? 'estat-pendent' : 'estat-repercutible'}">${text}</span>`;
const SENSE_FITXER = html`<span class="sense-fitxer">No hi ha cap fitxer</span>`;

export function llistaImmobles({ dades }) {
    return {
        titol: "Gestió d'immobles", enrere: '#/', seccio: 'immobles',
        cos: html`<div class="panell">
            <div class="menus">
                <h2>Immobles <span class="pista">Presiona sobre la fila de qualsevol immoble per entrar a la gestió de l'immoble</span></h2>
                <a href="#/immoble/nou" class="boto boto-principal">${icona('afegir')}Afegir immoble</a>
            </div>
            ${taula({
            classe: 'taula-ampla', atributs: html`data-ordre="ordre_immobles_v1"`,
            columnes: [{ titol: 'Adreça', paper: 'titol' }, { titol: 'Referència cadastral', paper: 'ample' }, { titol: 'Ús' }, { titol: 'Valor Referència Lloguer' }, { titol: 'Valor Referència Transmissió' }, { titol: 'Info', paper: 'ample' }, { titol: 'Accions', paper: 'accions' }],
            files: q.pisos(dades).map((p) => ({
                atributs: html`class="fila-enllac" data-id="${p.id}" data-url="#/immoble/${p.id}"`,
                celles: [html`<a class="enllac" href="#/immoble/${p.id}">${p.nom}</a>`, p.cadastral, p.us, p.valor_de_referencia_lloguer, p.valor_de_referencia_transmicio, p.info,
                    html`<div class="table-actions">${botonsOrdre()}${botonsFila(`#/immoble/${p.id}/modificar`, 'pisos', p.id, `Estàs segur que vols eliminar el pis: ${p.nom} (es perdran totes les dades relacionades amb aquest pis)?`)}</div>`],
            })),
        })}
        </div>`,
    };
}

export function fitxaImmoble({ dades, params: [id], consulta: f }) {
    const pis = Magatzem.troba(dades, 'pisos', id);
    const moviments = q.movimentsImmoble(dades, pis.id, f, f.ordre);
    const llogater = q.llogaterActual(dades, pis.id);
    const dada = (nom, valor) => html`<p><strong>${nom}</strong> ${valor}</p>`;
    const subtipus = f.tipus ? q.SUBTIPUS[f.tipus] : [...new Set([...q.SUBTIPUS['Ingrés'], ...q.SUBTIPUS.Despesa])];

    return {
        titol: `Gestió de: ${pis.nom}`, enrere: '#/immobles', seccio: 'immobles',
        moviments, pis, ressalta: f.ressalta && `moviment-${f.ressalta}`,
        cos: html`<div class="pila">
            <div class="fitxa">
                <div class="panell dades-immoble">
                    <h2>Informació de l'immoble</h2>
                    ${dada("Adreça de l'immoble:", pis.nom)}
                    ${dada('Referència cadastral:', pis.cadastral)}
                    ${pis.us === 'Lloguer' && html`${dada('Llogater actual:', llogater?.Nom)}${dada('Import actual de la renta:', llogater && euros(llogater.Import_lloguer))}${dada('Telèfon:', llogater?.Telefon)}`}
                    ${pis.Fitxer && html`<button type="button" class="boto" data-accio="baixar-fitxer" data-taula="pisos" data-id="${pis.id}">${icona('descarregar')}Descarregar escriptura i registre</button>`}
                    ${pis.us === 'Lloguer' && html`<a class="boto boto-principal" href="#/immoble/${pis.id}/llogaters">Informació sobre els llogaters</a>`}
                </div>
                <div class="panell">
                    <h2>Resum econòmic</h2>
                    ${taula({
            classe: 'taula-resum',
            columnes: [{ titol: '', capcalera: true }, { titol: 'Guanys (Cobrats)', num: true }, { titol: 'Despeses (Pagades)', num: true }, { titol: 'Guanys (Pendents de cobrar)', num: true }, { titol: 'Despeses (Pendents de pagar)', num: true }, { titol: 'Net', num: true, paper: 'destacat' }],
            files: q.resumImmoble(dades, pis.id, moviments).map(([nom, t]) => ({ celles: [nom, euros(t.cobrats), euros(t.pagades), euros(t.perCobrar), euros(t.perPagar), { valor: euros(t.net), classe: 'resum-highlight' }] })),
        })}
                </div>
            </div>
            <div class="panell">
                ${einesMoviments({
            titol: 'Ingressos i despeses', ordre: f.ordre, urlAfegir: `#/immoble/${pis.id}/moviment/nou`,
            actius: ['tipus', 'subtipus', 'des', 'fins', 'estat', 'min', 'max'].filter((k) => f[k]).length,
            filtres: html`
                        ${filtre('Tipus:', 'tipus', { 'data-canvi': 'filtre-tipus', opcions: opcions([['', 'Selecciona tipus'], ['Ingrés', 'Ingressos'], ['Despesa', 'Despeses']], f.tipus) })}
                        ${filtre('Subtipus:', 'subtipus', { opcions: opcions([['', 'Selecciona subtipus'], ...subtipus], f.subtipus) })}
                        ${filtre('Data des de:', 'des', { type: 'month', value: f.des })}
                        ${filtre('Data fins:', 'fins', { type: 'month', value: f.fins })}
                        ${filtre('Estat del pagament:', 'estat', { opcions: opcions([['', 'Selecciona estat'], 'Pagat', 'No pagat', 'Repercutible, pendent de devolució', 'Repercutible, devolució pagada'], f.estat) })}
                        ${filtre('Import mínim (€):', 'min', { type: 'number', step: '0.01', value: f.min })}
                        ${filtre('Import màxim (€):', 'max', { type: 'number', step: '0.01', value: f.max })}`,
        })}
                ${moviments.length ? taula({
            classe: 'taula-ampla',
            columnes: [{ titol: 'Nom', paper: 'titol' }, { titol: 'Tipus' }, { titol: 'Subtipus' }, { titol: 'Data', data: true }, { titol: 'Estat del pagament' }, { titol: 'Import', num: true, paper: 'destacat' }, { titol: 'Banc', paper: 'ample' }, { titol: 'Info', paper: 'ample' }, { titol: 'Fitxer', paper: 'fitxer' }, { titol: 'Accions', paper: 'accions' }],
            files: moviments.map((m) => ({
                atributs: html`id="moviment-${m.id}"`,
                celles: [m.Nom, m.Ingres_despesa, m.Tipus, m.Data1, estat(m.Estat), { valor: euros(m.Import), classe: q.esDespesa(m) ? 'despesa' : 'ingres' }, m.Banc && q.nomBanc(dades, m.Banc), m.Info,
                    m.Fitxer ? botonsFitxer('ingressos_despeses', m, 'fitxer', true) : SENSE_FITXER,
                    html`<div class="table-actions">${botonsFila(`#/immoble/${pis.id}/moviment/${m.id}`, 'ingressos_despeses', m.id, `Estàs segur que vols eliminar l'informació de la despesa/ingrés ${m.Nom}?`)}</div>`],
            })),
        }) : html`<p>Per aquest immoble i filtre encara no hi ha cap ingrés ni despesa</p>`}
            </div>
        </div>`,
    };
}

export function formulariImmoble({ dades, params: [id] }) {
    const pis = id && Magatzem.troba(dades, 'pisos', id);
    return {
        titol: pis ? `Modificar pis: ${pis.nom}` : 'Afegir pis', enrere: '#/immobles', seccio: 'immobles', esFormulari: true,
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="immoble" data-id="${pis?.id}">
                <div class="info">${camp("Adreça de l'immoble:", 'nom', { value: pis?.nom, required: true })}${camp('Referència cadastral:', 'cadastral', { value: pis?.cadastral })}</div>
                <div class="info">${camp("Ús de l'immoble:", 'us', { opcions: opcions(['Lloguer', 'No lloguer'], pis?.us) })}${camp('Valor de referència de lloguer:', 'valor_de_referencia_lloguer', { value: pis?.valor_de_referencia_lloguer })}</div>
                <div class="info">${camp('Valor de referència de transmissió:', 'valor_de_referencia_transmicio', { value: pis?.valor_de_referencia_transmicio })}${camp('Informació addicional:', 'info', { value: pis?.info })}</div>
                ${campFitxer(pis, 'pisos', "Escriptura i registre de l'immoble (opcional):", "com a escriptura i registre de l'immoble")}
                <button type="submit">${pis ? 'Modificar el pis' : 'Afegir el pis'}</button>
            </form>
        </div></div>`,
    };
}

export function llegeixImmoble(camps) {
    return { ...camps, valor_de_referencia_lloguer: camps.valor_de_referencia_lloguer || '0', valor_de_referencia_transmicio: camps.valor_de_referencia_transmicio || '0' };
}

/* ---------- Ingressos i despeses d'un immoble ---------- */

const TEXTOS = {
    Despesa: { nom: 'Nom de la despesa', import: 'Import de la despesa (€)', data: 'Dia de la despesa:', estat: 'Estat de la despesa:' },
    'Ingrés': { nom: "Nom de l'ingrés", import: "Import de l'ingrés (€)", data: "Dia de l'ingrés:", estat: "Estat de l'ingrés:" },
};

/** Opcions i textos que depenen de si és un ingrés o una despesa. */
export function adaptaMoviment(form, inicial = {}) {
    const tipus = form.elements.Ingres_despesa.value;
    const posa = (nom, llista) => {
        const actual = inicial[nom] ?? form.elements[nom].value;
        const totes = actual && inicial[nom] && !llista.includes(actual) ? [...llista, actual] : llista;
        form.elements[nom].innerHTML = opcions(totes, actual).join('');
    };
    posa('Tipus', q.SUBTIPUS[tipus]);
    posa('Estat', q.ESTATS[tipus]);
    form.elements.Nom.placeholder = TEXTOS[tipus].nom;
    form.elements.Import.placeholder = TEXTOS[tipus].import;
    form.querySelector('label[for="Data1"]').textContent = TEXTOS[tipus].data;
    form.querySelector('label[for="Estat"]').textContent = TEXTOS[tipus].estat;
}

export function formulariMoviment({ dades, mesActual, params: [idPis, id] }) {
    const pis = Magatzem.troba(dades, 'pisos', idPis);
    const m = id && Magatzem.troba(dades, 'ingressos_despeses', id);
    return {
        titol: `${m ? 'Modificar ingrés/despesa del' : 'Afegir ingrés/despesa a'}: ${pis.nom}`, enrere: `#/immoble/${pis.id}`, seccio: 'immobles', esFormulari: true,
        despres: (arrel) => adaptaMoviment(arrel.querySelector('form'), m ? { Tipus: m.Tipus, Estat: m.Estat } : {}),
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="moviment" data-pis="${pis.id}" data-id="${m?.id}">
                <div class="tipus_operacio">${camp("Tipus d'operació:", 'Ingres_despesa', { 'data-canvi': 'tipus-moviment', opcions: opcions(['Despesa', 'Ingrés'], m?.Ingres_despesa) })}${camp("Subtipus d'operació:", 'Tipus', { opcions: [] })}</div>
                <div class="tipus_operacio">${camp('Nom:', 'Nom', { value: m?.Nom, required: true })}${camp('Import:', 'Import', { value: m?.Import, inputmode: 'decimal', required: true })}</div>
                <div class="info">${camp('Data:', 'Data1', { type: 'month', value: m?.Data1 ?? mesActual, required: true })}${camp('Estat:', 'Estat', { opcions: [] })}</div>
                <div class="info">${camp("Banc relacionat amb la transacció (es reflecteix si l'estat és pagat o repercutible):", 'Banc', { opcions: opcions([['', 'Selecciona un banc'], ...dades.bancs.map((b) => [b.id, b.Nom])], m?.Banc) })}${camp('Afegeix informació addicional (opcional):', 'Info', { value: m?.Info })}</div>
                ${campFitxer(m, 'ingressos_despeses')}
                <button type="submit">${m ? 'Modificar' : 'Afegir'}</button>
            </form>
        </div></div>`,
    };
}

export const llegeixMoviment = (camps, { pis }) => ({ ...camps, Pis: String(pis), Import: llegirImport(camps.Import) });

/* ---------- Llogaters ---------- */

export function llistaLlogaters({ dades, params: [idPis] }) {
    const pis = Magatzem.troba(dades, 'pisos', idPis);
    const files = q.llogaters(dades, pis.id);
    return {
        titol: `Llogaters: ${pis.nom}`, enrere: `#/immoble/${pis.id}`, seccio: 'immobles',
        cos: html`<div class="panell">
            <div class="menus"><h2>Llogaters</h2><a href="#/immoble/${pis.id}/llogater/nou" class="boto boto-principal">${icona('afegir')}Afegir llogater</a></div>
            ${files.length ? taula({
            classe: 'taula-ampla',
            columnes: [{ titol: 'Nom', paper: 'titol' }, { titol: 'Import Lloguer', num: true }, { titol: "Data d'inici del contracte", data: true }, { titol: 'Data final del contracte', data: true }, { titol: 'Telèfon' }, { titol: 'Correu', paper: 'ample' }, { titol: 'Dni' }, { titol: 'IBAN', paper: 'ample' }, { titol: 'Info', paper: 'ample' }, { titol: 'Contracte', paper: 'fitxer' }, { titol: 'Accions', paper: 'accions' }],
            files: files.map((l) => ({
                celles: [l.Nom, euros(l.Import_lloguer), l.Data_inici, l.Data_fi, l.Telefon, l.Correu, l.Dni, l.IBAN, l.Info,
                    l.Fitxer ? botonsFitxer('llogater', l, 'contracte', true) : html`<span class="sense-fitxer">No hi ha contracte per aquest llogater</span>`,
                    html`<div class="table-actions">${botonsFila(`#/immoble/${pis.id}/llogater/${l.id}`, 'llogater', l.id, `Estàs segur que vols eliminar l'informació del llogater ${l.Nom}?`)}</div>`],
            })),
        }) : html`<p>Per aquest pis encara no hi ha cap llogater</p>`}
        </div>`,
    };
}

export function formulariLlogater({ dades, params: [idPis, id] }) {
    const pis = Magatzem.troba(dades, 'pisos', idPis);
    const l = id && Magatzem.troba(dades, 'llogater', id);
    return {
        titol: `${l ? 'Modificar llogater del pis' : 'Afegir un nou llogater a'}: ${pis.nom}`, enrere: `#/immoble/${pis.id}/llogaters`, seccio: 'immobles', esFormulari: true,
        cos: html`<div class="pagina-formulari"><div class="panell">
            <form class="formulari" data-formulari="llogater" data-pis="${pis.id}" data-id="${l?.id}">
                <div class="tipus_operacio">${camp('Nom del llogater:', 'Nom', { value: l?.Nom, required: true })}${camp('Import del lloguer (€):', 'Import_lloguer', { value: l?.Import_lloguer, inputmode: 'decimal', required: true })}</div>
                <div class="info">${camp("Data d'inici del contracte:", 'Data_inici', { type: 'date', value: l?.Data_inici, required: true })}${camp('Data de fi del contracte:', 'Data_fi', { type: 'date', value: l?.Data_fi, required: true })}</div>
                <div class="info">${camp('Telèfon (opcional):', 'Telefon', { type: 'tel', value: l?.Telefon })}${camp('Correu electrònic (opcional):', 'Correu', { inputmode: 'email', autocapitalize: 'none', value: l?.Correu })}</div>
                <div class="info">${camp('DNI (opcional):', 'Dni', { value: l?.Dni })}${camp('IBAN (opcional):', 'IBAN', { value: l?.IBAN })}</div>
                <div class="fitxers2">${camp('Informació addicional (opcional):', 'Info', { value: l?.Info })}</div>
                ${campFitxer(l, 'llogater')}
                <button type="submit">${l ? 'Modificar' : 'Afegir'}</button>
            </form>
        </div></div>`,
    };
}

export function llegeixLlogater(camps, { pis, id }, dades) {
    if (camps.Data_inici >= camps.Data_fi) throw new Avis('La data de inici del lloguer ha de ser menor a la de fi');
    if (q.contracteSolapat(dades, pis, camps.Data_inici, camps.Data_fi, id)) throw new Avis('Ja existeix un llogater amb un contracte que es solapa en aquestes dates');
    return { ...camps, Pis: String(pis), Import_lloguer: llegirImport(camps.Import_lloguer) };
}
