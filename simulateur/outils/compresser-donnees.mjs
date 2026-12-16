// Compression sans perte des géométries embarquées (gzip, puis base64).
// Usage : node outils/compresser-donnees.mjs
// - src/donnees/a400m_geometrie.txt      -> src/donnees/a400m_geometrie.gz.txt
// - src/donnees/maquette_c130.json, maquette_c160.json : champ b64 remplacé par sa version gzip (drapeau gz: 1)
import fs from "node:fs";
import zlib from "node:zlib";

const dossier = new URL("../src/donnees/", import.meta.url);
const gz = (b64) => zlib.gzipSync(Buffer.from(b64, "base64"), { level: 9 }).toString("base64");

const a400m = new URL("a400m_geometrie.txt", dossier);
if (fs.existsSync(a400m)) {
  fs.writeFileSync(new URL("a400m_geometrie.gz.txt", dossier), gz(fs.readFileSync(a400m, "utf8").trim()));
  fs.unlinkSync(a400m);
  console.log("A400M compressé");
}
for (const nom of ["maquette_c130.json", "maquette_c160.json"]) {
  const f = new URL(nom, dossier);
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  if (d.gz) continue;
  d.b64 = gz(d.b64);
  d.gz = 1;
  fs.writeFileSync(f, JSON.stringify(d));
  console.log(nom, "compressé");
}
