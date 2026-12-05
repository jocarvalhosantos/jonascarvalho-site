#!/usr/bin/env node
/*
 * Lista os textos traduzíveis do site e confere os dicionários em lang/.
 *
 *   node scripts/i18n-check.js          mostra o que falta em cada idioma
 *   node scripts/i18n-check.js --keys   imprime todas as chaves (texto em inglês)
 *
 * A chave de cada tradução é o texto em inglês: data-en / data-en-label no
 * HTML, o bloco .en de cada projeto em script.js e os pares t("pt", "en").
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const norm = (s) => String(s).replace(/\s+/g, " ").trim();

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const keys = new Set();
const add = (s) => {
  if (s != null && norm(s)) keys.add(norm(s));
};

// 1) HTML
for (const file of ["index.html", "certificacoes.html"]) {
  const html = read(file);
  for (const m of html.matchAll(/\sdata-en(?:-label)?="([^"]*)"/g)) add(decode(m[1]));
  for (const m of html.matchAll(/dataset\.en = '([^']*)'/g)) add(m[1]);
}

// 2) Pares t("pt", "en") nos scripts
const jsSources = [read("script.js"), read("certificacoes.html")];
for (const src of jsSources) {
  for (const m of src.matchAll(/\bt\(\s*(["'])(?:\\.|(?!\1).)*\1\s*,\s*(["'])((?:\\.|(?!\2).)*)\2\s*\)/g)) add(m[3]);
}

// 3) Projetos (script.js)
const sandbox = {
  window: {},
  document: { addEventListener() {}, querySelectorAll: () => [] },
  localStorage: { getItem() {}, setItem() {} }
};
vm.createContext(sandbox);
vm.runInContext(read("script.js") + "\n;this.__cases = CASE_BLUEPRINTS; this.__stack = STACK_EN;", sandbox);
const walk = (v) => {
  if (typeof v === "string") return add(v);
  if (Array.isArray(v)) return v.forEach(walk);
  if (v && typeof v === "object")
    Object.entries(v).forEach(([k, x]) => {
      if (k !== "step") walk(x);
    });
};
Object.values(sandbox.__cases).forEach((c) => walk(c.en));
Object.values(sandbox.__stack).forEach(add);

// 4) Documentos e filtros da página de certificações
const cert = read("certificacoes.html");
const docsSrc = cert.slice(cert.indexOf("const CERT_DOCS = ") + 18, cert.indexOf("];", cert.indexOf("const CERT_DOCS = ")) + 1);
for (const d of vm.runInNewContext("(" + docsSrc + ")")) {
  add(d.conferEn);
  d.metaEn.forEach(add);
  d.syllabusEn.forEach(add);
}
const flSrc = cert.match(/const filterLabels = (\{[\s\S]*?\});/)[1];
vm.runInNewContext("(" + flSrc + ")").en.forEach(add);

const all = [...keys];

if (process.argv.includes("--keys")) {
  all.forEach((k, i) => console.log(`${i + 1}|${k}`));
  process.exit(0);
}

// Confere cada dicionário
let missingTotal = 0;
for (const file of fs.readdirSync(path.join(root, "lang")).filter((f) => f.endsWith(".js"))) {
  const ctx = { window: {}, document: { dispatchEvent() {} }, Event: function () {} };
  vm.runInNewContext(read(path.join("lang", file)), ctx);
  const dict = ctx.window.JC_DICT || {};
  const missing = all.filter((k) => dict[k] == null);
  const unused = Object.keys(dict).filter((k) => !keys.has(k));
  missingTotal += missing.length;
  console.log(`${file}: ${all.length - missing.length}/${all.length} traduzidos, ${unused.length} sem uso`);
  missing.forEach((k) => console.log(`  falta: ${k}`));
}
process.exit(missingTotal ? 1 : 0);
