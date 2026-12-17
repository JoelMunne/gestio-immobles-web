/* Connectar el dispositiu, entrar, i «El meu compte». */
import { html, icona } from '../util.js';
import { camp } from '../components.js';
import { CONTRASENYA_MINIM } from '../cofre.js';

/** Pantalla centrada, sense menú. */
const caixa = (titol, cos, dibuix = true) => ({
    titol, acces: true,
    cos: html`<main class="caixa-acces">
        ${dibuix && html`<img src="imatges/inici-immobles.svg" alt="" class="caixa-dibuix">`}
        <div class="caixa-cos"><h1>${titol}</h1>${cos}</div>
    </main>`,
});

const campNova = (text, nom) => camp(text, nom, { type: 'password', autocomplete: 'new-password', minlength: CONTRASENYA_MINIM, required: true });
const campActual = (text, nom = 'actual') => camp(text, nom, { type: 'password', autocomplete: 'current-password', required: true });

export const carregant = () => caixa("Gestió d'immobles i patrimoni", html`<p role="status">Carregant…</p>`);

export const senseConnexio = () => caixa("Gestió d'immobles i patrimoni", html`
    <p>Aquest dispositiu encara no està connectat amb les dades.</p>
    <p>Des d'un dispositiu que ja ho estigui, obre «El meu compte» i escaneja el codi QR amb la càmera. També pots enganxar aquí el link:</p>
    <form class="formulari-acces" data-formulari="enganxar-link">
        ${camp('Link de connexió', 'link', { type: 'password', autocomplete: 'off', required: true })}
        <button type="submit" class="boto-acces">Connectar</button>
    </form>
    <p class="separador"><span>o bé</span></p>
    <a href="#/configuracio" class="boto-acces boto-secundari">Configurar per primera vegada</a>`);

export const confirmaConnexio = (connexio, jaConnectat) => caixa('Connectar aquest dispositiu', html`
    <p>Es connectarà amb les dades de <strong>${connexio.propietari}/${connexio.repo}</strong>.</p>
    ${jaConnectat && html`<p class="missatge missatge-error">Aquest dispositiu ja està connectat amb ${jaConnectat.propietari}/${jaConnectat.repo}. Continua només si el link te l'ha donat algú de confiança.</p>`}
    <button type="button" class="boto-acces" data-accio="connectar">Connectar</button>
    <a href="#/" class="boto-acces boto-secundari">Cancel·lar</a>`, false);

export function configuracio({ propietari, repo }) {
    const nouRepo = `https://github.com/new?${new URLSearchParams({ ...(propietari && { owner: propietari }), name: repo, visibility: 'private' })}`;
    const nouToken = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Gestio immobles', description: 'Dades xifrades de la web de gestió', expires_in: '366', contents: 'write', ...(propietari && { target_name: propietari }) })}`;
    return caixa('Configuració inicial', html`
        <ol class="passos">
            <li><h2>Crea el repositori de dades</h2>
                <p>Ha de ser <strong>privat</strong> i estar buit. Si ja el tens, salta aquest pas.</p>
                <a href="${nouRepo}" target="_blank" rel="noopener" class="boto">Crear-lo a GitHub</a></li>
            <li><h2>Crea el token d'accés</h2>
                <p>A «Repository access» tria <strong>Only select repositories</strong> i marca només <strong>${repo}</strong>. El permís «Contents: Read and write» ja surt posat.</p>
                <a href="${nouToken}" target="_blank" rel="noopener" class="boto">Crear-lo a GitHub</a></li>
            <li><h2>Enganxa'l aquí</h2>
                <form class="formulari-acces" data-formulari="configuracio">
                    ${camp('Compte de GitHub', 'propietari', { value: propietari, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true })}
                    ${camp('Repositori de dades', 'repo', { value: repo, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true })}
                    ${camp('Token', 'token', { type: 'password', autocomplete: 'off', required: true })}
                    <button type="submit" class="boto-acces">Connectar</button>
                </form></li>
        </ol>`, false);
}

export const primerUsuari = () => caixa('Crea el primer usuari', html`
    <p>La contrasenya és la que xifra les dades. <strong>Si es perd, no hi ha cap manera de recuperar-les</strong>: guarda-la en un lloc segur.</p>
    <form class="formulari-acces" data-formulari="primer-usuari">
        ${camp('Usuari', 'nom', { autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true })}
        ${campNova(`Contrasenya (mínim ${CONTRASENYA_MINIM} caràcters)`, 'nova')}
        ${campNova('Repeteix la contrasenya', 'repetida')}
        <button type="submit" class="boto-acces">Crear l'usuari</button>
    </form>`);

export const entrar = () => caixa("Gestió d'immobles i patrimoni", html`
    <form class="formulari-acces" data-formulari="entrar">
        ${camp('Usuari', 'nom', { autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true })}
        ${campActual('Contrasenya', 'contrasenya')}
        <button type="submit" class="boto-acces">Entrar</button>
    </form>`);

export const errorCarrega = (missatge) => caixa("No s'han pogut carregar les dades", html`
    <p class="missatge missatge-error" role="alert">${missatge}</p>
    <button type="button" class="boto-acces" data-accio="reintentar">Tornar-ho a provar</button>
    <button type="button" class="boto-acces boto-secundari" data-accio="desconnectar">Desconnectar aquest dispositiu</button>`, false);

/* ---------- El meu compte ---------- */

const PROGRES = html`<div class="progres" hidden><progress max="1" value="0"></progress><p role="status"></p></div>`;

export function compte({ usuari, cofre, connexio, dades }) {
    const usuariOcult = html`<input type="text" name="usuari" value="${usuari.nom}" autocomplete="username" hidden>`;
    const buit = !['pisos', 'bancs', 'docs', 'ingressos_despeses', 'i_d_bancs'].some((t) => dades[t].length);
    return {
        titol: 'El meu compte', enrere: '#/', seccio: 'compte', esFormulari: true,
        cos: html`<div class="compte"><div>
            <section class="panell">
                <h2>Connectar un altre dispositiu</h2>
                <p>Escaneja el codi amb la càmera del mòbil o la tauleta. Després hi entraràs amb el teu usuari i contrasenya.</p>
                <div class="connexio-nova" hidden>
                    <div class="qr"></div>
                    <p class="missatge missatge-error">Aquest codi dona accés a les dades xifrades. No l'enviïs ni en facis captures.</p>
                    <button type="button" class="boto" data-accio="copiar-link">Copiar el link</button>
                </div>
                <button type="button" class="boto-acces boto-secundari" data-accio="mostrar-qr">Mostrar el codi QR</button>
            </section>

            <section class="panell">
                <h2>Canviar la contrasenya</h2>
                ${usuari.provisional && html`<p>La contrasenya actual és provisional i fàcil d'endevinar. En canviar-la es tornaran a xifrar totes les dades amb una clau nova. Triga uns minuts.</p>`}
                <form class="formulari-acces" data-formulari="contrasenya">
                    ${usuariOcult}
                    ${campActual('Contrasenya actual')}
                    ${campNova(`Contrasenya nova (mínim ${CONTRASENYA_MINIM} caràcters)`, 'nova')}
                    ${campNova('Repeteix la contrasenya nova', 'repetida')}
                    <button type="submit" class="boto-acces">Canviar la contrasenya</button>
                </form>
                ${PROGRES}
            </section>

            <section class="panell">
                <h2>Usuaris</h2>
                <ul class="usuaris">${cofre.usuaris.map((u) => html`<li><span>${u.nom}${u.id === usuari.id && ' (tu)'}</span>
                    ${u.id !== usuari.id && html`<button type="button" class="accio perill" data-accio="esborrar-usuari" data-id="${u.id}" data-nom="${u.nom}" aria-label="Esborrar l'usuari ${u.nom}" data-etiqueta="Esborrar">${icona('eliminar')}</button>`}</li>`)}</ul>
                <p class="pista">Tots els usuaris poden veure i modificar totes les dades.</p>
                ${usuari.provisional ? html`<p>Per afegir usuaris, canvia primer la contrasenya provisional.</p>` : html`<form class="formulari-acces" data-formulari="usuari-nou">
                    ${camp("Nom de l'usuari nou", 'nom', { autocomplete: 'off', autocapitalize: 'none', required: true })}
                    ${camp('La seva contrasenya', 'nova', { id: 'nova-usuari', type: 'password', autocomplete: 'new-password', minlength: CONTRASENYA_MINIM, required: true })}
                    ${camp('La teva contrasenya, per confirmar', 'actual', { id: 'actual-usuari', type: 'password', autocomplete: 'current-password', required: true })}
                    <button type="submit" class="boto-acces boto-secundari">Afegir usuari</button>
                </form>`}
            </section>

            <section class="panell">
                <h2>Les dades</h2>
                <p>Es guarden xifrades a <strong>${connexio.propietari}/${connexio.repo}</strong>. Fes-ne una còpia de tant en tant: si es perden totes les contrasenyes, és l'única manera de recuperar-les.</p>
                ${!buit && html`<button type="button" class="boto-acces boto-secundari" data-accio="copia-seguretat">Descarregar una còpia sense xifrar</button>`}
                <a href="#/importar" class="boto-acces ${!buit && 'boto-secundari'}">Importar dades</a>
            </section>

            <section class="panell">
                <h2>Aquest dispositiu</h2>
                <p>En desconnectar-lo s'oblida la connexió. Per tornar-hi caldrà un codi QR nou.</p>
                <button type="button" class="boto-acces boto-secundari" data-accio="desconnectar">Desconnectar aquest dispositiu</button>
            </section>
        </div></div>`,
    };
}

export const importar = ({ dades }) => ({
    titol: 'Importar dades', enrere: '#/compte', seccio: 'compte', esFormulari: true,
    cos: html`<div class="compte"><div><section class="panell">
        <p>Tria la <strong>database.db</strong> de la versió anterior, o una còpia de seguretat (.zip) d'aquesta web. El fitxer es llegeix i es xifra aquí mateix, abans de pujar res.</p>
        ${dades.pisos.length + dades.bancs.length > 0 && html`<p class="missatge missatge-error">Ja hi ha dades guardades. Se substituiran totes per les del fitxer.</p>`}
        <form class="formulari-acces" data-formulari="importar">
            ${camp('Fitxer', 'fitxer', { type: 'file', accept: '.db,.sqlite,.zip', required: true })}
            <button type="submit" class="boto-acces">Importar</button>
        </form>
        ${PROGRES}
    </section></div></div>`,
});
