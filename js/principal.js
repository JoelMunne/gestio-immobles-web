/* Arrencada, navegació i tot el que passa quan es prem un botó o s'envia un formulari. */
import { html, icona, Avis, ara, descarrega, nomFitxer, aBase64, deBase64 } from './util.js';
import * as cofres from './cofre.js';
import { Repositori, Conflicte } from './github.js';
import { Magatzem, TIPUS, ES_MOSTREN } from './magatzem.js';
import { connexio as connexioGuardada, sessio, INACTIVITAT } from './sessio.js';
import { adaptaTaules, opcions } from './components.js';
import * as acces from './pantalles/acces.js';
import * as immobles from './pantalles/immobles.js';
import * as comptes from './pantalles/comptes.js';
import * as documents from './pantalles/documents.js';
import * as q from './consultes.js';

const COFRE = 'cofre.json';
/** Estat de l'aplicació. Amb la sessió oberta hi ha: usuari, bytes (la clau de les dades) i magatzem. */
const app = { connexio: null, repositori: null, cofre: null, cofreSha: undefined, usuari: null, bytes: null, magatzem: null, pantalla: null, ultimaLectura: 0 };

/* ==================== Navegació ==================== */

const RUTES = [
    [/^\/$/, documents.inici],
    [/^\/immobles$/, immobles.llistaImmobles],
    [/^\/immoble\/nou$/, immobles.formulariImmoble],
    [/^\/immoble\/(\d+)$/, immobles.fitxaImmoble],
    [/^\/immoble\/(\d+)\/modificar$/, immobles.formulariImmoble],
    [/^\/immoble\/(\d+)\/moviment\/(?:nou|(\d+))$/, immobles.formulariMoviment],
    [/^\/immoble\/(\d+)\/llogaters$/, immobles.llistaLlogaters],
    [/^\/immoble\/(\d+)\/llogater\/(?:nou|(\d+))$/, immobles.formulariLlogater],
    [/^\/comptes$/, comptes.llistaComptes],
    [/^\/banc\/nou$/, comptes.formulariCompte],
    [/^\/banc\/(\d+)$/, comptes.fitxaCompte],
    [/^\/banc\/(\d+)\/modificar$/, comptes.formulariCompte],
    [/^\/banc\/(\d+)\/moviment\/(?:nou|(\d+))$/, comptes.formulariMovimentBanc],
    [/^\/documents$/, documents.llistaDocuments],
    [/^\/document\/(?:nou|(\d+))$/, documents.formulariDocument],
    [/^\/compte$/, acces.compte],
    [/^\/importar$/, acces.importar],
];
const MENU = [['inici', '#/', 'Inici'], ['immobles', '#/immobles', 'Immobles'], ['comptes', '#/comptes', 'Comptes'], ['documents', '#/documents', 'Documents']];

const ruta = () => {
    const [cami, consulta = ''] = (location.hash.slice(1) || '/').split('?');
    return { cami, consulta: Object.fromEntries(new URLSearchParams(consulta)) };
};
/** Canvia els filtres o l'ordre de la pantalla actual. */
function posaConsulta(canvis) {
    const { cami, consulta } = ruta();
    const nova = new URLSearchParams(Object.entries({ ...consulta, ...canvis }).filter(([k, v]) => v && k !== 'ressalta'));
    location.hash = cami + (nova.size ? `?${nova}` : '');
}

function pantallaActual() {
    const { cami, consulta } = ruta();
    if (cami.startsWith('/connecta')) return connexioPendent ? acces.confirmaConnexio(connexioPendent, app.connexio) : acces.senseConnexio();
    if (!app.connexio) return cami === '/configuracio' ? acces.configuracio({ propietari: propietariProbable(), repo: 'gestio-immobles-dades' }) : acces.senseConnexio();
    if (!app.cofre) return acces.primerUsuari();
    if (!app.magatzem) return acces.entrar();
    const context = { dades: app.magatzem.dades, usuari: app.usuari, cofre: app.cofre, connexio: app.connexio, consulta, mesActual: ara().mes };
    for (const [patro, pantalla] of RUTES) {
        const trobat = patro.exec(cami);
        if (trobat) return pantalla({ ...context, params: trobat.slice(1) });
    }
    return pantalla404();
}
const pantalla404 = (text = 'Aquesta pàgina no existeix.') => ({ titol: 'No trobat', enrere: '#/', seccio: 'inici', cos: html`<div class="panell"><p>${text}</p></div>` });

let camiAnterior = null;
function pinta() {
    let p;
    try {
        p = pantallaActual();
    } catch (error) {
        if (!(error instanceof Avis)) throw error;
        p = pantalla404(error.message);
    }
    mostra(p);
    const { cami } = ruta();
    if (cami !== camiAnterior) window.scrollTo(0, 0);
    camiAnterior = cami;
    const fila = p.ressalta && document.getElementById(p.ressalta);
    if (fila) {
        fila.classList.add('transaccio-ressaltada');
        fila.scrollIntoView({ block: 'center' });
        setTimeout(() => fila.classList.remove('transaccio-ressaltada'), 4500);
    }
}

function mostra(p) {
    app.pantalla = p;
    document.title = `${p.titol} - Gestió d'immobles i patrimoni`;
    document.body.className = p.acces ? 'pagina-acces' : '';
    document.body.dataset.seccio = p.seccio ?? '';
    document.body.innerHTML = p.acces ? p.cos : html`
        <header class="barra">
            <a href="#/" class="marca"><img src="imatges/marca.svg" alt="" width="28" height="28"><span>Gestió d'immobles i patrimoni</span></a>
            <nav class="navegacio" aria-label="Seccions">${MENU.map(([clau, url, nom]) => html`<a href="${url}" ${clau === p.seccio && html`aria-current="page"`}>${icona(clau)}<span>${nom}</span></a>`)}</nav>
            <div class="usuari">
                <a href="#/compte" class="boto-barra" aria-label="El meu compte">${icona('compte')}<span>El meu compte</span></a>
                <button type="button" class="boto-barra" data-accio="sortir" aria-label="Sortir">${icona('sortir')}<span>Sortir</span></button>
            </div>
        </header>
        <div class="placa">
            ${p.enrere && html`<a href="${p.enrere}" class="enrere">${icona('enrere')}Enrere</a>`}
            <h1>${p.titol.replace(/(?<=\d)-(?=\d)/g, '\u2060-\u2060') /* no parteix «50-54» */}</h1>
        </div>
        <main class="main-content">
            ${app.usuari.provisional && html`<p class="missatge missatge-error avis-provisional">Estàs fent servir una contrasenya provisional. <a href="#/compte">Canvia-la per una de segura</a></p>`}
            ${p.cos}
        </main>
        <footer class="footer"><p>© ${ara().any} Gestió d'immoble i patrimoni</p></footer>`;
    ordenaFiles();
    adaptaTaules();
    p.despres?.(document.body);
}

const propietariProbable = () => /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1] ?? '';

/* ==================== Avisos ==================== */

let rellotgeAvis;
const treuAvis = () => document.querySelector('.flotant')?.remove();
function avisa(text, tipus = 'be') {
    treuAvis();
    const avis = Object.assign(document.createElement('div'), { className: `flotant missatge missatge-${tipus}`, textContent: text });
    avis.setAttribute('role', tipus === 'error' ? 'alert' : 'status');
    document.documentElement.append(avis); // fora del body, perquè no desaparegui en canviar de pantalla
    clearTimeout(rellotgeAvis);
    if (tipus !== 'espera') rellotgeAvis = setTimeout(() => avis.remove(), tipus === 'error' ? 9000 : 4000);
}
function avisaError(error) {
    if (!(error instanceof Avis)) console.error(error);
    avisa(error instanceof Avis ? error.message : error instanceof Conflicte
        ? "Algú altre està guardant canvis ara mateix. Torna-ho a provar d'aquí a un moment."
        : "S'ha produït un error inesperat. Torna-ho a provar.", 'error');
}

/* ==================== Connexió i sessió ==================== */

let connexioPendent = null;
/** Llegeix la connexió d'un link «…#/connecta/<codi>» i treu el codi de la barra d'adreces i de l'historial. */
function llegeixLinkConnexio(text) {
    const codi = /#\/connecta\/([\w-]+)/.exec(text)?.[1];
    if (!codi) return null;
    try {
        const [propietari, repo, token] = JSON.parse(new TextDecoder().decode(deBase64(codi.replaceAll('-', '+').replaceAll('_', '/'))));
        return propietari && repo && token ? { propietari, repo, token } : null;
    } catch {
        return null;
    }
}
const linkConnexio = ({ propietari, repo, token }) => {
    const codi = aBase64(new TextEncoder().encode(JSON.stringify([propietari, repo, token])));
    return `${location.origin}${location.pathname}#/connecta/${codi.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
};

async function connecta(dades) {
    const repositori = new Repositori(dades);
    await repositori.comprova();
    tanca();
    connexioGuardada.guarda(dades);
    connexioPendent = null;
    location.hash = '/';
    await arrenca();
}

async function llegeixCofre() {
    const fitxer = await app.repositori.llegeix(COFRE);
    app.cofre = fitxer && JSON.parse(new TextDecoder().decode(fitxer.bytes));
    app.cofreSha = fitxer?.sha;
}
/** Canvia el cofre partint sempre de l'última versió guardada. */
async function canviaCofre(canvi) {
    await llegeixCofre();
    const { cofre, ...resta } = await canvi(app.cofre);
    app.cofreSha = await app.repositori.guarda(COFRE, new TextEncoder().encode(JSON.stringify(cofre, null, 1)), app.cofreSha);
    app.cofre = cofre;
    return resta;
}

async function obreSessio({ usuari, bytes }) {
    const magatzem = new Magatzem(app.repositori, await cofres.importaClau(bytes));
    await magatzem.carrega();
    Object.assign(app, { usuari, bytes, magatzem, ultimaLectura: Date.now() });
    sessio.guarda(bytes, usuari.id);
}
function tanca() {
    Object.assign(app, { usuari: null, bytes: null, magatzem: null });
    sessio.esborra();
}

async function arrenca() {
    mostra(acces.carregant());
    app.connexio = connexioGuardada.llegeix();
    try {
        if (app.connexio) {
            app.repositori = new Repositori(app.connexio);
            await llegeixCofre();
            const oberta = sessio.llegeix();
            const usuari = oberta && app.cofre?.usuaris.find((u) => u.id === oberta.usuariId);
            if (usuari) await obreSessio({ usuari, bytes: oberta.bytes });
        }
        pinta();
    } catch (error) {
        if (!(error instanceof Avis)) console.error(error);
        mostra(acces.errorCarrega(error instanceof Avis ? error.message : "S'ha produït un error inesperat."));
    }
}

/** En tornar a la pestanya, llegeix els canvis que s'hagin fet des d'altres dispositius. */
async function refresca() {
    if (!app.magatzem || document.hidden || Date.now() - app.ultimaLectura < 60_000) return;
    app.ultimaLectura = Date.now();
    try {
        await llegeixCofre();
        if (!app.cofre?.usuaris.some((u) => u.id === app.usuari.id)) {
            tanca();
            pinta();
            avisa("Aquest usuari ja no té accés o ha canviat la contrasenya. Torna a entrar.", 'error');
            return;
        }
        const abans = app.magatzem.dades.revisio;
        await app.magatzem.carrega();
        if (app.magatzem.dades.revisio !== abans && !app.pantalla.esFormulari && !document.querySelector('.animacio-filtre.active')) pinta();
    } catch { /* sense connexió: es continua amb el que hi ha */ }
}

let ultimaActivitat = Date.now();
function vigilaInactivitat() {
    if (!app.magatzem) return;
    if (Date.now() - ultimaActivitat > INACTIVITAT) {
        tanca();
        pinta();
        avisa('La sessió ha caducat. Torna a entrar.', 'error');
    } else if (Date.now() - ultimaActivitat < 60_000) {
        sessio.guarda(app.bytes, app.usuari.id);
    }
}

/* ==================== Ordre de les files (es guarda a cada navegador) ==================== */

const llegeixOrdre = (clau) => {
    try {
        const ordre = JSON.parse(localStorage.getItem(clau) ?? '[]');
        return Array.isArray(ordre) ? ordre.map(String) : [];
    } catch {
        return [];
    }
};
const filesDe = (taula) => [...taula.tBodies[0].rows];
function activaBotonsOrdre(taula) {
    filesDe(taula).forEach((fila, i, totes) => {
        fila.querySelector('[data-dir="-1"]').disabled = i === 0;
        fila.querySelector('[data-dir="1"]').disabled = i === totes.length - 1;
    });
}
function ordenaFiles() {
    document.querySelectorAll('table[data-ordre]').forEach((taula) => {
        const ordre = llegeixOrdre(taula.dataset.ordre);
        const lloc = (fila) => (ordre.includes(fila.dataset.id) ? ordre.indexOf(fila.dataset.id) : Infinity);
        taula.tBodies[0].append(...filesDe(taula).sort((a, b) => (lloc(a) === lloc(b) ? 0 : lloc(a) - lloc(b))));
        activaBotonsOrdre(taula);
    });
}

/* ==================== Adjunts i descàrregues ==================== */

const fila = (boto) => Magatzem.troba(app.magatzem.dades, boto.dataset.taula, boto.dataset.id);
const nomFila = (f) => `${(f.Nom ?? f.nom ?? '').replace(/[\x00-\x1F\x7F/\\:*?"<>|]+/g, '_').trim() || 'fitxer'}.${f.Fitxer.ext}`;

async function veure(f, caracteristiques) {
    if (!ES_MOSTREN.includes(f.Fitxer.ext)) return baixa(f);
    // La finestra s'ha d'obrir ara mateix: si s'obrís després de baixar el fitxer, el navegador la bloquejaria.
    const finestra = window.open('about:blank', '_blank', caracteristiques);
    if (finestra) finestra.document.body.textContent = 'Obrint el fitxer…';
    try {
        const url = URL.createObjectURL(new Blob([await app.magatzem.baixaFitxer(f.Fitxer)], { type: TIPUS[f.Fitxer.ext] }));
        setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
        if (finestra) finestra.location.replace(url);
        else location.assign(url);
    } catch (error) {
        finestra?.close();
        throw error;
    }
}
async function baixa(f) {
    avisa('Baixant el fitxer…', 'espera');
    descarrega(await app.magatzem.baixaFitxer(f.Fitxer), nomFila(f), TIPUS[f.Fitxer.ext]);
    avisa('Fitxer descarregat.');
}

/** Baixa i desxifra uns quants adjunts i els posa en un ZIP. @param {{fitxer, nom}[]} llista */
async function zipFitxers(llista, nomZip) {
    if (!llista.length) throw new Avis('No hi ha cap fitxer per descarregar en aquesta selecció.');
    const contingut = {};
    let fets = 0;
    const pendents = [...llista];
    const treballador = async () => {
        for (let seguent = pendents.shift(); seguent; seguent = pendents.shift()) {
            contingut[seguent.nom] = [await app.magatzem.baixaFitxer(seguent.fitxer), { level: 0 }];
            avisa(`Baixant els fitxers: ${++fets} de ${llista.length}`, 'espera');
        }
    };
    await Promise.all(Array.from({ length: 5 }, treballador));
    const { zipSync } = await import('../llibreria/fflate.js');
    descarrega(zipSync(Object.fromEntries(llista.map(({ nom }) => [nom, contingut[nom]]))), nomZip, 'application/zip');
    avisa('Fitxers descarregats.');
}
const numera = (n) => String(n).padStart(3, '0');

async function baixaExcel(crea, nom) {
    avisa('Preparant l\'Excel…', 'espera');
    const [excel, { generaXlsx }, imatge] = await Promise.all([import('./excel.js'), import('./xlsx.js'), fetch('imatges/fondo_comentaris_excel.jpg').then((r) => r.arrayBuffer())]);
    descarrega(generaXlsx(crea(excel), new Uint8Array(imatge)), nom, TIPUS.xlsx);
    avisa('Excel descarregat.');
}

function zipAny(any) {
    const { dades } = app.magatzem;
    const carpeta = `fitxers_${any}`;
    const llista = [];
    const afegeix = (categoria, prefix, entitats, taula, camp, parts) => {
        for (const entitat of entitats) {
            const seus = dades[taula].filter((m) => m.Fitxer && String(m[camp]) === String(entitat.id) && m.Data1.slice(0, 4) === String(any))
                .sort((a, b) => q.perText('Data1')(a, b) || q.perText('Nom')(a, b));
            seus.forEach((m, i) => llista.push({
                fitxer: m.Fitxer,
                nom: `${carpeta}/${categoria}/${prefix}${entitat.id}_${nomFitxer(entitat.nom ?? entitat.Nom, 'sense_nom', 42)}/${numera(i + 1)}_${nomFitxer(parts(m).filter(Boolean).join('_'), `fitxer_${i + 1}`, 55)}.${m.Fitxer.ext}`,
            }));
        }
    };
    afegeix('immobles', 'pis_', dades.pisos.toSorted(q.perText('nom')), 'ingressos_despeses', 'Pis', (m) => [m.Data1, m.Tipus, m.Nom]);
    afegeix('bancs', 'banc_', q.bancs(dades), 'i_d_bancs', 'Nom_banc', (m) => [m.Data1, m.Destinatari, m.Nom]);
    return zipFitxers(llista, `fitxers_any_${any}_${ara().compacte}.zip`);
}

/* ==================== Botons ==================== */

const ACCIONS = {
    sortir() {
        tanca();
        location.hash = '/';
        pinta();
    },
    connectar: () => connecta(connexioPendent),
    reintentar: () => arrenca(),
    async desconnectar() {
        if (!confirm('Estàs segur que vols desconnectar aquest dispositiu? Les dades no s\'esborren.')) return;
        tanca();
        connexioGuardada.esborra();
        location.hash = '/';
        await arrenca();
    },

    'veure-fitxer': (boto) => veure(fila(boto)),
    'finestra-fitxer': (boto) => veure(fila(boto), 'width=1200,height=800'),
    'baixar-fitxer': (boto) => baixa(fila(boto)),
    async 'treure-fitxer'({ dataset: { taula, id } }) {
        if (!confirm('Estàs segur que vols eliminar el document? (No es podrà recuperar)')) return;
        avisa('Guardant…', 'espera');
        const antic = await app.magatzem.actualitza((dades) => {
            const f = Magatzem.troba(dades, taula, id);
            const { Fitxer } = f;
            f.Fitxer = null;
            return Fitxer;
        });
        pinta();
        avisa('Document eliminat.');
        await app.magatzem.esborraFitxer(antic);
    },
    async 'esborrar-fila'({ dataset: { taula, id, pregunta } }) {
        if (!confirm(pregunta)) return;
        avisa('Guardant…', 'espera');
        const antic = await app.magatzem.actualitza((dades) => {
            const f = Magatzem.troba(dades, taula, id);
            dades[taula] = dades[taula].filter((altra) => altra !== f);
            return f.Fitxer;
        });
        pinta();
        avisa('Eliminat.');
        await app.magatzem.esborraFitxer(antic);
    },
    'moure-fila'(boto) {
        const f = boto.closest('tr');
        const taula = f.closest('table');
        if (boto.dataset.dir === '-1') f.previousElementSibling?.before(f);
        else f.nextElementSibling?.after(f);
        localStorage.setItem(taula.dataset.ordre, JSON.stringify(filesDe(taula).map((t) => t.dataset.id)));
        activaBotonsOrdre(taula);
    },

    'mostrar-filtres': (boto) => boto.setAttribute('aria-expanded', document.querySelector('.animacio-filtre').classList.toggle('active')),
    'treure-filtres'() {
        location.hash = ruta().cami;
    },
    'baixar-excel'() {
        const { moviments, pis, banc } = app.pantalla;
        const { consulta } = ruta();
        const { dades } = app.magatzem;
        return pis
            ? baixaExcel((e) => e.excelImmoble(dades, pis, moviments, consulta), `Immoble_${nomFitxer(pis.nom, 'sense_nom')}_${ara().fitxer}.xlsx`)
            : baixaExcel((e) => e.excelBanc(dades, banc, moviments, consulta), `Banc_${nomFitxer(banc.Nom, 'sense_nom')}_${ara().fitxer}.xlsx`);
    },
    'baixar-zip'() {
        const { moviments, pis } = app.pantalla;
        const carpeta = `fitxers_${pis ? 'immoble' : 'banc'}_${ara().compacte}`;
        return zipFitxers(moviments.filter((m) => m.Fitxer).map((m, i) => ({
            fitxer: m.Fitxer,
            nom: `${carpeta}/${numera(i + 1)}_${nomFitxer([m.Data1, pis ? m.Tipus : m.Immoble !== '-' && m.Immoble, m.Nom].filter(Boolean).join('_'), `fitxer_${i + 1}`, 60)}.${m.Fitxer.ext}`,
        })), `${carpeta}.zip`);
    },
    'excel-any'() {
        const any = Number(document.getElementById('any').value);
        return baixaExcel((e) => e.excelAny(app.magatzem.dades, any), `Resum_economic_any_${any}_${ara().fitxer}.xlsx`);
    },
    'zip-any': () => zipAny(Number(document.getElementById('any').value)),

    async 'mostrar-qr'(boto) {
        const { renderSVG } = await import('../llibreria/uqr.js');
        document.querySelector('.qr').innerHTML = renderSVG(linkConnexio(app.connexio), { border: 2 });
        document.querySelector('.connexio-nova').hidden = false;
        boto.hidden = true;
    },
    async 'copiar-link'() {
        await navigator.clipboard.writeText(linkConnexio(app.connexio));
        avisa('Link copiat. Esborra\'l del porta-retalls quan ja no el necessitis.');
    },
    async 'esborrar-usuari'({ dataset: { id, nom } }) {
        if (!confirm(`Estàs segur que vols esborrar l'usuari ${nom}?`)) return;
        await canviaCofre((cofre) => ({ cofre: cofres.esborraUsuari(cofre, id) }));
        pinta();
        avisa(`Usuari ${nom} esborrat. Si té el dispositiu connectat, canvia també el token de GitHub.`);
    },
    async 'copia-seguretat'() {
        if (!confirm('La còpia conté totes les dades i documents SENSE xifrar. Guarda-la en un lloc segur. Vols continuar?')) return;
        const { exporta } = await import('./importacio.js');
        await exporta(app.magatzem, (fets, total) => avisa(`Baixant els documents: ${fets} de ${total}`, 'espera'));
        avisa('Còpia descarregada.');
    },
};

/* ==================== Formularis ==================== */

const comprovaRepetida = (camps) => {
    if (camps.nova !== camps.repetida) throw new Avis('Les dues contrasenyes no coincideixen.');
};

/** Formularis que creen o modifiquen una fila: [taula, com es llegeixen els camps, on es torna]. */
const DESATS = {
    immoble: ['pisos', immobles.llegeixImmoble, () => '/immobles'],
    moviment: ['ingressos_despeses', immobles.llegeixMoviment, ({ pis }) => `/immoble/${pis}`],
    llogater: ['llogater', immobles.llegeixLlogater, ({ pis }) => `/immoble/${pis}/llogaters`],
    compte: ['bancs', (camps) => camps, () => '/comptes'],
    'moviment-banc': ['i_d_bancs', comptes.llegeixMovimentBanc, ({ banc }) => `/banc/${banc}`],
    document: ['docs', (camps) => camps, () => '/documents'],
};

async function desa(form, camps) {
    const [taula, llegeix, desti] = DESATS[form.dataset.formulari];
    const { id } = form.dataset;
    const { fitxer, ...textos } = camps;
    llegeix(textos, form.dataset, app.magatzem.dades); // si hi ha cap error, que surti abans de pujar res
    const nou = fitxer?.size ? await app.magatzem.pujaFitxer(fitxer) : null;
    let antic = null;
    try {
        await app.magatzem.actualitza((dades) => {
            const valors = llegeix(textos, form.dataset, dades);
            if (id) {
                const f = Magatzem.troba(dades, taula, id);
                if (nou) antic = f.Fitxer;
                Object.assign(f, valors, nou && { Fitxer: nou });
            } else {
                Magatzem.afegeix(dades, taula, taula === 'bancs' ? valors : { ...valors, Fitxer: nou });
            }
        });
    } catch (error) {
        if (nou && error instanceof Avis) app.magatzem.esborraFitxer(nou);
        throw error;
    }
    location.hash = desti(form.dataset);
    avisa('Guardat.');
    if (antic) app.magatzem.esborraFitxer(antic);
}

/** Ensenya una barra de progrés mentre dura una feina llarga i avisa si s'intenta tancar la pàgina. */
async function ambProgres(feina) {
    const caixa = document.querySelector('.progres');
    const surt = (esdeveniment) => esdeveniment.preventDefault();
    caixa.hidden = false;
    addEventListener('beforeunload', surt);
    try {
        return await feina((fets, total, text) => {
            caixa.querySelector('progress').value = total ? fets / total : 0;
            caixa.querySelector('p').textContent = text;
        });
    } finally {
        removeEventListener('beforeunload', surt);
        caixa.hidden = true;
    }
}

async function canviaProvisional({ actual, nova }) {
    await llegeixCofre();
    const { cofre, ...nou } = await cofres.substitueixProvisional(app.cofre, app.usuari.nom, actual, nova);
    const { renovaClau } = await import('./importacio.js');
    const magatzemNou = new Magatzem(app.repositori, await cofres.importaClau(nou.bytes));
    await ambProgres((progres) => renovaClau(app.magatzem, magatzemNou, cofre, app.repositori, progres));
    await llegeixCofre();
    await obreSessio(nou);
    pinta();
    avisa('Contrasenya canviada i dades tornades a xifrar.');
}

const FORMULARIS = {
    async 'enganxar-link'(form, { link }) {
        connexioPendent = llegeixLinkConnexio(link);
        if (!connexioPendent) throw new Avis('Aquest link de connexió no és vàlid.');
        location.hash = '/connecta';
    },
    configuracio: (form, camps) => connecta(Object.fromEntries(Object.entries(camps).map(([k, v]) => [k, v.trim()]))),
    async 'primer-usuari'(form, camps) {
        comprovaRepetida(camps);
        await obreSessio(await canviaCofre(async (actual) => {
            if (actual) throw new Avis('Mentrestant ja s\'ha creat un usuari. Recarrega la pàgina.');
            return cofres.nouCofre(camps.nom, camps.nova);
        }));
        location.hash = '/importar';
        pinta();
    },
    async entrar(form, { nom, contrasenya }) {
        await llegeixCofre(); // per si s'han canviat usuaris des d'un altre dispositiu
        await obreSessio(await cofres.obreCofre(app.cofre, nom, contrasenya));
        pinta();
    },
    async contrasenya(form, camps) {
        comprovaRepetida(camps);
        if (app.usuari.provisional) return canviaProvisional(camps);
        const { usuari } = await canviaCofre((cofre) => cofres.canviaContrasenya(cofre, app.usuari.nom, camps.actual, camps.nova));
        app.usuari = usuari;
        sessio.guarda(app.bytes, usuari.id);
        pinta();
        avisa('Contrasenya canviada. Als altres dispositius hauràs de tornar a entrar.');
    },
    async 'usuari-nou'(form, { nom, nova, actual }) {
        await canviaCofre(async (cofre) => ({ cofre: await cofres.afegeixUsuari(cofre, app.usuari.nom, actual, nom, nova) }));
        pinta();
        avisa(`Usuari ${nom.trim()} afegit. Per connectar el seu dispositiu, fes servir el codi QR.`);
    },
    async importar(form, { fitxer }) {
        const { dades } = app.magatzem;
        if (dades.pisos.length + dades.bancs.length > 0 && !confirm('Estàs segur que vols substituir TOTES les dades actuals per les del fitxer?')) return;
        const { importa } = await import('./importacio.js');
        const resum = await ambProgres((progres) => importa(fitxer, app.magatzem, app.repositori, progres));
        location.hash = '/';
        avisa(resum);
    },
    filtres: (form, camps) => posaConsulta(camps),
    ...Object.fromEntries(Object.keys(DESATS).map((nom) => [nom, desa])),
};

const CANVIS = {
    ordre: (camp) => posaConsulta({ ordre: camp.value }),
    'filtre-tipus'(camp) {
        const subtipus = document.getElementById('filtre-subtipus');
        const llista = camp.value ? q.SUBTIPUS[camp.value] : [...new Set([...q.SUBTIPUS['Ingrés'], ...q.SUBTIPUS.Despesa])];
        subtipus.innerHTML = opcions([['', 'Selecciona subtipus'], ...llista], subtipus.value).join('');
    },
    'tipus-moviment': (camp) => immobles.adaptaMoviment(camp.form),
    'tipus-moviment-banc': (camp) => comptes.adaptaMovimentBanc(camp.form),
};

/* ==================== Esdeveniments ==================== */

document.addEventListener('click', async (e) => {
    const boto = e.target.closest('[data-accio]');
    if (boto) {
        if (boto.disabled || boto.ariaBusy === 'true') return;
        boto.ariaBusy = 'true';
        treuAvis();
        try {
            await ACCIONS[boto.dataset.accio](boto);
        } catch (error) {
            avisaError(error);
        } finally {
            boto.ariaBusy = null;
        }
        return;
    }
    const filaTocada = e.target.closest('tr[data-url]');
    if (filaTocada && !e.target.closest('a, button, .table-actions')) location.hash = filaTocada.dataset.url;
});

document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const boto = form.querySelector('[type="submit"]');
    if (boto.disabled) return;
    const text = boto.textContent;
    boto.disabled = true;
    treuAvis();
    if (form.dataset.formulari !== 'filtres') boto.textContent = form.dataset.formulari === 'entrar' ? 'Entrant…' : 'Un moment…';
    try {
        await FORMULARIS[form.dataset.formulari](form, Object.fromEntries(new FormData(form)));
    } catch (error) {
        avisaError(error);
    } finally {
        boto.disabled = false;
        boto.textContent = text;
    }
});

document.addEventListener('change', (e) => CANVIS[e.target.dataset?.canvi]?.(e.target));
for (const tipus of ['pointerdown', 'keydown']) document.addEventListener(tipus, () => { ultimaActivitat = Date.now(); }, { passive: true });
document.addEventListener('visibilitychange', refresca);
setInterval(vigilaInactivitat, 30_000);

function agafaLink() {
    const trobat = llegeixLinkConnexio(location.hash);
    if (!trobat) return;
    connexioPendent = trobat;
    history.replaceState(null, '', `${location.pathname}#/connecta`);
}
addEventListener('hashchange', () => {
    agafaLink();
    pinta();
});

if (window.top !== window.self) {
    document.body.textContent = 'Aquesta pàgina no es pot obrir dins d\'una altra.';
} else {
    agafaLink();
    arrenca();
}
