/*
 * Escriptor mínim de fitxers Excel (.xlsx): un full amb valors, fórmules, estils,
 * cel·les combinades i comentaris. Un .xlsx és un ZIP amb fitxers XML a dins.
 */
import { zipSync, strToU8 } from '../llibreria/fflate.js';

const CONTROLS = /[\0-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g;
const x = (text) => String(text).replace(CONTROLS, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const lletra = (n) => (n > 26 ? lletra(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const columna = (lletres) => [...lletres].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
function rang(text) {
    const [a, b = a] = text.split(':').map((r) => /([A-Z]+)(\d+)/.exec(r));
    return { c1: columna(a[1]), f1: Number(a[2]), c2: columna(b[1]), f2: Number(b[2]) };
}

/** Un text que és un número es guarda com a número, si no és un codi que comença per zero. */
function aValor(valor) {
    const esNumero = typeof valor === 'string' && /^[+-]?(\d+\.?\d*|\d*\.?\d+)([Ee][-+]?[0-2]?\d{1,3})?$/.test(valor) && !/^[+-]?0[^.]/.test(valor);
    return esNumero && Number.isFinite(Number(valor)) ? Number(valor) : valor;
}

export class Full {
    constructor(nom, { lletraGeneral = 'Calibri' } = {}) {
        Object.assign(this, { nom, lletraGeneral, celles: new Map(), combinades: [], amplades: {}, alcades: {}, notes: new Map(), graella: true, pestanya: null });
    }

    #cella(c, f) {
        const ref = lletra(c) + f;
        if (!this.celles.has(ref)) this.celles.set(ref, { c, f, ref, valor: null, estil: {} });
        return this.celles.get(ref);
    }

    posa(ref, valor) {
        const { c1, f1 } = rang(ref);
        this.#cella(c1, f1).valor = aValor(valor);
    }

    /** Fórmula amb el resultat ja calculat, perquè també es vegi als visors del mòbil. */
    formula(ref, formula, resultat) {
        const { c1, f1 } = rang(ref);
        this.#cella(c1, f1).valor = { formula, resultat };
    }

    /** Aplica un estil a un rang: {negreta, mida, color, fons, format, horitzontal, vertical, ajusta}. */
    estil(ref, estil) {
        const { c1, f1, c2, f2 } = rang(ref);
        for (let f = f1; f <= f2; f++) for (let c = c1; c <= c2; c++) Object.assign(this.#cella(c, f).estil, estil);
    }

    /** Vores: «totes» a cada cel·la i «fora» només al contorn del rang. Cada una és [gruix, color]. */
    vores(ref, { totes, fora, sota }) {
        const { c1, f1, c2, f2 } = rang(ref);
        for (let f = f1; f <= f2; f++) {
            for (let c = c1; c <= c2; c++) {
                const e = this.#cella(c, f).estil;
                if (totes) Object.assign(e, { vEsq: totes, vDre: totes, vDalt: totes, vBaix: totes });
                if (sota && f === f2) e.vBaix = sota;
                if (fora) {
                    if (c === c1) e.vEsq = fora;
                    if (c === c2) e.vDre = fora;
                    if (f === f1) e.vDalt = fora;
                    if (f === f2) e.vBaix = fora;
                }
            }
        }
    }

    combina(ref) {
        this.combinades.push(ref);
    }

    nota(ref, text) {
        const { c1, f1 } = rang(ref);
        this.notes.set(ref, { c: c1, f: f1, text });
    }

    /** Amplada de les columnes segons el text més llarg que tenen. */
    ajustaAmplades(des, fins) {
        for (let c = columna(des); c <= columna(fins); c++) {
            let llarg = 0;
            for (const cella of this.celles.values()) {
                if (cella.c !== c || cella.valor === null || this.combinades.some((r) => rang(r).c1 === c && rang(r).f1 === cella.f)) continue;
                const valor = cella.valor?.formula ? cella.valor.resultat : cella.valor;
                llarg = Math.max(llarg, String(valor).length * (cella.estil.negreta ? 1.07 : 1));
            }
            this.amplades[lletra(c)] = llarg * 1.143 + 0.71;
        }
    }
}

/** Dona un número a cada combinació diferent, en ordre d'aparició. */
class Llista {
    constructor(...inicials) {
        this.elements = [];
        inicials.forEach((e) => this.num(e));
    }
    num(element) {
        const i = this.elements.indexOf(element);
        return i >= 0 ? i : this.elements.push(element) - 1;
    }
    xml(etiqueta) {
        return `<${etiqueta} count="${this.elements.length}">${this.elements.join('')}</${etiqueta}>`;
    }
}

/** @returns {Uint8Array} el contingut del fitxer .xlsx */
export function generaXlsx(full, imatgeNotes) {
    const lletres = new Llista(`<font><sz val="11"/><color rgb="FF000000"/><name val="${x(full.lletraGeneral)}"/><family val="2"/></font>`);
    const fons = new Llista('<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>');
    const vores = new Llista('<border><left/><right/><top/><bottom/><diagonal/></border>');
    const formats = new Llista();
    const estils = new Llista('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
    const textos = new Llista();
    const vora = (nom, v) => (v ? `<${nom} style="${v[0]}"><color rgb="FF${v[1]}"/></${nom}>` : `<${nom}/>`);

    const numEstil = (e) => {
        if (!Object.keys(e).length) return 0;
        const font = lletres.num(`<font>${e.negreta ? '<b/>' : ''}<sz val="${e.mida ?? 11}"/><color rgb="FF${e.color ?? '000000'}"/><name val="${x(full.lletraGeneral)}"/><family val="2"/></font>`);
        const fill = e.fons ? fons.num(`<fill><patternFill patternType="solid"><fgColor rgb="FF${e.fons.toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
        const border = vores.num(`<border>${vora('left', e.vEsq)}${vora('right', e.vDre)}${vora('top', e.vDalt)}${vora('bottom', e.vBaix)}<diagonal/></border>`);
        const fmt = e.format ? 164 + formats.num(e.format) : 0;
        const atributs = [['horizontal', e.horitzontal], ['vertical', e.vertical], ['wrapText', e.ajusta && '1']].filter(([, v]) => v).map(([k, v]) => ` ${k}="${v}"`).join('');
        return estils.num(`<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${atributs ? ` applyAlignment="1"><alignment${atributs}/></xf>` : '/>'}`);
    };
    const tros = ({ text, negreta, cursiva }) => `<r><rPr>${negreta ? '<b/>' : ''}${cursiva ? '<i/>' : ''}<sz val="11"/><color rgb="FF000000"/><rFont val="${x(full.lletraGeneral)}"/><family val="2"/></rPr><t xml:space="preserve">${x(text)}</t></r>`;

    const files = new Map();
    for (const { c, f, ref, valor, estil } of full.celles.values()) {
        const s = numEstil(estil);
        let cos = '';
        let tipus = '';
        if (valor?.formula) cos = `<f>${x(valor.formula)}</f><v>${valor.resultat}</v>`;
        else if (typeof valor === 'number') cos = `<v>${valor}</v>`;
        else if (valor !== null && valor !== undefined && valor !== '') {
            tipus = ' t="s"';
            cos = `<v>${textos.num(`<si>${Array.isArray(valor) ? valor.map(tros).join('') : `<t xml:space="preserve">${x(valor)}</t>`}</si>`)}</v>`;
        }
        if (!files.has(f)) files.set(f, []);
        files.get(f).push([c, `<c r="${ref}" s="${s}"${tipus}>${cos}</c>`]);
    }
    for (const f of Object.keys(full.alcades)) if (!files.has(Number(f))) files.set(Number(f), []);
    const dades = [...files].sort(([a], [b]) => a - b).map(([f, celles]) => `<row r="${f}"${full.alcades[f] ? ` ht="${full.alcades[f]}" customHeight="1"` : ''}>${celles.sort(([a], [b]) => a - b).map(([, t]) => t).join('')}</row>`).join('');
    const cols = Object.entries(full.amplades).map(([l, a]) => `<col min="${columna(l)}" max="${columna(l)}" width="${a}" customWidth="1"/>`).join('');
    const notes = [...full.notes];
    const teNotes = notes.length > 0;

    const CAP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const PAQ = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const relacions = (llista) => `${CAP}<Relationships xmlns="${PAQ}">${llista.map(([id, tipus, desti]) => `<Relationship Id="${id}" Type="${REL}/${tipus}" Target="${desti}"/>`).join('')}</Relationships>`;
    const part = (nom, tipus) => `<Override PartName="/${nom}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${tipus}+xml"/>`;

    const paquet = {
        '[Content_Types].xml': `${CAP}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Default Extension="jpg" ContentType="image/jpeg"/>${part('xl/workbook.xml', 'sheet.main')}${part('xl/worksheets/sheet1.xml', 'worksheet')}${part('xl/styles.xml', 'styles')}${part('xl/sharedStrings.xml', 'sharedStrings')}${teNotes ? part('xl/comments1.xml', 'comments') : ''}</Types>`,
        '_rels/.rels': relacions([['rId1', 'officeDocument', 'xl/workbook.xml']]),
        'xl/workbook.xml': `${CAP}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="${x(full.nom)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        'xl/_rels/workbook.xml.rels': relacions([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'styles', 'styles.xml'], ['rId3', 'sharedStrings', 'sharedStrings.xml']]),
        'xl/sharedStrings.xml': `${CAP}<sst xmlns="${NS}" uniqueCount="${textos.elements.length}">${textos.elements.join('')}</sst>`,
        'xl/styles.xml': `${CAP}<styleSheet xmlns="${NS}">${formats.elements.length ? `<numFmts count="${formats.elements.length}">${formats.elements.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${x(f)}"/>`).join('')}</numFmts>` : ''}${lletres.xml('fonts')}${fons.xml('fills')}${vores.xml('borders')}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${estils.xml('cellXfs')}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
        'xl/worksheets/sheet1.xml': `${CAP}<worksheet xmlns="${NS}" xmlns:r="${REL}"><sheetPr>${full.pestanya ? `<tabColor rgb="FF${full.pestanya}"/>` : ''}</sheetPr><sheetViews><sheetView workbookViewId="0"${full.graella ? '' : ' showGridLines="0"'}/></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${dades}</sheetData>${full.combinades.length ? `<mergeCells count="${full.combinades.length}">${full.combinades.map((r) => `<mergeCell ref="${r}"/>`).join('')}</mergeCells>` : ''}${teNotes ? '<legacyDrawing r:id="rId1"/>' : ''}</worksheet>`,
    };
    // Sense la declaració del llibre, l'Excel demana reparar el fitxer.
    paquet['xl/workbook.xml'] = paquet['xl/workbook.xml'].replace('<sheets>', '<bookViews><workbookView/></bookViews><sheets>');

    if (teNotes) {
        paquet['xl/worksheets/_rels/sheet1.xml.rels'] = relacions([['rId1', 'vmlDrawing', '../drawings/vmlDrawing1.vml'], ['rId2', 'comments', '../comments1.xml']]);
        paquet['xl/comments1.xml'] = `${CAP}<comments xmlns="${NS}"><authors><author>Sistema</author></authors><commentList>${notes.map(([ref, { text }]) => `<comment ref="${ref}" authorId="0"><text>${tros({ text })}</text></comment>`).join('')}</commentList></comments>`;
        // Quadre de 500 x 500 píxels amb el fons blanc de la imatge, perquè hi càpiga tot el detall.
        paquet['xl/drawings/vmlDrawing1.vml'] = `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>${notes.map(([, { c, f }], i) => `<v:shape id="_x0000_s${1025 + i}" type="#_x0000_t202" style="position:absolute;margin-left:59.25pt;margin-top:1.5pt;width:375pt;height:375pt;z-index:1;visibility:hidden" fillcolor="#FFFFFF" o:insetmode="auto"><v:fill color2="#FFFFFF"${imatgeNotes ? ' o:relid="rId1" o:title="" type="frame"' : ''}/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"/></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:AutoFill>False</x:AutoFill><x:Row>${f - 1}</x:Row><x:Column>${c - 1}</x:Column></x:ClientData></v:shape>`).join('')}</xml>`;
        if (imatgeNotes) {
            paquet['xl/drawings/_rels/vmlDrawing1.vml.rels'] = relacions([['rId1', 'image', '../media/image1.jpg']]);
            paquet['xl/media/image1.jpg'] = imatgeNotes;
        }
    }
    return zipSync(Object.fromEntries(Object.entries(paquet).map(([nom, cos]) => [nom, typeof cos === 'string' ? strToU8(cos) : cos])), { level: 6 });
}
