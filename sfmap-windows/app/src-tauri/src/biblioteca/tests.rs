
use super::almacen::Almacen;
use super::atomico::{self, Fallo};
use super::error::Codigo;
use super::rutas;
use serde_json::value::RawValue;
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

fn plantillas_del_repo() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..").join("plantillas")
}

struct Dir(PathBuf);
impl Dir {
    fn nuevo(nombre: &str) -> Self {
        let base = std::env::var_os("SFMAP_TEST_DIR").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
        let d = base.join(format!("sfmap-test-{nombre}-{}", uuid::Uuid::new_v4().simple()));
        fs::create_dir_all(&d).unwrap();
        Dir(d)
    }
    fn almacen(&self) -> Almacen {
        Almacen::new(self.0.join("Biblioteca"), false)
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn restos_tmp(d: &std::path::Path) -> usize {
    fs::read_dir(d).map(|r| r.filter_map(Result::ok).filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).count()).unwrap_or(0)
}


#[test]
fn fallo_a_mitad_deja_intacto_el_archivo_previo() {
    let d = Dir::nuevo("atomico");
    let f = d.0.join("x.json");
    atomico::escribir(&f, b"{\"previo\":true}", None).unwrap();
    for fallo in [Fallo::AMitad, Fallo::AntesDeReemplazar] {
        let r = atomico::escribir(&f, b"{\"nuevo\":\"contenido mucho mas largo que el previo\"}", Some(fallo));
        assert!(r.is_err(), "{fallo:?} debio fallar");
        assert_eq!(fs::read(&f).unwrap(), b"{\"previo\":true}", "{fallo:?} toco el archivo previo");
        assert_eq!(restos_tmp(&d.0), 0, "{fallo:?} dejo temporales");
    }
}

#[test]
fn fallo_a_mitad_de_un_guardado_conserva_la_pagina() {
    let d = Dir::nuevo("atomico-pagina");
    let mut a = d.almacen();
    let p = a.crear("Mapa", None, Some(r#"{"schemaVersion":4,"elements":[{"id":"a","type":"shape"}]}"#)).unwrap();
    let antes = fs::read(a.raiz().join(format!("{}.json", p.id))).unwrap();
    a.fallo = Some(Fallo::AMitad);
    assert!(a.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[]}"#).is_err());
    a.fallo = None;
    assert_eq!(fs::read(a.raiz().join(format!("{}.json", p.id))).unwrap(), antes);
    let abierta = a.abrir(&p.id).unwrap();
    assert_eq!(abierta.version, 1.0);
    assert!(abierta.documento.contains("\"id\":\"a\""));
}

#[test]
fn ruta_de_mas_de_260_caracteres() {
    let d = Dir::nuevo("largo");
    let hondo = d.0.join("carpeta-con-nombre-largo-para-pasar-el-limite".repeat(1)).join("x".repeat(120)).join("y".repeat(120));
    let f = hondo.join("indice.json");
    assert!(f.as_os_str().len() > 260);
    atomico::escribir(&f, b"{\"a\":1}", None).unwrap();
    atomico::escribir(&f, b"{\"a\":2}", None).unwrap();
    assert_eq!(fs::read(&f).unwrap(), b"{\"a\":2}");
}


#[test]
fn cas_rechaza_version_vieja_y_acepta_la_correcta() {
    let d = Dir::nuevo("cas");
    let a = d.almacen();
    let p = a.crear("Lienzo nuevo", None, None).unwrap();
    assert_eq!(a.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[],"v":1}"#).unwrap(), 2.0);
    let disco = fs::read(a.raiz().join(format!("{}.json", p.id))).unwrap();
    let e = a.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[],"v":"pisado"}"#).unwrap_err();
    assert_eq!(e.codigo, Codigo::Conflicto);
    assert_eq!(fs::read(a.raiz().join(format!("{}.json", p.id))).unwrap(), disco);
    assert_eq!(a.guardar(&p.id, 9.0, "{}").unwrap_err().codigo, Codigo::Conflicto);
    assert_eq!(a.guardar(&p.id, 2.0, r#"{"schemaVersion":4,"elements":[],"v":3}"#).unwrap(), 3.0);
    let abierta = a.abrir(&p.id).unwrap();
    assert_eq!(abierta.version, 3.0);
    assert!(abierta.documento.contains("\"v\":3"));
    assert!(String::from_utf8(fs::read(a.raiz().join(format!("{}.json", p.id))).unwrap()).unwrap().contains("\"version\":3"));
}

#[test]
fn version_sin_documento_sigue_al_disco() {
    let d = Dir::nuevo("version");
    let a = d.almacen();
    let p = a.crear("Lienzo nuevo", None, None).unwrap();
    assert_eq!(a.version(&p.id).unwrap(), 1.0);
    a.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[]}"#).unwrap();
    assert_eq!(a.version(&p.id).unwrap(), 2.0);
    a.renombrar_pagina(&p.id, "B").unwrap();
    assert_eq!(a.version(&p.id).unwrap(), a.abrir(&p.id).unwrap().version);
    assert_eq!(a.version("00000000-0000-0000-0000-000000000000").unwrap_err().codigo, Codigo::NoExiste);
}

#[test]
fn renombrar_sube_version_y_deja_viejo_al_editor() {
    let d = Dir::nuevo("renombrar");
    let a = d.almacen();
    let p = a.crear("A", None, None).unwrap();
    assert_eq!(a.renombrar_pagina(&p.id, "B").unwrap(), 2.0);
    assert_eq!(a.abrir(&p.id).unwrap().nombre, "B");
    assert_eq!(a.listar().unwrap().paginas[0].nombre, "B");
    assert_eq!(a.guardar(&p.id, 1.0, "{}").unwrap_err().codigo, Codigo::Conflicto);
}


#[test]
fn cero_escrituras_es_error() {
    let d = Dir::nuevo("cero");
    let mut a = d.almacen();
    let p = a.crear("A", None, None).unwrap();
    a.fallo = Some(Fallo::ReemplazoSilencioso);
    let e = a.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[{"id":"x","type":"text"}]}"#).unwrap_err();
    assert_eq!(e.codigo, Codigo::SinEscritura);
    a.fallo = None;
    assert_eq!(a.abrir(&p.id).unwrap().version, 1.0);
    let f = d.0.join("nunca.json");
    assert_eq!(atomico::escribir(&f, b"{}", Some(Fallo::ReemplazoSilencioso)).unwrap_err().codigo, Codigo::SinEscritura);
    assert!(!f.exists());
}

#[test]
fn solo_lectura_no_escribe_nada() {
    let d = Dir::nuevo("solo-lectura");
    let a = Almacen::new(d.0.join("Biblioteca"), true);
    assert_eq!(a.crear("A", None, None).unwrap_err().codigo, Codigo::SoloLectura);
    assert!(!d.0.join("Biblioteca").exists());
}


#[test]
fn local_dir_no_toca_appdata() {
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    let sfmap_appdata = appdata.as_ref().map(|a| a.join("sfmap"));
    let existia = sfmap_appdata.as_ref().is_some_and(|p| p.exists());

    let d = Dir::nuevo("local-dir");
    let destino = d.0.join("Bib");
    let args = vec!["sfmap.exe".into(), "--local-dir".into(), destino.to_string_lossy().into_owned()];
    let r = rutas::resolver(&args, appdata.clone().map(Into::into)).unwrap();
    assert!(r.aislada);
    assert_eq!(r.biblioteca, destino);
    if let Some(a) = &appdata {
        assert!(!r.biblioteca.starts_with(a) && !r.imagenes.starts_with(a));
    }
    let alm = Almacen::new(r.biblioteca.clone(), r.solo_lectura);
    let c = alm.crear_carpeta("Espacio", None).unwrap();
    let p = alm.crear("Lienzo", Some(&c.id), None).unwrap();
    alm.guardar(&p.id, 1.0, r#"{"schemaVersion":4,"elements":[]}"#).unwrap();
    alm.borrar_carpeta(&c.id).unwrap();
    alm.borrar_pagina(&p.id).unwrap();
    assert!(destino.join("indice.json").exists());

    if !existia {
        if let Some(p) = &sfmap_appdata {
            assert!(!p.exists(), "la corrida creo {}", p.display());
        }
    }
}

#[test]
fn sin_local_dir_usa_appdata_sfmap() {
    let r = rutas::resolver(&["sfmap.exe".into()], Some("C:\\falso\\Roaming".into())).unwrap();
    assert_eq!(r.biblioteca, PathBuf::from("C:\\falso\\Roaming").join("mapa-z").join("Biblioteca"));
    assert_eq!(r.imagenes, PathBuf::from("C:\\falso\\Roaming").join("mapa-z").join("Imagenes"));
    assert!(!r.aislada && !r.solo_lectura);
    assert!(!rutas::resolver(&["x".into(), "--local-dir".into()], Some("C:\\r".into())).unwrap().aislada);
    assert_eq!(rutas::resolver(&["x".into()], None).unwrap_err().codigo, Codigo::Ruta);
    assert!(rutas::resolver(&["x".into(), "--sin-guardar".into()], Some("C:\\r".into())).unwrap().solo_lectura);
}


fn plantillas() -> Vec<PathBuf> {
    let dir = std::env::var_os("SFMAP_PLANTILLAS").map(PathBuf::from).unwrap_or_else(plantillas_del_repo);
    assert!(dir.exists(), "No encuentro {}. Si defines SFMAP_PLANTILLAS, apunta a la carpeta de plantillas.", dir.display());
    let mut v: Vec<PathBuf> = fs::read_dir(&dir)
        .unwrap()
        .filter_map(Result::ok)
        .filter(|e| e.path().is_dir())
        .flat_map(|e| fs::read_dir(e.path()).unwrap().filter_map(Result::ok).map(|f| f.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "sfmap"))
        .collect();
    v.sort();
    v
}

#[test]
fn ida_y_vuelta_de_cada_plantilla_real() {
    let ps = plantillas();
    assert_eq!(ps.len(), 4, "esperaba las 4 plantillas del repo, hay {ps:?}");
    let d = Dir::nuevo("plantillas");
    let a = d.almacen();
    for ruta in ps {
        let texto = fs::read_to_string(&ruta).unwrap();
        let env: BTreeMap<String, Box<RawValue>> = serde_json::from_str(&texto).unwrap();
        let doc = env["document"].get();
        let nombre: String = serde_json::from_str(env["name"].get()).unwrap();
        let semantico: Value = serde_json::from_str(doc).unwrap();
        let n = semantico["elements"].as_array().unwrap().len();

        let p = a.crear(&nombre, None, Some(doc)).unwrap();
        let leida = a.abrir(&p.id).unwrap();
        assert_eq!(leida.documento, doc, "{}: crear/abrir cambio bytes", ruta.display());
        assert_eq!(leida.nombre, nombre);

        let v = a.guardar(&p.id, leida.version, &leida.documento).unwrap();
        let otra = a.abrir(&p.id).unwrap();
        assert_eq!(otra.version, v);
        assert_eq!(otra.documento, doc, "{}: guardar cambio bytes", ruta.display());
        let vuelta: Value = serde_json::from_str(&otra.documento).unwrap();
        assert_eq!(vuelta, semantico, "{}: cambio semantico", ruta.display());
        assert_eq!(vuelta["elements"].as_array().unwrap().len(), n);
        eprintln!("{}: {n} elementos, {} bytes, ida y vuelta identica", ruta.display(), doc.len());
    }
}


#[test]
fn indice_con_la_forma_del_mac() {
    let d = Dir::nuevo("indice");
    let a = d.almacen();
    let c1 = a.crear_carpeta("Espacio", None).unwrap();
    let c2 = a.crear_carpeta("Sub", Some(&c1.id)).unwrap();
    let p1 = a.crear("Uno", Some(&c2.id), None).unwrap();
    let p2 = a.crear("Dos", None, None).unwrap();
    let i: Value = serde_json::from_slice(&fs::read(a.raiz().join("indice.json")).unwrap()).unwrap();
    assert_eq!(i["paginas"][0]["id"], p2.id.as_str());
    assert_eq!(i["paginas"][1]["carpeta"], c2.id.as_str());
    assert_eq!(i["paginas"][0]["carpeta"], Value::Null);
    assert_eq!(i["carpetas"][1]["madre"], c1.id.as_str());
    assert_eq!(p1.id, p1.id.to_lowercase());
    let pf: Value = serde_json::from_slice(&fs::read(a.raiz().join(format!("{}.json", p2.id))).unwrap()).unwrap();
    assert_eq!(pf, serde_json::json!({"nombre":"Dos","version":1,"documento":{"schemaVersion":4,"elements":[]}}));

    a.borrar_carpeta(&c1.id).unwrap();
    let l = a.listar().unwrap();
    assert_eq!(l.carpetas.len(), 1);
    assert_eq!(l.carpetas[0].madre, None);
    a.borrar_pagina(&p1.id).unwrap();
    assert_eq!(a.listar().unwrap().paginas.len(), 1);
    assert!(a.abrir(&p1.id).is_ok());
}

#[test]
fn biblioteca_del_mac_se_lee() {
    let d = Dir::nuevo("mac");
    let raiz = d.0.join("Biblioteca");
    fs::create_dir_all(&raiz).unwrap();
    let id = "3f1c2a8e-9b4d-4e1a-8c2b-1a2b3c4d5e6f";
    fs::write(raiz.join("indice.json"), format!(r#"{{"carpetas":[{{"id":"c","nombre":"Esp","madre":null,"extra":1}}],"paginas":[{{"id":"{id}","nombre":"Mac","carpeta":"c"}},{{"id":"x","nombre":"borrada","is_deleted":true}}]}}"#)).unwrap();
    let doc = r#"{"elements":[{"id":"i","type":"image","src":"https:\/\/x\/a.png"}],"schemaVersion":4,"regions":[1]}"#;
    fs::write(raiz.join(format!("{id}.json")), format!(r#"{{"documento":{doc},"nombre":"Mac","version":"7"}}"#)).unwrap();
    let a = Almacen::new(raiz.clone(), false);
    let l = a.listar().unwrap();
    assert_eq!(l.paginas.len(), 1);
    let p = a.abrir(id).unwrap();
    assert_eq!(p.version, 7.0);
    assert_eq!(p.documento, doc);
    assert_eq!(a.guardar(id, 7.0, &p.documento).unwrap(), 8.0);
    assert_eq!(a.abrir(id).unwrap().documento, doc);
    a.renombrar_carpeta("c", "Nuevo").unwrap();
    let i: Value = serde_json::from_slice(&fs::read(raiz.join("indice.json")).unwrap()).unwrap();
    assert_eq!(i["carpetas"][0]["extra"], 1);
}

#[test]
fn entradas_invalidas_son_error_sin_escribir() {
    let d = Dir::nuevo("invalidas");
    let a = d.almacen();
    assert_eq!(a.abrir("../indice").unwrap_err().codigo, Codigo::IdInvalido);
    assert_eq!(a.abrir("3f1c2a8e9b4d4e1a8c2b1a2b3c4d5e6f").unwrap_err().codigo, Codigo::IdInvalido);
    assert_eq!(a.abrir("3f1c2a8e-9b4d-4e1a-8c2b-1a2b3c4d5e6f").unwrap_err().codigo, Codigo::NoExiste);
    assert_eq!(a.crear("A", None, Some("[1,2]")).unwrap_err().codigo, Codigo::Json);
    assert_eq!(a.crear("A", None, Some("{roto")).unwrap_err().codigo, Codigo::Json);
    assert_eq!(a.borrar_pagina("3f1c2a8e-9b4d-4e1a-8c2b-1a2b3c4d5e6f").unwrap_err().codigo, Codigo::NoExiste);
    fs::create_dir_all(a.raiz()).unwrap();
    fs::write(a.raiz().join("indice.json"), "{corrupto").unwrap();
    assert_eq!(a.crear("A", None, None).unwrap_err().codigo, Codigo::Json);
    assert_eq!(fs::read_to_string(a.raiz().join("indice.json")).unwrap(), "{corrupto");
}
