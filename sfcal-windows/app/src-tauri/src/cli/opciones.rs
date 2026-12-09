
pub const CODIGO_SALIDA: i32 = 2;

pub struct Opcion {
    pub nombre: &'static str,
    pub obligatorios: usize,
    pub uso: &'static str,
}

const fn op(nombre: &'static str, obligatorios: usize, uso: &'static str) -> Opcion {
    Opcion { nombre, obligatorios, uso }
}

pub const OPCIONES: &[Opcion] = &[
    op("--version", 0, "--version"),
    op("--sync-once", 0, "--sync-once"),
    op("--snapshot", 2, "--snapshot <vista> <archivo.png> [--light]"),
    op("--light", 0, "--light"),
    op("--roundtrip", 1, "--roundtrip <idCalendario>"),
    op("--local-dir", 1, "--local-dir <carpeta>"),
    op("--ahora", 1, "--ahora <fecha-hora ISO>"),
    op("--nombre-inicio", 1, "--nombre-inicio <nombre>"),
    op("--google-base", 1, "--google-base <url local>"),
    op("--todoist-base", 1, "--todoist-base <url local>"),
    op("--descargas", 1, "--descargas <carpeta>"),
    op("--navegador-prueba", 1, "--navegador-prueba <archivo>"),
    op("--mcp", 0, "--mcp"),
    op("--taller", 0, "--taller"),
];

pub fn buscar(nombre: &str) -> Option<&'static Opcion> {
    OPCIONES.iter().find(|o| o.nombre == nombre)
}

pub fn primer_desconocido(args: &[String]) -> Option<&str> {
    let mut i = 1;
    while i < args.len() {
        let a = args[i].as_str();
        if a.starts_with("--") && a.len() > 2 {
            match buscar(a) {
                Some(o) if o.nombre == "--light" && !args.iter().any(|x| x == "--snapshot") => return Some(a),
                Some(o) => i += args.get(i + 1..).unwrap_or(&[]).len().min(o.obligatorios),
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
    let sugerencia = match mas_cercana(token).filter(|&n| n != token) {
        Some(n) => format!(" ¿Quisiste decir `{n}`?"),
        None => String::new(),
    };
    let validos: Vec<&str> = OPCIONES.iter().map(|o| o.uso).collect();
    format!("sfcal: argumento desconocido `{token}`.{sugerencia}\nArgumentos válidos:\n  {}", validos.join("\n  "))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfcal.exe").chain(v.iter().copied()).map(String::from).collect()
    }

    #[test]
    fn cada_argumento_valido_es_conocido_y_no_se_rechaza() {
        let casos: [&[&str]; 14] = [
            &["--version"],
            &["--sync-once"],
            &["--snapshot", "week", "s.png", "--light"],
            &["--light", "--snapshot", "week", "s.png"],
            &["--roundtrip", "cal-1"],
            &["--local-dir", "C:\\datos"],
            &["--ahora", "2026-12-09T10:30:00-05:00"],
            &["--nombre-inicio", "sfcal-prueba"],
            &["--google-base", "http://127.0.0.1:9/"],
            &["--todoist-base", "http://127.0.0.1:9/api/v1/"],
            &["--descargas", "C:\\d"],
            &["--navegador-prueba", "u.txt"],
            &["--mcp", "--local-dir", "C:\\datos"],
            &["--taller", "--local-dir", "C:\\datos"],
        ];
        for c in casos {
            assert_eq!(primer_desconocido(&a(c)), None, "{c:?}");
        }
        assert_eq!(OPCIONES.len(), 14);
        for n in ["--version", "--sync-once", "--snapshot", "--light", "--roundtrip", "--local-dir", "--ahora", "--nombre-inicio", "--google-base", "--todoist-base", "--descargas", "--navegador-prueba", "--mcp", "--taller"] {
            assert!(buscar(n).is_some(), "{n}");
        }
    }

    #[test]
    fn los_incompletos_siguen_siendo_validos() {
        assert_eq!(primer_desconocido(&a(&["--snapshot", "week"])), None);
        assert_eq!(primer_desconocido(&a(&["--roundtrip"])), None);
    }

    #[test]
    fn light_sin_snapshot_es_desconocido_y_no_sugiere_a_si_mismo() {
        assert_eq!(primer_desconocido(&a(&["--light"])), Some("--light"));
        assert_eq!(primer_desconocido(&a(&["--sync-once", "--light"])), Some("--light"));
        assert!(!mensaje("--light").contains("Quisiste"));
        assert!(mensaje("--light").starts_with("sfcal: argumento desconocido `--light`.\nArgumentos válidos:"));
    }

    #[test]
    fn un_valor_que_parece_opcion_no_es_un_argumento_desconocido() {
        assert_eq!(primer_desconocido(&a(&["--local-dir", "--rara"])), None);
        assert_eq!(primer_desconocido(&a(&["--snapshot", "--x", "--y"])), None);
    }

    #[test]
    fn los_argumentos_sueltos_y_de_un_guion_no_se_rechazan() {
        assert_eq!(primer_desconocido(&a(&["C:\\a\\b", "-psn_0_12345", "-x", "--"])), None);
    }

    #[test]
    fn el_primer_desconocido_es_el_que_se_nombra() {
        assert_eq!(primer_desconocido(&a(&["--sync-once", "--sync-onse", "--otro"])), Some("--sync-onse"));
        assert_eq!(primer_desconocido(&a(&["--ahora=2026-12-09"])), Some("--ahora=2026-12-09"));
    }

    #[test]
    fn nombra_el_valido_mas_cercano() {
        assert_eq!(mas_cercana("--sync-onse"), Some("--sync-once"));
        assert_eq!(mas_cercana("--snapshoot"), Some("--snapshot"));
        assert_eq!(mas_cercana("--versio"), Some("--version"));
        assert_eq!(mas_cercana("--ahora=2026-12-09"), Some("--ahora"));
        assert_eq!(mas_cercana("--roundtrp"), Some("--roundtrip"));
    }

    #[test]
    fn lo_que_no_se_parece_a_nada_no_inventa_sugerencia() {
        assert_eq!(mas_cercana("--zzzzzzzz"), None);
        assert!(!mensaje("--zzzzzzzz").contains("Quisiste"));
    }

    #[test]
    fn el_mensaje_es_el_de_sfmap_con_la_lista_de_sfcal_y_sale_con_2() {
        let validos = OPCIONES.iter().map(|o| o.uso).collect::<Vec<_>>().join("\n  ");
        assert_eq!(
            mensaje("--sync-onse"),
            format!("sfcal: argumento desconocido `--sync-onse`. ¿Quisiste decir `--sync-once`?\nArgumentos válidos:\n  {validos}")
        );
        assert_eq!(CODIGO_SALIDA, 2);
    }
}
