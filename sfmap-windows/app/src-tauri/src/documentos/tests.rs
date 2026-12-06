use super::rutas::{self, Motivo};
use super::{cache, protocolo};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

const HTML: &[&str] = &["html", "htm"];

struct Temporal(PathBuf);

impl Drop for Temporal {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn temporal() -> Temporal {
    static N: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let p = std::env::temp_dir().join(format!("sfmap-doc-{}-{}-{nanos}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&p).unwrap();
    Temporal(p)
}

fn escribir(p: &Path, s: &str) {
    std::fs::create_dir_all(p.parent().unwrap()).unwrap();
    std::fs::write(p, s).unwrap();
}

struct Escena {
    _t: Temporal,
    raiz: PathBuf,
    fuera: PathBuf,
}

fn escena() -> Escena {
    let t = temporal();
    let raiz = t.0.join("Documentos");
    let fuera = t.0.join("fuera");
    escribir(&raiz.join("plano.html"), "<html><head><title>Plano</title></head><body>ok</body></html>");
    escribir(&raiz.join("sub").join("Tabla.HTML"), "<p>tabla</p>");
    escribir(&raiz.join("nota.md"), "# nota");
    escribir(&fuera.join("secreto.html"), "<p>secreto</p>");
    Escena { raiz, fuera, _t: t }
}

fn rechaza(ruta: &str, raiz: &Path, motivo: Motivo) {
    let e = rutas::resolver(ruta, raiz, HTML).expect_err(ruta);
    assert_eq!(e.motivo, motivo, "{ruta}: {}", e.mensaje);
    assert!(e.mensaje.contains("Un doc: valido es una ruta relativa dentro de"), "{ruta}: {}", e.mensaje);
    assert!(e.mensaje.contains("Documentos"), "el mensaje nombra la carpeta valida: {}", e.mensaje);
}

#[test]
fn caso_01_punto_punto_se_rechaza() {
    let e = escena();
    rechaza("../fuera/secreto.html", &e.raiz, Motivo::Subir);
    rechaza("sub/../../fuera/secreto.html", &e.raiz, Motivo::Subir);
}

#[test]
fn caso_02_ruta_absoluta_con_unidad_se_rechaza() {
    let e = escena();
    let abs = e.fuera.join("secreto.html").display().to_string();
    rechaza(&abs, &e.raiz, Motivo::Absoluta);
    rechaza("C:secreto.html", &e.raiz, Motivo::Absoluta);
}

#[test]
fn caso_03_barra_inicial_se_rechaza() {
    let e = escena();
    rechaza("/plano.html", &e.raiz, Motivo::Absoluta);
    rechaza("\\plano.html", &e.raiz, Motivo::Absoluta);
}

#[test]
fn caso_04_unc_se_rechaza() {
    let e = escena();
    rechaza(r"\\servidor\compartida\plano.html", &e.raiz, Motivo::Absoluta);
    rechaza(r"\\?\C:\Windows\win.ini.html", &e.raiz, Motivo::Absoluta);
}

#[cfg(windows)]
#[test]
fn caso_05_union_hacia_fuera_se_rechaza() {
    let e = escena();
    let enlace = e.raiz.join("atajo");
    let ok = std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .arg(&enlace)
        .arg(&e.fuera)
        .output()
        .unwrap();
    assert!(ok.status.success(), "mklink /J: {}", String::from_utf8_lossy(&ok.stderr));
    assert!(enlace.join("secreto.html").exists());
    rechaza("atajo/secreto.html", &e.raiz, Motivo::Fuera);
}

#[cfg(unix)]
#[test]
fn caso_05_enlace_simbolico_hacia_fuera_se_rechaza() {
    let e = escena();
    std::os::unix::fs::symlink(&e.fuera, e.raiz.join("atajo")).unwrap();
    rechaza("atajo/secreto.html", &e.raiz, Motivo::Fuera);
}

#[test]
fn caso_05b_enlace_simbolico_de_archivo_hacia_fuera_se_rechaza_si_el_sistema_deja_crearlo() {
    let e = escena();
    let enlace = e.raiz.join("espejo.html");
    #[cfg(windows)]
    let creado = std::os::windows::fs::symlink_file(e.fuera.join("secreto.html"), &enlace).is_ok();
    #[cfg(unix)]
    let creado = std::os::unix::fs::symlink(e.fuera.join("secreto.html"), &enlace).is_ok();
    if creado {
        rechaza("espejo.html", &e.raiz, Motivo::Fuera);
    } else {
        eprintln!("caso 05b: Windows no deja crear enlaces simbolicos sin modo desarrollador; la union del caso 05 cubre el camino");
    }
}

#[test]
fn caso_06_mayusculas_resuelve_sin_salir() {
    let e = escena();
    let a = rutas::resolver("SUB/tabla.html", &e.raiz, HTML);
    if e.raiz.join("SUB").exists() {
        let a = a.expect("este sistema de archivos no distingue mayusculas (Windows, APFS)");
        assert_eq!(a.relativa, "sub/Tabla.HTML");
        assert!(rutas::dentro(&a.archivo, &e.raiz.canonicalize().unwrap()));
    } else {
        assert_eq!(a.unwrap_err().motivo, Motivo::NoExiste);
    }
    assert!(rutas::es_html("sub/Tabla.HTML#x"));
    rechaza("SUB/../../fuera/secreto.HTML", &e.raiz, Motivo::Subir);
}

#[test]
fn caso_07_sfmap_repo_manda_sobre_appdata() {
    let e = escena();
    let r = rutas::raiz(Some(OsString::from(&e.raiz)), Some("C:\\AppData".into()), Some("/Users/x".into()), "sfmap").unwrap();
    assert_eq!(r, e.raiz);
    let a = rutas::resolver("plano.html#seccion", &r, HTML).unwrap();
    assert_eq!(a.relativa, "plano.html");
    assert_eq!(a.fragmento.as_deref(), Some("seccion"));
    let sin = rutas::raiz(None, Some("C:\\AppData".into()), Some("/Users/x".into()), "sfmap").unwrap();
    if cfg!(windows) {
        assert_eq!(sin, PathBuf::from("C:\\AppData").join("sfmap").join("Documentos"));
    } else {
        assert_eq!(sin, PathBuf::from("/Users/x/Library/Application Support/sfmap/Documentos"));
    }
}

#[test]
fn caso_08_ruta_vacia_se_rechaza() {
    let e = escena();
    rechaza("", &e.raiz, Motivo::Vacia);
    rechaza("   ", &e.raiz, Motivo::Vacia);
    rechaza("#solo-ancla", &e.raiz, Motivo::Vacia);
}

#[test]
fn caso_09_separadores_mezclados_se_rechazan() {
    let e = escena();
    rechaza(r"sub\..\..\fuera\secreto.html", &e.raiz, Motivo::Subir);
    rechaza(r"sub/..\../fuera/secreto.html", &e.raiz, Motivo::Subir);
    rechaza("sub/.../fuera/secreto.html", &e.raiz, Motivo::Subir);
    rechaza("sub/.. /fuera/secreto.html", &e.raiz, Motivo::Subir);
}

#[test]
fn caso_10_punto_codificado_no_decodifica_ni_sale() {
    let e = escena();
    rechaza("%2e%2e/fuera/secreto.html", &e.raiz, Motivo::NoExiste);
    rechaza("%2E%2E%2Ffuera%2Fsecreto.html", &e.raiz, Motivo::NoExiste);
    let t = protocolo::Tokens::default();
    let tok = t.registrar(&e.raiz, || "t1".into());
    for hostil in ["%2e%2e/fuera/secreto.html", "%2E%2E%5Cfuera%5Csecreto.html", "..%2ffuera/secreto.html", "sub/%2e%2e/%2e%2e/fuera/secreto.html"] {
        assert_eq!(protocolo::servir(&t, &format!("/{tok}/{hostil}")).estado, 404, "{hostil}");
    }
}

#[test]
fn caso_11_esquema_y_flujo_alterno_se_rechazan() {
    let e = escena();
    rechaza("https://ejemplo.com/a.html", &e.raiz, Motivo::Esquema);
    rechaza("file:///C:/Windows/win.ini.html", &e.raiz, Motivo::Esquema);
    rechaza("plano.html:oculto", &e.raiz, Motivo::Absoluta);
}

#[test]
fn caso_12_ruta_valida_resuelve_y_no_html_se_rechaza() {
    let e = escena();
    let a = rutas::resolver("sub/Tabla.HTML", &e.raiz, HTML).unwrap();
    assert_eq!(a.carpeta, e.raiz.join("sub").canonicalize().unwrap());
    assert_eq!(a.fragmento, None);
    rechaza("nota.md", &e.raiz, Motivo::NoEsHtml);
    assert_eq!(rutas::resolver("nota.md", &e.raiz, &["md", "html", "htm"]).unwrap().relativa, "nota.md");
    rechaza("no-existe.html", &e.raiz, Motivo::NoExiste);
}

#[test]
fn el_protocolo_solo_sirve_la_carpeta_del_documento() {
    let e = escena();
    escribir(&e.raiz.join("sub").join("datos.json"), "{\"a\":1}");
    let t = protocolo::Tokens::default();
    let carpeta = e.raiz.join("sub").canonicalize().unwrap();
    let tok = t.registrar(&carpeta, || "abc".into());
    assert_eq!(t.registrar(&carpeta, || "otro".into()), tok);
    let ok = protocolo::servir(&t, &format!("/{tok}/datos.json?x=1"));
    assert_eq!((ok.estado, ok.tipo, ok.cuerpo.as_slice()), (200, "application/json", b"{\"a\":1}".as_slice()));
    let html = protocolo::servir(&t, &format!("/{tok}/Tabla.HTML"));
    assert_eq!(html.estado, 200);
    assert!(String::from_utf8(html.cuerpo).unwrap().starts_with(protocolo::PUENTE));
    for fuera in ["../plano.html", "..%2Fplano.html", "/plano.html", "C:/Windows/win.ini"] {
        assert_eq!(protocolo::servir(&t, &format!("/{tok}/{fuera}")).estado, 404, "{fuera}");
    }
    assert_eq!(protocolo::servir(&t, "/desconocido/datos.json").estado, 404);
    assert_eq!(protocolo::servir(&t, "/abc").estado, 404);
}

#[test]
fn el_puente_entra_despues_de_head() {
    let s = String::from_utf8(protocolo::con_puente(b"<!doctype html><HTML><Head lang=x><title>t</title></head></html>")).unwrap();
    assert!(s.starts_with(&format!("<!doctype html><HTML><Head lang=x>{}<title>", protocolo::PUENTE)), "{s}");
    let s = String::from_utf8(protocolo::con_puente(b"<p>suelto</p>")).unwrap();
    assert!(s.starts_with(protocolo::PUENTE));
}

#[test]
fn la_politica_cierra_la_red_externa() {
    let p = protocolo::politica();
    assert!(p.contains(&format!("connect-src {} data: blob:;", protocolo::origen())), "{p}");
    assert!(p.contains("form-action 'none'"));
    assert!(!p.contains('*'));
}

#[test]
fn la_cache_guarda_solo_png_con_clave_sha256() {
    let t = temporal();
    let clave = "a".repeat(64);
    assert_eq!(cache::leer(&t.0, &clave).unwrap(), None);
    let png = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];
    cache::guardar(&t.0.join("html"), &clave, &png).unwrap();
    assert_eq!(cache::leer(&t.0.join("html"), &clave).unwrap().as_deref(), Some(png.as_slice()));
    assert!(cache::guardar(&t.0, &clave, b"no es png").is_err());
    for mala in ["../x", "A".repeat(64).as_str(), "abc"] {
        assert!(cache::guardar(&t.0, mala, &png).is_err(), "{mala}");
    }
    let c = cache::carpeta(Some("C:\\Local".into()), Some("/Users/x".into()), "sfmap", "app.kitz.mapaz").unwrap();
    if cfg!(windows) {
        assert_eq!(c, PathBuf::from("C:\\Local").join("sfmap").join("cache"));
    } else {
        assert_eq!(c, PathBuf::from("/Users/x/Library/Caches/app.kitz.mapaz/html"));
    }
}

#[test]
fn el_marco_solo_navega_a_su_propio_documento() {
    let a = format!("{}/abc/prueba.html", protocolo::origen());
    for ok in [a.clone(), format!("{a}#seccion"), format!("{a}?x=1#y")] {
        assert!(protocolo::navegacion_permitida(&ok, Some(&a)), "{ok}");
    }
    let o = protocolo::origen();
    for no in [
        "https://ejemplo.com/".to_string(),
        format!("{o}/abc/datos.json"),
        format!("{o}/abc/otro.html"),
        format!("{o}/otro/prueba.html"),
        format!("{o}/abc/prueba.html/"),
        "file:///C:/Windows/win.ini".to_string(),
        "about:blank".to_string(),
        "javascript:alert(1)".to_string(),
        "data:text/html,<p>x</p>".to_string(),
    ] {
        assert!(!protocolo::navegacion_permitida(&no, Some(&a)), "{no}");
    }
    assert!(!protocolo::navegacion_permitida(&a, None));
}

#[test]
fn el_puente_trae_lectura_autoplay_y_url() {
    let p = protocolo::PUENTE;
    for pieza in ["tipo:\"lectura\"", "texto:lectura.innerText.slice(0,20000)", "navigator.userActivation.isActive", "tipo:\"url\"", "\"NotAllowedError\""] {
        assert!(p.contains(pieza), "{pieza}");
    }
    assert_eq!(p.matches("<script>").count(), 1);
    assert_eq!(p.matches("</script>").count(), 1);
}
