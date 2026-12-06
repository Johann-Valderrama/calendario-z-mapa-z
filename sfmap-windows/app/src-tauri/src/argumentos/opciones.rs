
pub struct Opcion {
    pub nombre: &'static str,
    pub obligatorios: usize,
    pub opcionales: usize,
    pub uso: &'static str,
}

const fn op(nombre: &'static str, obligatorios: usize, opcionales: usize, uso: &'static str) -> Opcion {
    Opcion { nombre, obligatorios, opcionales, uso }
}

pub const OPCIONES: &[Opcion] = &[
    op("--local-dir", 1, 0, "--local-dir <carpeta>"),
    op("--local", 0, 0, "--local"),
    op("--tema", 1, 0, "--tema claro|oscuro"),
    op("--lateral", 0, 0, "--lateral"),
    op("--centrar", 1, 0, "--centrar <idElemento>"),
    op("--vista", 1, 0, "--vista mes|semana|cuatro|dia"),
    op("--ventana", 1, 0, "--ventana semana|mes|trimestre"),
    op("--portable-import", 1, 0, "--portable-import <archivo.sfmap>"),
    op("--portable-export", 2, 0, "--portable-export <id> <salida.sfmap> [--template]"),
    op("--template", 0, 0, "--template"),
    op("--sin-guardar", 0, 0, "--sin-guardar"),
    op("--escena", 1, 0, "--escena <nombre>"),
    op("--medir", 1, 0, "--medir <id> [--zoom <z>]"),
    op("--zoom", 1, 0, "--zoom <z>"),
    op("--foto", 2, 0, "--foto <id> <salida.png>"),
    op("--export", 2, 0, "--export <id> <salida.png> [--escala N] [--tema claro|oscuro] [--marco x,y,w,h]"),
    op("--escala", 1, 0, "--escala <n>"),
    op("--marco", 1, 0, "--marco x,y,w,h"),
    op("--hoja-doc", 1, 1, "--hoja-doc <ruta> [salida.png]"),
    op("--cromo", 0, 1, "--cromo [salida.png]"),
    op("--banco", 0, 1, "--banco [carpeta]"),
    op("--fixture", 1, 0, "--fixture <archivo>"),
    op("--solo", 1, 0, "--solo <caso>"),
    op("--hoja", 1, 0, "--hoja <motores>"),
    op("--ab", 1, 0, "--ab <par>"),
    op("--semilla", 1, 0, "--semilla <n>"),
    op("--iconos", 0, 1, "--iconos [salida.png]"),
    op("--piel", 1, 0, "--piel <nombre>"),
    op("--barra-panel", 0, 0, "--barra-panel"),
    op("--centro-de-mando", 0, 0, "--centro-de-mando"),
    op("--sonda-dia", 0, 0, "--sonda-dia"),
    op("--google-base", 1, 0, "--google-base <http://127.0.0.1:puerto> (solo pruebas)"),
    op("--todoist-base", 1, 0, "--todoist-base <http://127.0.0.1:puerto> (solo pruebas)"),
];

pub fn buscar(nombre: &str) -> Option<&'static Opcion> {
    OPCIONES.iter().find(|o| o.nombre == nombre)
}

fn es_valor_opcional(a: &str) -> bool {
    !a.starts_with('-')
}

pub fn valores_de(args: &[String], i: usize, o: &Opcion) -> usize {
    let tras = args.get(i + 1..).unwrap_or(&[]);
    let hay = tras.len().min(o.obligatorios);
    if hay < o.obligatorios {
        return hay;
    }
    let opc = tras[hay..].iter().take(o.opcionales).take_while(|a| es_valor_opcional(a)).count();
    hay + opc
}

pub fn primer_desconocido(args: &[String]) -> Option<&str> {
    let mut i = 1;
    while i < args.len() {
        let a = args[i].as_str();
        if a.starts_with("--") && a.len() > 2 {
            match buscar(a) {
                Some(o) => i += valores_de(args, i, o),
                None => return Some(a),
            }
        }
        i += 1;
    }
    None
}

fn distancia(a: &str, b: &str) -> usize {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let mut fila: Vec<usize> = (0..=b.len()).collect();
    for i in 1..=a.len() {
        let mut diagonal = fila[0];
        fila[0] = i;
        for j in 1..=b.len() {
            let arriba = fila[j];
            fila[j] = (fila[j] + 1).min(fila[j - 1] + 1).min(diagonal + usize::from(a[i - 1] != b[j - 1]));
            diagonal = arriba;
        }
    }
    fila[b.len()]
}

pub fn mas_cercana(token: &str) -> Option<&'static str> {
    let escrito = token.split('=').next().unwrap_or(token).trim_start_matches("--");
    let (mejor, d) = OPCIONES
        .iter()
        .map(|o| (o.nombre, distancia(escrito, o.nombre.trim_start_matches("--"))))
        .min_by_key(|&(_, d)| d)?;
    (d <= 3.min((escrito.chars().count() / 3).max(1))).then_some(mejor)
}

pub fn mensaje(token: &str) -> String {
    let sugerencia = match mas_cercana(token) {
        Some(n) => format!(" ¿Quisiste decir `{n}`?"),
        None => String::new(),
    };
    let validos: Vec<&str> = OPCIONES.iter().map(|o| o.uso).collect();
    format!("sfmap: argumento desconocido `{token}`.{sugerencia}\nArgumentos válidos:\n  {}", validos.join("\n  "))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
    }

    #[test]
    fn cada_opcion_del_original_es_conocida() {
        for n in [
            "--local-dir", "--local", "--tema", "--lateral", "--centrar", "--vista", "--ventana", "--portable-import", "--portable-export",
            "--template", "--sin-guardar", "--escena", "--medir", "--zoom", "--foto", "--export", "--escala", "--marco", "--hoja-doc",
            "--cromo", "--banco", "--fixture", "--solo", "--hoja", "--ab", "--semilla", "--iconos", "--piel", "--barra-panel",
            "--centro-de-mando", "--sonda-dia",
        ] {
            assert!(buscar(n).is_some(), "{n}");
        }
        assert!(buscar("--google-base").is_some() && buscar("--todoist-base").is_some());
        assert_eq!(OPCIONES.len(), 33);
    }

    #[test]
    fn sin_opciones_o_solo_conocidas_no_hay_desconocido() {
        assert_eq!(primer_desconocido(&a(&[])), None);
        assert_eq!(primer_desconocido(&a(&["--lateral", "--tema", "claro", "--centrar", "abc"])), None);
        assert_eq!(primer_desconocido(&a(&["--portable-export", "id", "s.sfmap", "--template"])), None);
    }

    #[test]
    fn un_valor_que_parece_opcion_no_es_un_argumento_desconocido() {
        assert_eq!(primer_desconocido(&a(&["--tema", "--lateral"])), None);
        assert_eq!(primer_desconocido(&a(&["--local-dir", "--rara"])), None);
    }

    #[test]
    fn un_valor_opcional_solo_se_toma_si_no_parece_otra_opcion() {
        assert_eq!(primer_desconocido(&a(&["--cromo", "salida.png", "--lateral"])), None);
        assert_eq!(primer_desconocido(&a(&["--cromo", "--lateral"])), None);
        assert_eq!(primer_desconocido(&a(&["--cromo", "--lateal"])), Some("--lateal"));
        assert_eq!(valores_de(&a(&["--hoja-doc", "doc.md", "s.png"]), 1, buscar("--hoja-doc").unwrap()), 2);
        assert_eq!(valores_de(&a(&["--hoja-doc", "doc.md", "--x"]), 1, buscar("--hoja-doc").unwrap()), 1);
        assert_eq!(valores_de(&a(&["--hoja-doc"]), 1, buscar("--hoja-doc").unwrap()), 0);
    }

    #[test]
    fn los_argumentos_sueltos_y_de_un_guion_no_se_rechazan() {
        assert_eq!(primer_desconocido(&a(&["5f2c1a3e-9b7d-4c1e-8a55-0123456789ab", "C:\\a\\b.sfmap", "-psn_0_12345", "-x", "--"])), None);
    }

    #[test]
    fn el_primer_desconocido_es_el_que_se_nombra() {
        assert_eq!(primer_desconocido(&a(&["--lateral", "--lateal", "--otro"])), Some("--lateal"));
        assert_eq!(primer_desconocido(&a(&["--tema=claro"])), Some("--tema=claro"));
    }

    #[test]
    fn nombra_el_valido_mas_cercano() {
        assert_eq!(mas_cercana("--lateal"), Some("--lateral"));
        assert_eq!(mas_cercana("--cetrar"), Some("--centrar"));
        assert_eq!(mas_cercana("--centar"), Some("--centrar"));
        assert_eq!(mas_cercana("--tem"), Some("--tema"));
        assert_eq!(mas_cercana("--tema=claro"), Some("--tema"));
        assert_eq!(mas_cercana("--portable-imprt"), Some("--portable-import"));
        assert_eq!(mas_cercana("--vistas"), Some("--vista"));
    }

    #[test]
    fn lo_que_no_se_parece_a_nada_no_inventa_sugerencia() {
        assert_eq!(mas_cercana("--zzzzzzzz"), None);
        assert_eq!(mas_cercana("--ayuda-por-favor"), None);
    }

    #[test]
    fn el_mensaje_nombra_el_argumento_la_sugerencia_y_los_validos() {
        let m = mensaje("--lateal");
        assert!(m.contains("`--lateal`"));
        assert!(m.contains("¿Quisiste decir `--lateral`?"));
        assert!(m.contains("--centrar <idElemento>"));
        assert!(!mensaje("--zzzzzzzz").contains("Quisiste"));
    }
}
