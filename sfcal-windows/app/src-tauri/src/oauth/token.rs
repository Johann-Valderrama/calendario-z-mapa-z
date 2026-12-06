use crate::almacen::cuentas::ArchivoToken;
use serde::Serialize;
use std::fs;
use std::io::{self, Write};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
#[cfg(windows)]
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
#[cfg(windows)]
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

#[cfg(windows)]
const SIN_VENTANA: u32 = 0x0800_0000;

#[derive(Serialize)]
pub struct ArchivoNuevo<'a> {
    pub client_id: &'a str,
    pub client_secret: &'a str,
    pub refresh_token: &'a str,
    pub token_uri: &'a str,
    pub account: &'a str,
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum Permisos {
    SoloUsuario,
    Heredados,
}

pub fn etiqueta_valida(e: &str) -> bool {
    (1..=32).contains(&e.len()) && e.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
}

pub fn etiqueta_existente_segura(carpeta: &Path, e: &str) -> bool {
    (1..=64).contains(&e.len())
        && !e.contains("..")
        && !e.chars().any(|c| c.is_control() || "/\\:*?\"<>|".contains(c))
        && ruta(carpeta, e).is_file()
}

pub fn llave_guardada(carpeta: &Path, etiqueta: &str) -> Option<super::llave::Llave> {
    let t: ArchivoToken = serde_json::from_slice(&fs::read(ruta(carpeta, etiqueta)).ok()?).ok()?;
    Some(super::llave::Llave { client_id: t.client_id, client_secret: t.client_secret })
}

pub fn ruta(carpeta: &Path, etiqueta: &str) -> PathBuf {
    carpeta.join(format!("token-{etiqueta}.json"))
}

pub fn existe_cuenta(carpeta: &Path, etiqueta: &str) -> bool {
    fs::read(ruta(carpeta, etiqueta)).ok().is_some_and(|d| serde_json::from_slice::<ArchivoToken>(&d).is_ok())
}

static CONTADOR: AtomicU64 = AtomicU64::new(0);

fn sufijo() -> String {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0);
    let n = nanos ^ CONTADOR.fetch_add(1, Ordering::Relaxed).wrapping_mul(0x9e37_79b9) ^ (std::process::id() as u64) << 24;
    format!("{:06x}", n & 0xff_ffff)
}

#[cfg(windows)]
fn sid_usuario() -> Option<&'static str> {
    static SID: OnceLock<Option<String>> = OnceLock::new();
    SID.get_or_init(|| {
        let out = Command::new("whoami").args(["/user", "/fo", "csv", "/nh"]).creation_flags(SIN_VENTANA).output().ok()?;
        let texto = String::from_utf8_lossy(&out.stdout);
        let sid = texto.trim().rsplit(',').next()?.trim().trim_matches('"').to_string();
        sid.starts_with("S-1-").then_some(sid)
    })
    .as_deref()
}

#[cfg(unix)]
fn restringir(ruta: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(ruta, fs::Permissions::from_mode(0o600)).is_ok()
}

#[cfg(windows)]
fn restringir(ruta: &Path) -> bool {
    let Some(sid) = sid_usuario() else { return false };
    Command::new("icacls")
        .arg(ruta)
        .args(["/inheritance:r", "/grant:r", &format!("*{sid}:F")])
        .creation_flags(SIN_VENTANA)
        .output()
        .is_ok_and(|o| o.status.success())
}

pub fn escribir(carpeta: &Path, etiqueta: &str, archivo: &ArchivoNuevo) -> io::Result<Permisos> {
    let datos = serde_json::to_vec(archivo).map_err(io::Error::other)?;
    fs::create_dir_all(carpeta)?;
    let temporal = carpeta.join(format!(".token-{etiqueta}.tmp.{}", sufijo()));
    escribir_con(&ruta(carpeta, etiqueta), &datos, &temporal)
}

pub(crate) fn escribir_con(destino: &Path, datos: &[u8], temporal: &Path) -> io::Result<Permisos> {
    let r = (|| {
        let mut f = fs::File::create_new(temporal)?;
        f.write_all(datos)?;
        f.sync_all()?;
        drop(f);
        let permisos = if restringir(temporal) { Permisos::SoloUsuario } else { Permisos::Heredados };
        fs::rename(temporal, destino)?;
        Ok(permisos)
    })();
    if r.is_err() {
        let _ = fs::remove_file(temporal);
    }
    r
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::almacen::cuentas::descubrir;
    use crate::almacen::prueba::CarpetaTemporal;

    pub const SECRETO: &str = "FAKE-secreto-de-cliente-3a";
    pub const REFRESH: &str = "FAKE-refresh-3a-no-es-real";

    fn archivo<'a>(cuenta: &'a str) -> ArchivoNuevo<'a> {
        ArchivoNuevo {
            client_id: "123-falso.apps.googleusercontent.com",
            client_secret: SECRETO,
            refresh_token: REFRESH,
            token_uri: "https://oauth2.googleapis.com/token",
            account: cuenta,
        }
    }

    #[cfg(windows)]
    pub fn principales(ruta: &Path) -> Vec<String> {
        let out = Command::new("icacls").arg(ruta).output().unwrap();
        let texto = String::from_utf8_lossy(&out.stdout).to_string();
        let r = ruta.to_string_lossy().to_string();
        texto
            .lines()
            .map(|l| l.replace(&r, ""))
            .map(|l| l.trim().to_string())
            .filter(|l| l.contains(":("))
            .collect()
    }

    #[test]
    fn etiquetas() {
        for ok in ["personal", "trabajo", "a", "cuenta-2", "mi_cuenta", &"x".repeat(32)] {
            assert!(etiqueta_valida(ok), "{ok}");
        }
        for mala in ["", "Personal", "con espacio", "../x", "a/b", "a\\b", "ñandú", "x.json", &"x".repeat(33)] {
            assert!(!etiqueta_valida(mala), "{mala}");
        }
    }

    #[test]
    fn escribe_los_5_campos_que_lee_el_original_y_solo_para_el_usuario() {
        let t = CarpetaTemporal::nueva("token-escribir");
        let carpeta = t.ruta().join("sfcal");
        let p = escribir(&carpeta, "personal", &archivo("persona@ejemplo.test")).unwrap();
        let destino = ruta(&carpeta, "personal");
        let v: serde_json::Value = serde_json::from_slice(&fs::read(&destino).unwrap()).unwrap();
        let mut claves: Vec<&str> = v.as_object().unwrap().keys().map(|k| k.as_str()).collect();
        claves.sort();
        assert_eq!(claves, ["account", "client_id", "client_secret", "refresh_token", "token_uri"]);
        assert_eq!(v["account"], "persona@ejemplo.test");
        let cuentas = descubrir(&carpeta);
        assert_eq!(cuentas.len(), 1);
        assert_eq!((cuentas[0].cuenta.id.as_str(), cuentas[0].cuenta.email.as_str()), ("personal", "persona@ejemplo.test"));
        assert_eq!(cuentas[0].token.refresh_token, REFRESH);
        assert!(existe_cuenta(&carpeta, "personal"));
        assert_eq!(p, Permisos::SoloUsuario);
        #[cfg(windows)]
        {
            let pr = principales(&destino);
            assert_eq!(pr.len(), 1, "principales: {pr:?}");
            assert!(pr[0].ends_with(":(F)"), "{pr:?}");
            println!("TOKEN permisos={pr:?}");
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let modo = fs::metadata(&destino).unwrap().permissions().mode() & 0o777;
            assert_eq!(modo, 0o600, "modo: {modo:o}");
        }
        assert_eq!(fs::read_dir(&carpeta).unwrap().count(), 1);
    }

    #[test]
    fn reemplazar_y_fallo_deja_intacto_el_anterior() {
        let t = CarpetaTemporal::nueva("token-reemplazar");
        let c = t.ruta();
        escribir(c, "trabajo", &archivo("uno@ejemplo.test")).unwrap();
        escribir(c, "trabajo", &archivo("dos@ejemplo.test")).unwrap();
        assert_eq!(descubrir(c)[0].cuenta.email, "dos@ejemplo.test");
        assert_eq!(fs::read_dir(c).unwrap().count(), 1);

        let destino = c.join("token-x.json");
        fs::create_dir(&destino).unwrap();
        fs::write(destino.join("dentro.txt"), b"ANTERIOR").unwrap();
        let temporal = c.join(".token-x.tmp.abcdef");
        assert!(escribir_con(&destino, b"{}", &temporal).is_err());
        assert!(!temporal.exists(), "el temporal debió borrarse");
        assert_eq!(fs::read(destino.join("dentro.txt")).unwrap(), b"ANTERIOR");
    }

    #[test]
    fn llave_guardada_y_etiquetas_existentes() {
        let t = CarpetaTemporal::nueva("token-llave-guardada");
        let c = t.ruta();
        escribir(c, "trabajo", &archivo("t@ejemplo.test")).unwrap();
        let l = llave_guardada(c, "trabajo").unwrap();
        assert_eq!((l.client_id.as_str(), l.client_secret.as_str()), ("123-falso.apps.googleusercontent.com", SECRETO));
        assert!(llave_guardada(c, "otra").is_none());
        fs::write(c.join("token-Beta.json"), "{}").unwrap();
        assert!(etiqueta_existente_segura(c, "Beta"));
        assert!(!etiqueta_existente_segura(c, "NoExiste"));
        for mala in ["../trabajo", "a/b", "a\\b", "x:y", ""] {
            assert!(!etiqueta_existente_segura(c, mala), "{mala}");
        }
    }

    #[test]
    fn un_archivo_ilegible_no_cuenta_como_cuenta() {
        let t = CarpetaTemporal::nueva("token-ilegible");
        fs::write(t.ruta().join("token-personal.json"), "{roto").unwrap();
        assert!(!existe_cuenta(t.ruta(), "personal"));
        assert!(!existe_cuenta(t.ruta(), "otra"));
    }
}
