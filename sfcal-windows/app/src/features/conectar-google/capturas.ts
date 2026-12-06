import c01 from "../../../../docs/login-capturas/01-llave-tipo-de-app.png";
import c02 from "../../../../docs/login-capturas/02-llave-escritorio-aceptar-continuar.png";
import c03 from "../../../../docs/login-capturas/03-calendario-siguiente.png";
import c04 from "../../../../docs/login-capturas/04-calendario-habilitar.png";
import c05 from "../../../../docs/login-capturas/05-calendario-listo.png";
import c06 from "../../../../docs/login-capturas/06-permiso-elegir-cuenta.png";
import c07 from "../../../../docs/login-capturas/07-permiso-continuar.png";

export interface Captura { src: string; alt: string }

export const CAPTURAS = {
  llave: [
    { src: c01, alt: "Google Cloud, modo personal: 1, el campo Tipo de aplicación" },
    { src: c02, alt: "1, App de escritorio; 2, la casilla Acepto la Política; 3, el botón Continuar" },
  ],
  calendario: [
    { src: c03, alt: "Habilitar la API de Google Calendar: 1, el botón Siguiente" },
    { src: c04, alt: "1, el botón Habilitar" },
    { src: c05, alt: "1, la confirmación de que quedó habilitada" },
  ],
  permiso: [
    { src: c06, alt: "Inicio de sesión de Google: 1, tu cuenta" },
    { src: c07, alt: "personal-mode-app pide permiso: 1, el botón Continuar" },
  ],
} satisfies Record<string, Captura[]>;
