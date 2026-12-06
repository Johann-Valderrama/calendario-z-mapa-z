use super::buscar::Entorno;
use super::{abrir, linea, peticion};
use std::cell::RefCell;
use std::path::{Path, PathBuf};

fn temporal(nombre: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("sfmap-conexion-{nombre}-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn entorno_windows(appdata: &Path, program_files: &Path, instalado: Option<PathBuf>) -> Entorno {
    Entorno {
        windows: true,
        appdata: Some(appdata.into()),
        program_files: Some(program_files.into()),
        instalado_en: instalado,
        carpeta: "sfmap".into(),
        ..Default::default()
    }
}

fn archivos(dir: &Path) -> Vec<String> {
    let mut v: Vec<String> = std::fs::read_dir(dir).map(|r| r.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
    v.sort();
    v
}

#[test]
fn candidatas_windows_registro_y_luego_program_files() {
    let instalado = PathBuf::from(r"D:\Apps\sfcal\");
    let pf = PathBuf::from(r"C:\PF");
    let e = entorno_windows(Path::new(r"C:\A"), &pf, Some(instalado.clone()));
    assert_eq!(e.candidatas("sfcal"), vec![instalado.join("sfcal.exe"), pf.join("sfcal").join("sfcal.exe")]);
    assert!(e.candidatas("todoist").is_empty());
    let z = Entorno { carpeta: "mapa-z".into(), ..e.clone() };
    assert_eq!(z.candidatas("sfcal")[1], pf.join("Calendario Z").join("sfcal.exe"));
    assert_eq!(z.dir_sfcal(), Some(PathBuf::from(r"C:\A").join("calendario-z")));
    assert_eq!(e.dir_sfcal(), Some(PathBuf::from(r"C:\A").join("sfcal")));
}

#[test]
fn candidatas_mac_por_ruta_y_con_el_nombre_de_la_marca() {
    let e = Entorno { windows: false, home: Some("/Users/u".into()), carpeta: "sfmap".into(), ..Default::default() };
    assert_eq!(e.candidatas("sfcal"), vec![PathBuf::from("/Users/u/Applications/sfcal.app"), PathBuf::from("/Applications/sfcal.app")]);
    assert_eq!(e.dir_sfcal(), Some(PathBuf::from("/Users/u/.sfcal")));
    assert_eq!(e.candidatas("todoist"), vec![PathBuf::from("/Applications/Todoist.app"), PathBuf::from("/Users/u/Applications/Todoist.app")]);
    let z = Entorno { carpeta: "mapa-z".into(), prueba: Some("/tmp/sfcal.app".into()), ..e };
    assert_eq!(z.candidatas("todoist")[0], PathBuf::from("/Applications/Todoist.app"));
    assert_eq!(Entorno { prueba: None, ..z }.candidatas("sfcal")[0], PathBuf::from("/Users/u/Applications/Calendario Z.app"));
}

#[test]
fn la_variable_de_prueba_reemplaza_la_busqueda() {
    let e = Entorno { prueba: Some(r"C:\prueba\sfcal.exe".into()), ..entorno_windows(Path::new("a"), Path::new("b"), Some("c".into())) };
    assert_eq!(e.candidatas("sfcal"), vec![PathBuf::from(r"C:\prueba\sfcal.exe")]);
}

#[test]
fn sin_sfcal_instalado_deja_la_vista_pedida_y_no_lanza() {
    let appdata = temporal("sin");
    let e = entorno_windows(&appdata, &appdata.join("pf"), None);
    let lanzado = RefCell::new(false);
    let r = abrir(&e, "sfcal", Some("week"), |_| { *lanzado.borrow_mut() = true; Ok(()) });
    assert_eq!(r.estado, "no-encontrada");
    assert_eq!(r.visible, "sfcal");
    assert!(!*lanzado.borrow());
    assert_eq!(archivos(&appdata.join("sfcal")), vec![peticion::ARCHIVO.to_string()]);
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(appdata.join("sfcal").join(peticion::ARCHIVO)).unwrap()).unwrap();
    assert_eq!(j["vista"], "week");
    std::fs::remove_dir_all(&appdata).unwrap();
}

#[test]
fn con_sfcal_escribe_la_peticion_antes_de_lanzar_y_no_deja_temporal() {
    let appdata = temporal("con");
    let pf = appdata.join("pf");
    std::fs::create_dir_all(pf.join("sfcal")).unwrap();
    std::fs::write(pf.join("sfcal").join("sfcal.exe"), b"x").unwrap();
    let e = entorno_windows(&appdata, &pf, None);
    let visto = RefCell::new(None::<(PathBuf, bool)>);
    let r = abrir(&e, "sfcal", Some("fourDay"), |app| {
        *visto.borrow_mut() = Some((app.to_path_buf(), appdata.join("sfcal").join(peticion::ARCHIVO).exists()));
        Ok(())
    });
    assert_eq!(r.estado, "abriendo");
    assert_eq!(visto.borrow().clone(), Some((pf.join("sfcal").join("sfcal.exe"), true)));
    assert_eq!(archivos(&appdata.join("sfcal")), vec![peticion::ARCHIVO.to_string()]);
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(appdata.join("sfcal").join(peticion::ARCHIVO)).unwrap()).unwrap();
    assert_eq!(j["vista"], "fourDay");
    assert!((j["cuando"].as_f64().unwrap() - peticion::cuando_ahora()).abs() < 5.0);
    std::fs::remove_dir_all(&appdata).unwrap();
}

#[test]
fn sin_vista_abre_sin_escribir_y_un_fallo_al_lanzar_se_devuelve() {
    let appdata = temporal("fallo");
    let exe = appdata.join("sfcal.exe");
    std::fs::write(&exe, b"x").unwrap();
    let e = Entorno { prueba: Some(exe.clone().into()), ..entorno_windows(&appdata, &appdata, None) };
    assert_eq!(abrir(&e, "sfcal", None, |_| Ok(())).estado, "abriendo");
    assert!(!appdata.join("sfcal").exists());
    let r = abrir(&e, "sfcal", Some("day"), |_| Err("acceso denegado".into()));
    assert_eq!((r.estado, r.motivo.as_deref()), ("fallo", Some("acceso denegado")));
    std::fs::remove_dir_all(&appdata).unwrap();
}

#[test]
fn escribir_dos_veces_deja_una_sola_peticion_la_ultima() {
    let d = temporal("dos");
    peticion::escribir(&d, "week", 10.0).unwrap();
    peticion::escribir(&d, "month", 11.5).unwrap();
    assert_eq!(archivos(&d), vec![peticion::ARCHIVO.to_string()]);
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(d.join(peticion::ARCHIVO)).unwrap()).unwrap();
    assert_eq!(j, serde_json::json!({ "vista": "month", "cuando": 11.5 }));
    std::fs::remove_dir_all(&d).unwrap();
}

#[test]
fn si_el_renombre_falla_el_temporal_se_borra() {
    let d = temporal("renombre");
    std::fs::create_dir_all(d.join(peticion::ARCHIVO)).unwrap();
    std::fs::write(d.join(peticion::ARCHIVO).join("x"), b"x").unwrap();
    assert!(peticion::escribir(&d, "week", 1.0).is_err());
    assert_eq!(archivos(&d), vec![peticion::ARCHIVO.to_string()]);
    std::fs::remove_dir_all(&d).unwrap();
}

fn a(v: &[&str]) -> Vec<String> {
    std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
}

#[test]
fn vista_y_ventana_validas_pasan() {
    for v in ["mes", "semana", "cuatro", "dia"] {
        assert_eq!(linea::valor_invalido(&a(&["--vista", v])), None);
    }
    for v in ["semana", "mes", "trimestre"] {
        assert_eq!(linea::valor_invalido(&a(&["--ventana", v])), None);
    }
    assert_eq!(linea::valor_invalido(&a(&["--lateral"])), None);
}

#[test]
fn un_valor_invalido_nombra_los_validos() {
    let m = linea::valor_invalido(&a(&["--vista", "trimestre"])).unwrap();
    assert!(m.contains("`--vista`") && m.contains("`trimestre`") && m.contains("mes, semana, cuatro, dia"), "{m}");
    let m = linea::valor_invalido(&a(&["--ventana", "cuatro"])).unwrap();
    assert!(m.contains("`--ventana`") && m.contains("semana, mes, trimestre"), "{m}");
    let m = linea::valor_invalido(&a(&["--vista"])).unwrap();
    assert!(m.contains("sin valor"), "{m}");
}
