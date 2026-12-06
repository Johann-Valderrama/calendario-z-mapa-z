pub(crate) mod config;
mod error;
mod flujo;
mod llave;
mod navegador;
mod token;

use crate::almacen::Carpeta;
use error::ErrorConectar;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Manager, State};

const ENLACE_LLAVE: &str = "https://console.cloud.google.com/auth/overview/personal";
const ENLACE_CALENDARIO: &str = "https://console.cloud.google.com/flows/enableapi?apiid=calendar-json.googleapis.com";
const LIMITE_PERMISO: Duration = Duration::from_secs(5 * 60);

#[derive(Default)]
struct Sesion {
    desde: Option<SystemTime>,
    llave: Option<llave::Llave>,
    ruta_llave: Option<PathBuf>,
    pendiente: Option<(String, llave::Llave, flujo::Tokens)>,
    cancelar: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct EstadoConectar(Mutex<Sesion>);

impl EstadoConectar {
    fn sesion(&self) -> std::sync::MutexGuard<'_, Sesion> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Serialize, Debug)]
pub struct LlaveVista {
    pub nombre: String,
}

#[derive(Serialize, Debug)]
pub struct CuentaConectada {
    pub etiqueta: String,
    pub email: String,
    pub permisos: token::Permisos,
}

fn args() -> Vec<String> {
    std::env::args().collect()
}

fn cliente() -> &'static reqwest::Client {
    static C: OnceLock<reqwest::Client> = OnceLock::new();
    C.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .redirect(reqwest::redirect::Policy::none())
            .user_agent("sfcal")
            .build()
            .expect("no se pudo crear el cliente HTTP")
    })
}

#[tauri::command]
pub async fn conectar_revisar_red() -> Result<(), ErrorConectar> {
    let ep = config::endpoints(&args());
    cliente().get(&ep.red).send().await.map(|_| ()).map_err(|e| ErrorConectar::new("sin-red", flujo::texto_red(&e, &[])))
}

#[tauri::command]
pub fn conectar_abrir_enlace(cual: String) -> Result<(), ErrorConectar> {
    let url = match cual.as_str() {
        "llave" => ENLACE_LLAVE,
        "calendario" => ENLACE_CALENDARIO,
        otro => return Err(ErrorConectar::new("navegador", format!("enlace desconocido: {otro:?}"))),
    };
    navegador::abrir(url, config::navegador_de_prueba(&args()).as_deref()).map_err(|e| ErrorConectar::new("navegador", e))
}

#[tauri::command]
pub fn conectar_vigilar_descargas(estado: State<'_, EstadoConectar>) {
    let mut s = estado.sesion();
    s.desde = Some(SystemTime::now());
    s.llave = None;
    s.ruta_llave = None;
}

#[tauri::command]
pub fn conectar_buscar_llave(
    app: AppHandle,
    estado: State<'_, EstadoConectar>,
    cualquiera: bool,
) -> Result<Option<LlaveVista>, ErrorConectar> {
    let dir = config::descargas_de_prueba(&args())
        .or_else(|| app.path().download_dir().ok())
        .ok_or_else(|| ErrorConectar::new("sin-llave", "no encontré la carpeta Descargas"))?;
    let mut s = estado.sesion();
    let desde = if cualquiera { None } else { Some(*s.desde.get_or_insert_with(SystemTime::now)) };
    Ok(llave::buscar(&dir, desde)?.map(|(ruta, l)| {
        let nombre = llave::nombre_corto(&ruta);
        s.llave = Some(l);
        s.ruta_llave = Some(ruta);
        LlaveVista { nombre }
    }))
}

#[tauri::command]
pub fn conectar_usar_llave_guardada(
    carpeta: State<'_, Carpeta>,
    estado: State<'_, EstadoConectar>,
    etiqueta: String,
) -> bool {
    if !token::etiqueta_existente_segura(&carpeta.0, &etiqueta) {
        return false;
    }
    let Some(l) = token::llave_guardada(&carpeta.0, &etiqueta) else { return false };
    let mut s = estado.sesion();
    s.llave = Some(l);
    s.ruta_llave = None;
    true
}

#[tauri::command]
pub async fn conectar_dar_permiso(
    carpeta: State<'_, Carpeta>,
    estado: State<'_, EstadoConectar>,
    etiqueta: String,
    reemplazar: bool,
) -> Result<CuentaConectada, ErrorConectar> {
    let dir = carpeta.0.clone();
    if !(token::etiqueta_valida(&etiqueta) || reemplazar && token::etiqueta_existente_segura(&dir, &etiqueta)) {
        return Err(ErrorConectar::new("etiqueta-invalida", "solo minúsculas, números, - y _, hasta 32"));
    }
    if !reemplazar && token::existe_cuenta(&dir, &etiqueta) {
        return Err(ErrorConectar::new("etiqueta-existe", format!("ya hay una cuenta \"{etiqueta}\"")));
    }
    let (l, cancelar) = {
        let mut s = estado.sesion();
        let Some(l) = s.llave.as_ref() else {
            return Err(ErrorConectar::new("sin-llave", "todavía no hay llave"));
        };
        let l = llave::Llave { client_id: l.client_id.clone(), client_secret: l.client_secret.clone() };
        s.cancelar.store(true, Ordering::Relaxed);
        s.cancelar = Arc::default();
        s.pendiente = None;
        (l, s.cancelar.clone())
    };
    let a = args();
    let ep = config::endpoints(&a);
    let prueba = config::navegador_de_prueba(&a);
    let tokens = flujo::conectar(cliente(), &ep, &l, cancelar, LIMITE_PERMISO, |u| navegador::abrir(u, prueba.as_deref())).await?;
    terminar(&dir, &ep, &estado, etiqueta, l, tokens).await
}

#[tauri::command]
pub async fn conectar_reintentar_cuenta(
    carpeta: State<'_, Carpeta>,
    estado: State<'_, EstadoConectar>,
) -> Result<CuentaConectada, ErrorConectar> {
    let Some((etiqueta, l, tokens)) = estado.sesion().pendiente.take() else {
        return Err(ErrorConectar::new("sin-llave", "no hay un permiso pendiente: vuelve a dar permiso"));
    };
    terminar(&carpeta.0.clone(), &config::endpoints(&args()), &estado, etiqueta, l, tokens).await
}

async fn terminar(
    dir: &Path,
    ep: &config::Endpoints,
    estado: &EstadoConectar,
    etiqueta: String,
    l: llave::Llave,
    tokens: flujo::Tokens,
) -> Result<CuentaConectada, ErrorConectar> {
    let r = match flujo::calendario_primario(cliente(), ep, &tokens.access_token).await {
        Ok(email) => token::escribir(
            dir,
            &etiqueta,
            &token::ArchivoNuevo {
                client_id: &l.client_id,
                client_secret: &l.client_secret,
                refresh_token: &tokens.refresh_token,
                token_uri: &ep.token,
                account: &email,
            },
        )
        .map(|permisos| (email, permisos))
        .map_err(|e| ErrorConectar::new("disco", error::limpiar(&format!("no pude guardar el permiso: {e}"), &[]))),
        Err(e) => Err(e),
    };
    let mut s = estado.sesion();
    match r {
        Ok((email, permisos)) => {
            s.llave = None;
            s.pendiente = None;
            Ok(CuentaConectada { etiqueta, email, permisos })
        }
        Err(e) => {
            s.pendiente = Some((etiqueta, l, tokens));
            Err(e)
        }
    }
}

#[tauri::command]
pub fn conectar_cancelar(estado: State<'_, EstadoConectar>) {
    estado.sesion().cancelar.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub fn conectar_olvidar(estado: State<'_, EstadoConectar>) {
    let mut s = estado.sesion();
    s.cancelar.store(true, Ordering::Relaxed);
    *s = Sesion::default();
}

#[tauri::command]
pub fn conectar_borrar_llave(estado: State<'_, EstadoConectar>) -> Result<(), ErrorConectar> {
    let Some(ruta) = estado.sesion().ruta_llave.take() else {
        return Err(ErrorConectar::new("sin-llave", "no hay una llave importada que borrar"));
    };
    if !ruta.file_name().and_then(|n| n.to_str()).is_some_and(llave::nombre_de_llave) {
        return Err(ErrorConectar::new("sin-llave", "ese archivo no es una llave"));
    }
    std::fs::remove_file(&ruta).map_err(|e| ErrorConectar::new("disco", format!("no pude borrar la llave: {e}")))
}
