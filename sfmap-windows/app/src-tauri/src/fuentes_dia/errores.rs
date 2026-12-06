use super::http::ErrorHttp;

pub enum Servicio {
    GoogleLlave,
    Google,
    Todoist,
}

pub fn de_http(servicio: Servicio, e: &ErrorHttp, donde_token: &str) -> String {
    let codigo = match e {
        ErrorHttp::Red(m) => return m.clone(),
        ErrorHttp::Codigo(c) => *c,
    };
    let que_hacer = match (&servicio, codigo) {
        (Servicio::GoogleLlave, 400 | 401) => "Google rechazó la llave de esa cuenta; vuelve a conectar la cuenta en Calendario Z".to_string(),
        (Servicio::Google, 401 | 403) => "Google negó el acceso al calendario; vuelve a conectar la cuenta en Calendario Z".to_string(),
        (Servicio::Google, 404) => "Google no encontró el calendario; puede que lo hayan borrado".to_string(),
        (Servicio::Todoist, 401 | 403) => format!("Todoist rechazó el token; revisa TODOIST_API_TOKEN (variable de entorno o {donde_token})"),
        (Servicio::Todoist, 404) => "Todoist no encuentra esa tarea; puede que ya esté cerrada o borrada".to_string(),
        (s, 429) => format!("{} pide esperar; Mapa Z reintenta en la próxima lectura", nombre(s)),
        (s, 500..=599) => format!("{} no responde por ahora; Mapa Z reintenta en la próxima lectura", nombre(s)),
        _ => return format!("HTTP {codigo}"),
    };
    format!("HTTP {codigo}: {que_hacer}")
}

fn nombre(s: &Servicio) -> &'static str {
    match s {
        Servicio::GoogleLlave | Servicio::Google => "Google",
        Servicio::Todoist => "Todoist",
    }
}
