const PROPIOS: &[&str] = &["piel", "barra-panel", "centro-de-mando", "sonda-dia", "export", "foto", "hoja-doc", "cromo", "banco", "iconos"];

fn posicion(args: &[String], opcion: &str) -> Option<usize> {
    args.iter().skip(1).position(|a| a == opcion).map(|i| i + 1)
}

pub fn modo_elegido(args: &[String]) -> Option<&'static str> {
    let hay = |o: &str| posicion(args, o).is_some();
    let valor = |o: &str| posicion(args, o).and_then(|i| args.get(i + 1));
    if valor("--medir").is_some() {
        return Some("medir");
    }
    if valor("--piel").is_some() {
        return Some("piel");
    }
    if hay("--barra-panel") {
        return Some("barra-panel");
    }
    if hay("--centro-de-mando") {
        return Some("centro-de-mando");
    }
    if hay("--sonda-dia") {
        return Some("sonda-dia");
    }
    if valor("--portable-import").is_some() || posicion(args, "--portable-export").is_some_and(|i| i + 2 < args.len()) {
        return None;
    }
    if posicion(args, "--export").is_some_and(|i| i + 2 < args.len()) {
        return Some("export");
    }
    if posicion(args, "--foto").is_some_and(|i| i + 2 < args.len()) {
        return Some("foto");
    }
    if valor("--hoja-doc").is_some() {
        return Some("hoja-doc");
    }
    ["cromo", "banco", "iconos"].into_iter().find(|m| hay(&format!("--{m}")))
}

pub fn es_utileria(args: &[String]) -> bool {
    modo_elegido(args).is_some_and(|m| PROPIOS.contains(&m))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
    }

    #[test]
    fn cada_modo_propio_se_reconoce() {
        for (args, modo) in [
            (vec!["--iconos"], "iconos"),
            (vec!["--iconos", "i.png"], "iconos"),
            (vec!["--cromo"], "cromo"),
            (vec!["--banco", "carpeta", "--escala", "3"], "banco"),
            (vec!["--hoja-doc", "README.md", "d.png"], "hoja-doc"),
            (vec!["--foto", "id", "f.png"], "foto"),
            (vec!["--export", "id", "e.png", "--escala", "3"], "export"),
            (vec!["--piel", "muestra"], "piel"),
            (vec!["--barra-panel"], "barra-panel"),
            (vec!["--centro-de-mando"], "centro-de-mando"),
            (vec!["--sonda-dia"], "sonda-dia"),
        ] {
            assert_eq!(modo_elegido(&a(&args)), Some(modo), "{args:?}");
            assert!(es_utileria(&a(&args)), "{args:?}");
        }
    }

    #[test]
    fn sin_modo_o_incompleto_la_ventana_se_queda() {
        assert!(!es_utileria(&a(&[])));
        assert!(!es_utileria(&a(&["--lateral", "--tema", "oscuro"])));
        assert!(!es_utileria(&a(&["--foto", "id"])));
        assert!(!es_utileria(&a(&["--export", "id"])));
        assert!(!es_utileria(&a(&["--piel"])));
        assert!(!es_utileria(&a(&["--hoja-doc"])));
    }

    #[test]
    fn medir_lo_corre_la_ventana_viva_y_gana_a_la_sonda_del_dia() {
        assert_eq!(modo_elegido(&a(&["--medir", "id"])), Some("medir"));
        assert!(!es_utileria(&a(&["--medir", "id", "--iconos"])));
        assert!(!es_utileria(&a(&["--medir", "id", "--sonda-dia"])));
        assert!(es_utileria(&a(&["--sonda-dia", "--iconos"])));
        assert_eq!(modo_elegido(&a(&["--sonda-dia", "--iconos"])), Some("sonda-dia"));
    }

    #[test]
    fn la_precedencia_es_la_del_original() {
        assert_eq!(modo_elegido(&a(&["--iconos", "--cromo"])), Some("cromo"));
        assert_eq!(modo_elegido(&a(&["--cromo", "--banco"])), Some("cromo"));
        assert_eq!(modo_elegido(&a(&["--banco", "--iconos"])), Some("banco"));
        assert_eq!(modo_elegido(&a(&["--iconos", "--piel", "p"])), Some("piel"));
        assert_eq!(modo_elegido(&a(&["--foto", "i", "f.png", "--export", "i", "e.png"])), Some("export"));
    }

    #[test]
    fn el_modo_portatil_gana_a_los_de_despues_pero_no_a_los_de_antes() {
        assert!(!es_utileria(&a(&["--portable-import", "x.sfmap", "--iconos"])));
        assert!(!es_utileria(&a(&["--portable-export", "id", "s.sfmap", "--cromo"])));
        assert!(es_utileria(&a(&["--portable-import", "x.sfmap", "--piel", "p"])));
    }
}
