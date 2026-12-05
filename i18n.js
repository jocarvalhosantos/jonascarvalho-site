/* ==========================================================================
   Idioma automático
   O script no <head> escolhe o idioma pelo navegador/sistema (window.JC_LANG):
   pt, en, es, fr, de ou it; qualquer outro idioma cai em inglês. ?lang=xx força
   um idioma (útil para testar).

   O HTML é escrito em português e cada texto traduzível carrega o inglês em
   data-en (e data-en-label para aria-label). Espanhol, francês, alemão e
   italiano vêm de lang/<idioma>.js, um dicionário cuja chave é o texto em
   inglês. Texto sem tradução no dicionário aparece em inglês.
   ========================================================================== */
(function () {
  const lang = window.JC_LANG || "pt";
  const extra = lang !== "pt" && lang !== "en";
  const norm = (s) => String(s).replace(/\s+/g, " ").trim();
  let dict = null;

  // t("texto em português", "text in English")
  const t = (pt, en) => {
    if (lang === "pt") return pt;
    if (en == null) return pt;
    if (lang === "en" || !dict) return en;
    const hit = dict[norm(en)];
    return hit == null ? en : hit;
  };

  const applyDom = () => {
    if (lang === "pt") return;
    document.querySelectorAll("[data-en]").forEach((el) => {
      el.innerHTML = t(null, el.dataset.en);
    });
    document.querySelectorAll("[data-en-label]").forEach((el) => {
      el.setAttribute("aria-label", t(null, el.dataset.enLabel));
    });
    // Fora do português, currículo e PDF em inglês
    document
      .querySelectorAll('a[href="Jonas-Carvalho-CV.pdf"]:not([data-fixed])')
      .forEach((a) => {
        a.href = "Jonas-Carvalho-Resume-EN.pdf";
        if (a.hasAttribute("download")) a.setAttribute("download", "Jonas-Carvalho-Resume-EN.pdf");
      });
    document.querySelectorAll('a[href="curriculo.html"]').forEach((a) => {
      a.href = "curriculo-en.html";
    });
  };

  const queue = [];
  let ready = false;
  const finish = () => {
    if (ready) return;
    ready = true;
    applyDom();
    document.documentElement.classList.remove("i18n-wait");
    queue.splice(0).forEach((cb) => cb());
    document.dispatchEvent(new CustomEvent("jc:lang", { detail: { lang } }));
  };

  window.JC_I18N = {
    lang,
    t,
    whenReady: (cb) => (ready ? cb() : queue.push(cb))
  };

  const start = () => {
    if (!extra) return finish();
    if (window.JC_DICT) {
      dict = window.JC_DICT;
      return finish();
    }
    document.addEventListener(
      "jc:dict",
      () => {
        dict = window.JC_DICT;
        finish();
      },
      { once: true }
    );
    // Se o dicionário não chegar, a página segue em inglês
    setTimeout(finish, 2500);
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
