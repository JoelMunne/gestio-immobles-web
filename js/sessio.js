/*
 * El que es recorda en aquest navegador:
 *  - la connexió amb el repositori de dades (fins que es desconnecta el dispositiu);
 *  - la clau de la sessió oberta, que desapareix en tancar la pestanya o al cap d'una hora sense fer res.
 */
import { aBase64, deBase64 } from './util.js';

const CONNEXIO = 'gestio-immobles:connexio';
const SESSIO = 'gestio-immobles:sessio';
export const INACTIVITAT = 60 * 60 * 1000;

export const connexio = {
    llegeix() {
        try {
            return JSON.parse(localStorage.getItem(CONNEXIO));
        } catch {
            return null;
        }
    },
    guarda: (dades) => localStorage.setItem(CONNEXIO, JSON.stringify(dades)),
    esborra: () => localStorage.removeItem(CONNEXIO),
};

/** Només viu en aquesta pestanya: permet recarregar la pàgina sense tornar a escriure la contrasenya. */
export const sessio = {
    /** Sessió encara vàlida, o null. */
    llegeix() {
        try {
            const guardada = JSON.parse(sessionStorage.getItem(SESSIO));
            if (guardada && Date.now() - guardada.ultim < INACTIVITAT) return { usuariId: guardada.usuariId, bytes: deBase64(guardada.clau) };
        } catch { /* contingut no vàlid */ }
        this.esborra();
        return null;
    },
    guarda: (bytes, usuariId) => sessionStorage.setItem(SESSIO, JSON.stringify({ clau: aBase64(bytes), usuariId, ultim: Date.now() })),
    esborra: () => sessionStorage.removeItem(SESSIO),
};
