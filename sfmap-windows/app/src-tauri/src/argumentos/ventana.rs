use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub type Monitor = (i32, i32, u32, u32);

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Guardado {
    pub x: i32,
    pub y: i32,
    pub monitor: Monitor,
}

#[derive(Deserialize)]
struct Archivo {
    x: i32,
    y: i32,
    monitor: Option<Monitor>,
    ancho: Option<u32>,
    alto: Option<u32>,
}

const MIN_ANCHO: u32 = 400;
const MIN_ALTO: u32 = 300;
const MAX_LADO: u32 = 20_000;

pub fn ruta_estado(args: &[String], appdata: Option<OsString>) -> Option<PathBuf> {
    if let Some(d) = args.iter().position(|a| a == "--local-dir").and_then(|i| args.get(i + 1)) {
        return Some(PathBuf::from(d).join("ventana.json"));
    }
    appdata.filter(|a| !a.is_empty()).map(|a| PathBuf::from(a).join(crate::marca::carpeta()).join("ventana.json"))
}

pub fn leer(ruta: &Path) -> Option<Monitor> {
    let a: Archivo = serde_json::from_slice(&fs::read(ruta).ok()?).ok()?;
    if let Some(m) = a.monitor { return Some(m); }
    let (ancho, alto) = (a.ancho?, a.alto?);
    medidas_validas(ancho, alto).then_some((a.x, a.y, ancho, alto))
}

fn medidas_validas(ancho: u32, alto: u32) -> bool {
    (MIN_ANCHO..=MAX_LADO).contains(&ancho) && (MIN_ALTO..=MAX_LADO).contains(&alto)
}

pub fn escribir(ruta: &Path, g: &Guardado) -> std::io::Result<()> {
    let tmp = ruta.with_extension("json.tmp");
    let mut f = fs::File::create(&tmp)?;
    f.write_all(serde_json::to_string(g).map_err(std::io::Error::other)?.as_bytes())?;
    f.sync_all()?;
    drop(f);
    fs::rename(&tmp, ruta)
}

pub type Pantalla = (Monitor, Monitor);

fn superficie_comun(r: Monitor, m: Monitor) -> i64 {
    let (x0, y0) = (r.0 as i64, r.1 as i64);
    let (x1, y1) = (x0 + r.2 as i64, y0 + r.3 as i64);
    let (mx, my) = (m.0 as i64, m.1 as i64);
    let ancho = x1.min(mx + m.2 as i64) - x0.max(mx);
    let alto = y1.min(my + m.3 as i64) - y0.max(my);
    if ancho > 0 && alto > 0 { ancho * alto } else { 0 }
}

pub fn area_a_llenar(recuerdo: Option<Monitor>, pantallas: &[Pantalla], principal: Option<Monitor>) -> Option<Monitor> {
    let recordada = recuerdo.and_then(|r| {
        pantallas.iter().map(|&(total, util)| (superficie_comun(r, total), util)).filter(|&(s, _)| s > 0).max_by_key(|&(s, _)| s)
    });
    recordada.map(|(_, util)| util).or(principal).or_else(|| pantallas.first().map(|&(_, util)| util))
}

#[cfg(test)]
mod tests {
    use super::*;

    const M1: Monitor = (0, 0, 1920, 1080);
    const M2: Monitor = (1920, 0, 1920, 1080);
    fn g(x: i32, y: i32) -> Monitor { (x, y, 1000, 700) }

    #[test]
    fn ruta_con_local_dir_va_en_esa_carpeta() {
        let args: Vec<String> = ["sfmap.exe", "--local-dir", r"C:\tmp\lib"].map(String::from).to_vec();
        assert_eq!(ruta_estado(&args, Some("X".into())), Some(PathBuf::from(r"C:\tmp\lib").join("ventana.json")));
    }

    #[test]
    fn ruta_sin_local_dir_va_en_appdata() {
        let args = vec!["sfmap.exe".to_string()];
        assert_eq!(ruta_estado(&args, Some(r"C:\Users\x\AppData\Roaming".into())),
            Some(PathBuf::from(r"C:\Users\x\AppData\Roaming").join("mapa-z").join("ventana.json")));
        assert_eq!(ruta_estado(&args, None), None);
    }

    #[test]
    fn ida_y_vuelta_en_disco() {
        let d = std::env::temp_dir().join(format!("sfmap-ventana-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let r = d.join("ventana.json");
        escribir(&r, &Guardado { x: -30, y: 12, monitor: M2 }).unwrap();
        assert_eq!(leer(&r), Some(M2));
        assert!(!d.join("ventana.json.tmp").exists(), "no queda el temporal");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn el_archivo_nuevo_guarda_solo_posicion_y_monitor() {
        let d = std::env::temp_dir().join(format!("sfmap-ventana-nuevo-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let r = d.join("ventana.json");
        escribir(&r, &Guardado { x: -30, y: 12, monitor: M2 }).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&fs::read(&r).unwrap()).unwrap();
        let mut claves: Vec<&str> = v.as_object().unwrap().keys().map(String::as_str).collect();
        claves.sort();
        assert_eq!(claves, ["monitor", "x", "y"]);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn un_archivo_anterior_a_3g_se_abre_igual() {
        let d = std::env::temp_dir().join(format!("sfmap-ventana-viejo-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let r = d.join("ventana.json");
        fs::write(&r, r#"{"x":1500,"y":100,"ancho":1000,"alto":700,"maximizada":true}"#).unwrap();
        assert_eq!(leer(&r), Some(g(1500, 100)));
        assert_eq!(area_a_llenar(leer(&r), &PANTALLAS, Some(U1)), Some(U2));
        fs::write(&r, r#"{"x":1,"y":2,"ancho":1000,"alto":700,"maximizada":false,"monitor":[1920,0,1920,1080]}"#).unwrap();
        assert_eq!(leer(&r), Some(M2));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn archivo_ausente_roto_o_con_medidas_absurdas_se_ignora() {
        let d = std::env::temp_dir().join(format!("sfmap-ventana-malo-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let r = d.join("ventana.json");
        assert_eq!(leer(&r), None);
        fs::write(&r, "no es json").unwrap();
        assert_eq!(leer(&r), None);
        fs::write(&r, r#"{"x":0,"y":0,"ancho":10,"alto":10}"#).unwrap();
        assert_eq!(leer(&r), None);
        fs::write(&r, r#"{"x":5,"y":6,"ancho":800,"alto":600}"#).unwrap();
        assert_eq!(leer(&r), Some((5, 6, 800, 600)));
        fs::remove_dir_all(&d).unwrap();
    }

    const U1: Monitor = (0, 0, 1920, 1040);
    const U2: Monitor = (1920, 0, 1920, 1080);
    const PANTALLAS: [Pantalla; 2] = [(M1, U1), (M2, U2)];

    #[test]
    fn llena_el_area_util_del_monitor_recordado() {
        assert_eq!(area_a_llenar(Some(g(100, 100)), &PANTALLAS, Some(U1)), Some(U1));
        assert_eq!(area_a_llenar(Some(g(2000, 50)), &PANTALLAS, Some(U1)), Some(U2));
    }

    #[test]
    fn con_la_ventana_entre_dos_monitores_gana_el_que_mas_la_cubre() {
        assert_eq!(area_a_llenar(Some(g(1500, 100)), &PANTALLAS, Some(U1)), Some(U2));
        assert_eq!(area_a_llenar(Some(g(1000, 100)), &PANTALLAS, Some(U2)), Some(U1));
    }

    #[test]
    fn sin_recuerdo_o_con_el_monitor_ausente_llena_el_principal() {
        assert_eq!(area_a_llenar(None, &PANTALLAS, Some(U2)), Some(U2));
        assert_eq!(area_a_llenar(Some(g(90_000, 90_000)), &PANTALLAS, Some(U1)), Some(U1));
        assert_eq!(area_a_llenar(Some(g(2000, 50)), &[(M1, U1)], Some(U1)), Some(U1));
    }

    #[test]
    fn sin_principal_usa_la_primera_pantalla_y_sin_pantallas_no_hay_area() {
        assert_eq!(area_a_llenar(None, &PANTALLAS, None), Some(U1));
        assert_eq!(area_a_llenar(Some(g(0, 0)), &[], None), None);
    }
}
