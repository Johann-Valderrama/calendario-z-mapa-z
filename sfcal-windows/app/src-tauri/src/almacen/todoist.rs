use std::fmt;
use std::fs;
use std::path::Path;

#[allow(dead_code)]
pub(crate) struct TokenTodoist(pub String);

impl fmt::Debug for TokenTodoist {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("TokenTodoist(<oculto>)")
    }
}

const ARCHIVO: &str = "todoist.token";

#[cfg(unix)]
fn aplicar_600(ruta: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(ruta, fs::Permissions::from_mode(0o600))
}
#[cfg(not(unix))]
fn aplicar_600(_ruta: &Path) -> std::io::Result<()> {
    Ok(())
}

#[cfg(unix)]
fn reaplicar_600(ruta: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if fs::metadata(ruta).map(|m| m.permissions().mode() & 0o777 != 0o600).unwrap_or(false) {
        let _ = aplicar_600(ruta);
    }
}
#[cfg(not(unix))]
fn reaplicar_600(_ruta: &Path) {}

pub(crate) fn leer_token(carpeta: &Path) -> Option<TokenTodoist> {
    let ruta = carpeta.join(ARCHIVO);
    let bytes = fs::read(&ruta).ok()?;
    reaplicar_600(&ruta);
    let texto = String::from_utf8(bytes).ok()?;
    let t = texto.trim();
    (!t.is_empty()).then(|| TokenTodoist(t.to_string()))
}

pub fn disponible(carpeta: &Path) -> bool {
    leer_token(carpeta).is_some()
}

pub(crate) fn guardar_token(carpeta: &Path, token: &str) -> Result<(), String> {
    let t = token.trim();
    if t.is_empty() {
        return Err("El token está vacío. Qué hacer: copia tu token de Todoist y pégalo de nuevo.".into());
    }
    if t.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("Lo pegado no parece un token: trae espacios o saltos de línea. Qué hacer: copia solo el token, sin nada más, y pégalo de nuevo.".into());
    }
    fs::create_dir_all(carpeta).map_err(|e| format!("No se pudo crear la carpeta de datos: {e}. Qué hacer: revisa que tengas permiso de escritura."))?;
    let destino = carpeta.join(ARCHIVO);
    let temporal = carpeta.join(format!("{ARCHIVO}.tmp.{}", std::process::id()));
    let r = (|| -> std::io::Result<()> {
        use std::io::Write;
        let mut op = fs::OpenOptions::new();
        op.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            op.mode(0o600);
        }
        let mut f = op.open(&temporal)?;
        f.write_all(t.as_bytes())?;
        f.sync_all()?;
        drop(f);
        fs::rename(&temporal, &destino)?;
        aplicar_600(&destino)
    })();
    if let Err(e) = r {
        let _ = fs::remove_file(&temporal);
        return Err(format!("No se pudo guardar el token: {e}. Qué hacer: revisa que la carpeta de datos permita escribir y vuelve a intentar."));
    }
    Ok(())
}

#[tauri::command]
pub fn guardar_token_todoist(carpeta: tauri::State<'_, super::Carpeta>, token: String) -> Result<(), String> {
    guardar_token(&carpeta.0, &token)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::{generar_fixture, CarpetaTemporal};

    #[test]
    fn fixture_disponible_sin_exponer_el_valor() {
        let t = CarpetaTemporal::nueva("todoist");
        generar_fixture(t.ruta());
        assert!(disponible(t.ruta()));
        let tok = leer_token(t.ruta()).unwrap();
        assert_eq!(tok.0, "FAKE-todoist-token-no-es-real");
        assert!(!format!("{tok:?}").contains("FAKE"));
        assert_eq!(serde_json::to_string(&disponible(t.ruta())).unwrap(), "true");
    }

    #[test]
    fn guardar_escribe_el_token_recortado_y_no_deja_temporales() {
        let t = CarpetaTemporal::nueva("todoist-guardar");
        guardar_token(t.ruta(), "  FAKE-token-inventado-1a \r\n").unwrap();
        assert_eq!(leer_token(t.ruta()).unwrap().0, "FAKE-token-inventado-1a");
        guardar_token(t.ruta(), "FAKE-token-inventado-2b").unwrap();
        assert_eq!(leer_token(t.ruta()).unwrap().0, "FAKE-token-inventado-2b");
        let nombres: Vec<_> = fs::read_dir(t.ruta()).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        assert_eq!(nombres, vec!["todoist.token".to_string()]);
    }

    #[test]
    fn guardar_rechaza_vacio_o_lo_que_no_parece_un_token_sin_repetir_el_valor() {
        let t = CarpetaTemporal::nueva("todoist-guardar-malo");
        for malo in ["", "   \r\n", "SECRETO-1 dos", "SECRETO-2\nlinea", "SECRETO-3\tinterno"] {
            let e = guardar_token(t.ruta(), malo).unwrap_err();
            assert!(e.contains("Qué hacer"), "el error dice qué hacer: {e}");
            assert!(!e.contains("SECRETO"), "el error no repite lo pegado: {e}");
        }
        assert!(!t.ruta().join("todoist.token").exists());
    }

    #[test]
    fn guardar_no_toca_un_token_previo_si_lo_nuevo_es_invalido() {
        let t = CarpetaTemporal::nueva("todoist-guardar-previo");
        guardar_token(t.ruta(), "FAKE-previo").unwrap();
        assert!(guardar_token(t.ruta(), "a b").is_err());
        assert_eq!(leer_token(t.ruta()).unwrap().0, "FAKE-previo");
    }

    #[cfg(unix)]
    mod permisos {
        use super::*;
        use std::os::unix::fs::PermissionsExt;
        use std::process::Command;

        fn modo(ruta: &Path) -> u32 {
            fs::metadata(ruta).unwrap().permissions().mode() & 0o777
        }

        fn crear_con_umask_022(ruta: &Path) {
            let s = Command::new("sh").arg("-c").arg("umask 022; printf '%s' FAKE-token-inventado > \"$1\"").arg("sh").arg(ruta).status().unwrap();
            assert!(s.success());
            assert_eq!(modo(ruta), 0o644, "control: con umask 022 el archivo nace en 644");        }

        #[test]
        fn leer_reaplica_600_a_un_archivo_creado_con_umask_022() {
            let t = CarpetaTemporal::nueva("todoist-600-leer");
            let ruta = t.ruta().join("todoist.token");
            crear_con_umask_022(&ruta);
            assert!(disponible(t.ruta()));
            assert_eq!(modo(&ruta), 0o600);
        }

        #[test]
        fn guardar_deja_600_nuevo_o_sobre_uno_de_644() {
            let t = CarpetaTemporal::nueva("todoist-600-guardar");
            let ruta = t.ruta().join("todoist.token");
            guardar_token(t.ruta(), "FAKE-token-inventado").unwrap();
            assert_eq!(modo(&ruta), 0o600);
            fs::remove_file(&ruta).unwrap();
            crear_con_umask_022(&ruta);
            guardar_token(t.ruta(), "FAKE-token-inventado-2").unwrap();
            assert_eq!(modo(&ruta), 0o600);
        }
    }

    #[test]
    fn ausente_vacio_o_ilegible_es_no_disponible() {
        let t = CarpetaTemporal::nueva("todoist-no");
        assert!(!disponible(t.ruta()));
        fs::write(t.ruta().join("todoist.token"), " \r\n\t ").unwrap();
        assert!(!disponible(t.ruta()));
        fs::write(t.ruta().join("todoist.token"), [0xff, 0xfe, 0x41]).unwrap();
        assert!(!disponible(t.ruta()));
    }
}
