use super::archivos::*;
use super::decodificar_uri;
use std::path::PathBuf;

fn a(v: &[&str]) -> Vec<String> { v.iter().map(|s| s.to_string()).collect() }

fn dir(nombre: &str) -> PathBuf {
    let base = std::env::var_os("SFMAP_TEST_DIR").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    let d = base.join(format!("sfmap-asoc-{nombre}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

#[test]
fn rutas_sfmap_solo_extension_y_sin_valores_de_opciones() {
    let base = std::env::temp_dir();
    let cwd = base.join("trabajo");
    let abs = base.join("abs").join("uno.sfmap");
    let r = rutas_sfmap(
        &a(&["sfmap.exe", "--local-dir", "C:\\b\\x.sfmap", "rel/Mapa.SFMAP", abs.to_str().unwrap(), "otro.json", "--tema", "claro",
            "9f0c2a1e-1111-2222-3333-444455556666", "--lateral"]),
        &cwd,
    );
    assert_eq!(r, vec![cwd.join("rel/Mapa.SFMAP"), abs]);
    assert!(rutas_sfmap(&a(&["sfmap.exe"]), &cwd).is_empty());
    assert!(rutas_sfmap(&a(&["C:\\x\\algo.sfmap"]), &cwd).is_empty());
}

#[test]
fn sin_ventana_solo_portable() {
    assert!(es_sin_ventana(&a(&["x", "--local-dir", "d", "--portable-import", "f.sfmap"])));
    assert!(es_sin_ventana(&a(&["x", "--portable-export", "id", "s.sfmap"])));
    assert!(!es_sin_ventana(&a(&["x", "--local-dir", "d", "f.sfmap"])));
}

#[test]
fn clave_una_por_biblioteca() {
    let d = dir("clave");
    let s = d.to_string_lossy().into_owned();
    let k1 = clave_instancia("app", &a(&["x", "--local-dir", &s]));
    let k2 = clave_instancia("app", &a(&["y", "--local-dir", &s.to_uppercase(), "f.sfmap"]));
    let k3 = clave_instancia("app", &a(&["x"]));
    let k4 = clave_instancia("app", &a(&["x", "--local-dir", &format!("{s}-otra")]));
    assert_eq!(k1, k2, "misma biblioteca (sin importar mayusculas ni argumentos extra) = misma instancia");
    assert_ne!(k1, k3);
    assert_ne!(k1, k4);
    assert_eq!(k3, clave_instancia("app", &a(&["otro.exe", "f.sfmap"])));
    assert!(k1.starts_with("app-") && k1.len() == "app-".len() + 16);
}

#[test]
fn leer_tope_extension_bom_y_utf8() {
    let d = dir("leer");
    let ok = d.join("a.sfmap");
    std::fs::write(&ok, b"\xef\xbb\xbf{\"format\":\"sfmap\",\"name\":\"\xc3\xb1and\xc3\xba\"}").unwrap();
    assert_eq!(leer_texto(&ok).unwrap(), "{\"format\":\"sfmap\",\"name\":\"ñandú\"}");
    let json = d.join("b.JSON");
    std::fs::write(&json, b"{}").unwrap();
    assert_eq!(leer_texto(&json).unwrap(), "{}");
    let txt = d.join("c.txt");
    std::fs::write(&txt, b"{}").unwrap();
    assert!(leer_texto(&txt).unwrap_err().contains(".sfmap o .json"));
    let roto = d.join("d.sfmap");
    std::fs::write(&roto, [0xff, 0xfe, 0x00]).unwrap();
    assert!(leer_texto(&roto).unwrap_err().contains("UTF-8"));
    assert!(leer_texto(&d.join("no-existe.sfmap")).unwrap_err().contains("No se encontró"));
    let grande = d.join("e.sfmap");
    let f = std::fs::File::create(&grande).unwrap();
    f.set_len(LIMITE_BYTES + 1).unwrap();
    drop(f);
    assert_eq!(leer_texto(&grande).unwrap_err(), "El archivo supera 128 MB");
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn escribir_atomico_reemplaza_y_no_deja_temporales() {
    let d = dir("escribir");
    let r = d.join("Lienzo · plantilla.sfmap");
    escribir_atomico(&r, b"uno").unwrap();
    escribir_atomico(&r, b"dos").unwrap();
    assert_eq!(std::fs::read(&r).unwrap(), b"dos");
    escribir_atomico(&d.join("x.PNG"), &[1, 2, 3]).unwrap();
    let nombres: Vec<String> = std::fs::read_dir(&d).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(nombres.len(), 2, "sin temporales: {nombres:?}");
    assert!(escribir_atomico(&d.join("malo.exe"), b"x").unwrap_err().contains(".sfmap o .png"));
    assert!(escribir_atomico(&d.join("falta").join("a.sfmap"), b"x").is_err());
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn nombres_y_extension() {
    assert_eq!(nombre_seguro("Plan: Q1/Q2 * \"final\"?"), "Plan- Q1-Q2 - -final--");
    assert_eq!(nombre_seguro("Tu negocio · plantilla"), "Tu negocio · plantilla");
    assert_eq!(nombre_seguro("  ...  "), "lienzo");
    assert_eq!(nombre_seguro("fin. "), "fin");
    assert_eq!(con_extension(PathBuf::from("C:\\a\\b"), "png"), PathBuf::from("C:\\a\\b.png"));
    assert_eq!(con_extension(PathBuf::from("C:\\a\\b.PNG"), "png"), PathBuf::from("C:\\a\\b.PNG"));
}

#[test]
fn decodificar_ruta_de_cabecera() {
    assert_eq!(decodificar_uri("C%3A%5CUsers%5C%C3%B1o%20%C2%B7%20x.sfmap").unwrap(), "C:\\Users\\ño · x.sfmap");
    assert_eq!(decodificar_uri("simple").unwrap(), "simple");
    assert!(decodificar_uri("%zz").is_err());
}
