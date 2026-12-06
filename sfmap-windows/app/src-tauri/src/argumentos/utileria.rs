use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Utileria {
    pub modo: &'static str,
    pub valores: BTreeMap<&'static str, String>,
}

fn posicion(args: &[String], opcion: &str) -> Option<usize> {
    args.iter().skip(1).position(|a| a == opcion).map(|i| i + 1)
}

fn valor<'a>(args: &'a [String], opcion: &str) -> Option<&'a str> {
    args.get(posicion(args, opcion)? + 1).map(String::as_str)
}

fn opcional<'a>(args: &'a [String], opcion: &str, orden: usize) -> Option<&'a str> {
    args.get(posicion(args, opcion)? + orden).map(String::as_str).filter(|v| !v.starts_with('-'))
}

fn modo(modo: &'static str, valores: &[(&'static str, Option<String>)]) -> Utileria {
    Utileria { modo, valores: valores.iter().filter_map(|(k, v)| v.clone().map(|v| (*k, v))).collect() }
}

fn con(v: Option<&str>) -> Option<String> {
    v.map(String::from)
}

fn marco(args: &[String]) -> Option<String> {
    let m = valor(args, "--marco")?;
    (m.split(',').filter(|n| n.parse::<f64>().is_ok()).count() == 4).then(|| m.to_string())
}

fn escala(args: &[String]) -> Option<String> {
    valor(args, "--escala")?.parse::<f64>().ok().map(|v| v.clamp(0.5, 4.0).to_string())
}

fn numero(args: &[String], opcion: &str) -> Option<String> {
    valor(args, opcion).filter(|v| v.parse::<f64>().is_ok()).map(String::from)
}

pub fn antes_de_portable(args: &[String]) -> Option<Utileria> {
    let hay = |o: &str| posicion(args, o).is_some();
    if let Some(id) = valor(args, "--medir") {
        let zoom = valor(args, "--zoom").filter(|z| z.parse::<f64>().is_ok_and(|z| z > 0.0));
        return Some(modo("medir", &[("id", con(Some(id))), ("zoom", con(zoom))]));
    }
    if let Some(nombre) = valor(args, "--piel") {
        return Some(modo("piel", &[("nombre", con(Some(nombre)))]));
    }
    if hay("--barra-panel") {
        return Some(modo("barra-panel", &[]));
    }
    if hay("--centro-de-mando") {
        return Some(modo("centro-de-mando", &[]));
    }
    hay("--sonda-dia").then(|| modo("sonda-dia", &[]))
}

pub fn despues_de_portable(args: &[String]) -> Option<Utileria> {
    let hay = |o: &str| posicion(args, o).is_some();
    if let Some(i) = posicion(args, "--export").filter(|i| i + 2 < args.len()) {
        return Some(modo("export", &[
            ("id", con(args.get(i + 1).map(String::as_str))),
            ("salida", con(args.get(i + 2).map(String::as_str))),
            ("escala", escala(args)),
            ("tema", con(valor(args, "--tema"))),
            ("marco", marco(args)),
        ]));
    }
    if let Some(i) = posicion(args, "--foto").filter(|i| i + 2 < args.len()) {
        return Some(modo("foto", &[("id", con(args.get(i + 1).map(String::as_str))), ("salida", con(args.get(i + 2).map(String::as_str)))]));
    }
    if let Some(relativa) = valor(args, "--hoja-doc") {
        return Some(modo("hoja-doc", &[("relativa", con(Some(relativa))), ("salida", con(opcional(args, "--hoja-doc", 2)))]));
    }
    if hay("--cromo") {
        return Some(modo("cromo", &[("salida", con(opcional(args, "--cromo", 1)))]));
    }
    if hay("--banco") {
        return Some(modo("banco", &[
            ("carpeta", con(opcional(args, "--banco", 1))),
            ("escala", numero(args, "--escala")),
            ("solo", con(valor(args, "--solo"))),
            ("fixture", con(valor(args, "--fixture"))),
            ("hoja", con(valor(args, "--hoja"))),
            ("ab", con(valor(args, "--ab"))),
            ("semilla", numero(args, "--semilla")),
        ]));
    }
    hay("--iconos").then(|| modo("iconos", &[("salida", con(opcional(args, "--iconos", 1)))]))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
    }
    fn v(u: &Utileria, k: &str) -> Option<String> {
        u.valores.get(k).cloned()
    }

    #[test]
    fn medir_toma_el_id_y_el_zoom_positivo() {
        let u = antes_de_portable(&a(&["--medir", "abc", "--zoom", "0.5"])).unwrap();
        assert_eq!((u.modo, v(&u, "id"), v(&u, "zoom")), ("medir", Some("abc".into()), Some("0.5".into())));
        assert_eq!(v(&antes_de_portable(&a(&["--medir", "abc", "--zoom", "-1"])).unwrap(), "zoom"), None);
        assert_eq!(antes_de_portable(&a(&["--medir"])), None);
    }

    #[test]
    fn piel_y_los_modos_sin_valor() {
        assert_eq!(v(&antes_de_portable(&a(&["--piel", "didactica"])).unwrap(), "nombre"), Some("didactica".into()));
        assert_eq!(antes_de_portable(&a(&["--piel"])), None);
        for (opcion, nombre) in [("--barra-panel", "barra-panel"), ("--centro-de-mando", "centro-de-mando"), ("--sonda-dia", "sonda-dia")] {
            let u = antes_de_portable(&a(&[opcion])).unwrap();
            assert_eq!((u.modo, u.valores.len()), (nombre, 0));
        }
    }

    #[test]
    fn export_lleva_escala_acotada_tema_y_marco() {
        let u = despues_de_portable(&a(&["--export", "id1", "s.png", "--escala", "9", "--tema", "oscuro", "--marco", "0,0,100,50"])).unwrap();
        assert_eq!((u.modo, v(&u, "id"), v(&u, "salida")), ("export", Some("id1".into()), Some("s.png".into())));
        assert_eq!((v(&u, "escala"), v(&u, "tema"), v(&u, "marco")), (Some("4".into()), Some("oscuro".into()), Some("0,0,100,50".into())));
        let u = despues_de_portable(&a(&["--export", "id1", "s.png", "--escala", "0.1", "--marco", "1,2,3"])).unwrap();
        assert_eq!((v(&u, "escala"), v(&u, "marco")), (Some("0.5".into()), None));
        assert_eq!(despues_de_portable(&a(&["--export", "id1"])), None);
    }

    #[test]
    fn foto_pide_id_y_salida() {
        let u = despues_de_portable(&a(&["--foto", "id1", "f.png"])).unwrap();
        assert_eq!((u.modo, v(&u, "id"), v(&u, "salida")), ("foto", Some("id1".into()), Some("f.png".into())));
        assert_eq!(despues_de_portable(&a(&["--foto", "id1"])), None);
    }

    #[test]
    fn hoja_doc_cromo_banco_e_iconos_con_su_salida_opcional() {
        let u = despues_de_portable(&a(&["--hoja-doc", "docs/x.md", "d.png"])).unwrap();
        assert_eq!((u.modo, v(&u, "relativa"), v(&u, "salida")), ("hoja-doc", Some("docs/x.md".into()), Some("d.png".into())));
        assert_eq!(v(&despues_de_portable(&a(&["--hoja-doc", "docs/x.md"])).unwrap(), "salida"), None);
        assert_eq!(v(&despues_de_portable(&a(&["--cromo", "c.png"])).unwrap(), "salida"), Some("c.png".into()));
        let c = despues_de_portable(&a(&["--cromo"])).unwrap();
        assert_eq!((c.modo, c.valores.len()), ("cromo", 0));
        let b = despues_de_portable(&a(&["--banco", "carpeta", "--escala", "3", "--solo", "caso1", "--semilla", "9", "--ab", "x,y"])).unwrap();
        assert_eq!((b.modo, v(&b, "carpeta"), v(&b, "escala"), v(&b, "solo"), v(&b, "semilla"), v(&b, "ab")),
            ("banco", Some("carpeta".into()), Some("3".into()), Some("caso1".into()), Some("9".into()), Some("x,y".into())));
        assert_eq!(v(&despues_de_portable(&a(&["--iconos", "i.png"])).unwrap(), "salida"), Some("i.png".into()));
        assert_eq!(despues_de_portable(&a(&["--lateral"])), None);
    }
}
