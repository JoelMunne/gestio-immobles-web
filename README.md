# Gestió d'immobles i patrimoni (web)

Aplicació per portar els ingressos, despeses, llogaters i documents d'uns immobles i els seus comptes bancaris. És HTML, CSS i JavaScript, sense servidor ni res per compilar: es publica tal qual amb GitHub Pages.

**En aquest repositori només hi ha el codi.** Les dades són en un altre repositori, privat, i hi arriben xifrades.

## Com es protegeixen les dades

- Tot es xifra al navegador amb AES-256-GCM abans de pujar-ho. GitHub només guarda contingut il·legible.
- La clau de les dades és aleatòria. Cada usuari en té una còpia xifrada amb la seva contrasenya (PBKDF2-SHA-256, un milió de voltes).
- Per entrar cal un dispositiu connectat (que té el token del repositori privat) **i** un usuari i contrasenya.
- Les contrasenyes poden ser curtes (mínim 4 caràcters). Com més curtes, més depèn la seguretat que ningú més tingui accés al repositori de dades ni a un dispositiu connectat.
- La sessió es tanca en tancar la pestanya o al cap d'una hora sense fer res.

El que convé saber:

- Si es perden totes les contrasenyes, les dades no es poden recuperar. Fes còpies de seguretat des d'«El meu compte».
- Tots els usuaris poden veure i modificar totes les dades.
- Si es perd un dispositiu o un usuari deixa de tenir accés, esborra el token a GitHub i crea'n un de nou. És l'única manera de tallar-li l'accés del tot.
- L'historial del repositori de dades conserva les versions anteriors, també xifrades.

## Configuració inicial

La mateixa web guia els passos a «Configurar per primera vegada»:

1. Crear un repositori **privat** i buit per a les dades.
2. Crear un *fine-grained personal access token* només per a aquest repositori, amb el permís *Contents: Read and write*.
3. Enganxar el token, crear el primer usuari i importar la `database.db` de la versió anterior.

Per afegir un mòbil o una tauleta: «El meu compte» > «Mostrar el codi QR».

## Fitxers

| Fitxer | Què fa |
| --- | --- |
| `js/principal.js` | Arrencada, navegació, botons i formularis |
| `js/pantalles/` | L'HTML de cada pantalla |
| `js/consultes.js` | Llistes, filtres i totals |
| `js/cofre.js` | Xifratge i usuaris |
| `js/github.js`, `js/magatzem.js` | Llegir i guardar al repositori privat |
| `js/sqlite.js`, `js/importacio.js` | Importar la base de dades antiga i còpies de seguretat |
| `js/excel.js`, `js/xlsx.js` | Els Excel |

Per provar-la a l'ordinador cal un servidor local, per exemple `python -m http.server 8000`, i obrir <http://localhost:8000>.

Inclou [fflate](https://github.com/101arrowz/fflate) i [uqr](https://github.com/unjs/uqr) (llicència MIT) i la lletra [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL OFL).
