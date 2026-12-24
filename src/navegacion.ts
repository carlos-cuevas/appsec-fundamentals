function iniciarMenu() {
  const barra = document.querySelector<HTMLElement>(".barra-lateral");
  const boton = barra?.querySelector<HTMLButtonElement>(".boton-menu");
  const navegacion = barra?.querySelector<HTMLElement>(".navegacion-principal");
  if (!barra || !boton || !navegacion) {
    throw new Error("Faltan elementos del menú de navegación.");
  }

  const mostrarMenu = (abierto: boolean) => {
    boton.setAttribute("aria-expanded", String(abierto));
  };

  boton.addEventListener("click", () => {
    mostrarMenu(boton.getAttribute("aria-expanded") === "false");
  });
  navegacion.addEventListener("click", evento => {
    if (evento.target instanceof Element && evento.target.closest("a")) {
      mostrarMenu(false);
    }
  });
  barra.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && boton.getAttribute("aria-expanded") === "true") {
      mostrarMenu(false);
      boton.focus();
    }
  });
  boton.hidden = false;
}

const destinosAnteriores = new Map([
  ["#owasp-top-10", "top10-web.html"],
  ["#metodologia-pruebas-web", "metodologia.html#metodologia-pruebas-web"],
  ["#calculadora-riesgo", "calculadora.html#calculadora-riesgo"],
]);

function abrirEnlaceAnterior() {
  const destino = destinosAnteriores.get(window.location.hash);
  if (destino) {
    window.location.replace(destino);
  }
}

function enlazarHallazgos() {
  if (location.protocol !== "file:") return;
  for (const enlace of document.querySelectorAll<HTMLAnchorElement>('a[href^="hallazgos.html"]')) {
    enlace.href = "http://127.0.0.1:3100/hallazgos.html" + enlace.search;
  }
  for (const formulario of document.querySelectorAll<HTMLFormElement>('form[action="hallazgos.html"]')) {
    formulario.action = "http://127.0.0.1:3100/hallazgos.html";
  }
}

iniciarMenu();
enlazarHallazgos();
if (document.body.dataset.pagina === "index") {
  abrirEnlaceAnterior();
  window.addEventListener("hashchange", abrirEnlaceAnterior);
}
