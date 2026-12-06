export const CLASE_ESCALADA = "sf-escala-ui";
export const VARIABLE_ESCALA = "--sf-escala-ui";

const E = `var(${VARIABLE_ESCALA})`;
const R = `.${CLASE_ESCALADA}`;

const CSS = `
${R} [data-testid="rail"]{top:calc(52px*${E} + 8px)!important;transform:scale(${E});transform-origin:0 0}
${R} [data-testid="rail-desplegable"]{transform:scale(${E});transform-origin:0 0}
${R} [data-testid="lateral"]{top:calc(52px*${E})!important;bottom:auto!important;height:calc((100% - 52px*${E})/${E})!important;transform:scale(${E});transform-origin:0 0}
${R} [data-testid="header"]{height:calc(52px*${E})!important}
${R} [data-testid="header-contenido"]{bottom:auto!important;height:52px;max-width:calc((100% - 120px)/${E})!important;transform:scale(${E});transform-origin:0 0}
${R} [data-testid="estado"]{transform:scale(${E});transform-origin:100% 100%}
${R} .sfm-placa{transform:scale(${E});transform-origin:0 100%}
${R} [data-testid="ajustes-engrane"],${R} [data-testid="menu-app-boton"]{top:calc(26px*${E} - 15px)!important;transform-origin:100% 50%}
${R} [data-testid="ajustes-engrane"]{transform:scale(${E})}
${R} [data-testid="menu-app-boton"]{transform:translateX(calc(-30px*(${E} - 1))) scale(${E})}
`;

export function instalarEstilosEscala(): void {
  if (document.getElementById("sfz-css")) return;
  const s = document.createElement("style");
  s.id = "sfz-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}
