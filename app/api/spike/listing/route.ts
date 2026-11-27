import { NextResponse } from "next/server";

// TEST STAND-IN for an ImmoScout24 exposé, so the extension can be tried without the site's bot check.
// Query: ?staged=1 (AI-staging wording), ?student=1 (student housing), ?furnished=0, ?photos=0,
// ?csp=none-frames (restrictive CSP), ?surcharge=1 (states a surcharge).
export const dynamic = "force-dynamic";

const IMG = (path: string) => `https://cdn.idealo.com/folder/Product/${path}`;
const PHOTOS = [
  IMG("213934/1/213934130/s1_produktbild_mobil/homcom-3-sitzer-boneless-sofa-chenille-optik-grau-248cm-83b-861v01gy.jpg"),
  IMG("214061/9/214061922/s1_produktbild_mobil/mcw-mcw-p20-sofa-garnitur-3-sitzer-cord-370g-m2-liegeflaeche-links-hellgrau-100312.jpg"),
];

export function GET(req: Request) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const furnished = q.get("furnished") !== "0";
  const staged = q.get("staged") === "1";
  const student = q.get("student") === "1";
  const surcharge = q.get("surcharge") === "1";
  const photos = q.get("photos") === "0" ? [] : PHOTOS;
  const csp = q.get("csp") === "none-frames" ? "frame-src 'none'; img-src * data:" : undefined;

  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Test-Exposé</title></head>
<body style="font-family:system-ui;max-width:760px;margin:24px auto">
<main>
<h1>${furnished ? "Möblierte" : "Helle"} 1-Zimmer-Wohnung in Berlin-Neukölln</h1>
<p>Objekt: 1-Zimmer-Wohnung, 40 m², 1.250 € Kaltmiete. Lage: Neukölln, Berlin.${surcharge ? " Davon 380 € Möblierungszuschlag monatlich." : ""}</p>
<p>${furnished ? "Die Wohnung wird möbliert vermietet: graues 3-Sitzer-Sofa aus Stoff, Doppelbett 140x200 mit Matratze, Kleiderschrank, Esstisch mit 2 Stühlen, Kühl-Gefrierkombination, Waschmaschine. Einbauküche mit Herd und Spüle." : "Die Wohnung wird leer vermietet. Einbauküche vorhanden."}</p>
${student ? "<p>Ideal für Studierende: Studentenapartment, Mietdauer ein Semester, Verlängerung möglich. Befristet bis 31.03.2027.</p>" : "<p>Unbefristeter Mietvertrag.</p>"}
${staged ? '<p><small>Hinweis: Die Fotos wurden mit künstlicher Intelligenz bearbeitet (virtuell möbliert).</small></p>' : ""}
<div class="gallery">${photos.map((p, i) => `<img alt="Wohnzimmer ${i + 1}" width="600" height="400" style="width:600px;height:400px;object-fit:cover" src="${p}">`).join("")}</div>
<nav>Impressum Datenschutz Cookie-Einstellungen</nav>
</main>
</body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", ...(csp ? { "content-security-policy": csp } : {}) } });
}
