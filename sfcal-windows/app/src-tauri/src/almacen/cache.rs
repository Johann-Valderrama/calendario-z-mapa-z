use indexmap::IndexMap;
use serde::{Deserialize, Serialize, Serializer};
use serde_json::Value;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use super::atomico::escribir_atomico;

fn ser_fecha<S: Serializer>(v: &f64, s: S) -> Result<S::Ok, S::Error> {
    if v.fract() == 0.0 && v.abs() < 9_007_199_254_740_992.0 {
        s.serialize_i64(*v as i64)
    } else {
        s.serialize_f64(*v)
    }
}

fn ser_fecha_opt<S: Serializer>(v: &Option<f64>, s: S) -> Result<S::Ok, S::Error> {
    match v {
        Some(x) => ser_fecha(x, s),
        None => s.serialize_none(),
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CalendarioCache {
    pub id: String,
    pub account_id: String,
    pub summary: String,
    pub bg_color_hex: String,
    pub fg_color_hex: String,
    pub access_role: String,
    pub is_primary: bool,
    #[serde(flatten)]
    pub extra: IndexMap<String, Value>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EventoCache {
    pub id: String,
    pub calendar_id: String,
    pub account_id: String,
    pub summary: String,
    #[serde(serialize_with = "ser_fecha")]
    pub start: f64,
    #[serde(serialize_with = "ser_fecha")]
    pub end: f64,
    pub is_all_day: bool,
    pub status: String,
    pub pending: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recurring_event_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etag: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "ser_fecha_opt")]
    pub updated: Option<f64>,
    #[serde(flatten)]
    pub extra: IndexMap<String, Value>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EstadoCache {
    pub calendars: Vec<CalendarioCache>,
    pub events: IndexMap<String, Vec<EventoCache>>,
    pub sync_tokens: IndexMap<String, String>,
    pub hidden_calendar_ids: Vec<String>,
    #[serde(serialize_with = "ser_fecha")]
    pub saved_at: f64,
    #[serde(flatten)]
    pub extra: IndexMap<String, Value>,
}

pub fn ruta_cache(carpeta: &Path) -> PathBuf {
    carpeta.join("cache").join("state.json")
}

const QUE_HACER: &str = "Qué hacer: la caché es solo un espejo para pintar en frío (C-3.1); borra o renombra ese \
archivo y la app arranca sin caché y la rehace en el próximo sync.";

pub fn leer(carpeta: &Path) -> Result<Option<EstadoCache>, String> {
    let ruta = ruta_cache(carpeta);
    let bytes = match fs::read(&ruta) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => {
            return Err(format!(
                "No se pudo abrir la caché {}: {e}. Qué hacer: revisa que el archivo no esté bloqueado por otro \
                 programa y que tu usuario pueda leer la carpeta.",
                ruta.display()
            ))
        }
    };
    desde_bytes(&bytes).map(Some).map_err(|detalle| {
        format!("La caché {} no es válida: {detalle}. {QUE_HACER}", ruta.display())
    })
}

pub fn desde_bytes(bytes: &[u8]) -> Result<EstadoCache, String> {
    match serde_json::from_slice::<EstadoCache>(bytes) {
        Ok(e) => Ok(e),
        Err(err) => Err(diagnosticar(bytes).unwrap_or_else(|| err.to_string())),
    }
}

pub fn escribir(carpeta: &Path, estado: &EstadoCache) -> Result<(), String> {
    let ruta = ruta_cache(carpeta);
    let datos = serde_json::to_vec(estado).map_err(|e| format!("No se pudo serializar la caché: {e}."))?;
    escribir_atomico(&ruta, &datos, "state").map_err(|e| {
        format!(
            "No se pudo guardar la caché en {}: {e}. El archivo anterior quedó intacto. Qué hacer: revisa que haya \
             espacio en disco y permiso de escritura en la carpeta de datos; la app sigue funcionando sin guardar.",
            ruta.display()
        )
    })
}

fn tipo(v: &Value) -> &'static str {
    match v {
        Value::Null => "null",
        Value::Bool(_) => "booleano",
        Value::Number(_) => "número",
        Value::String(_) => "texto",
        Value::Array(_) => "array",
        Value::Object(_) => "objeto",
    }
}

fn diagnosticar(bytes: &[u8]) -> Option<String> {
    if bytes.iter().all(|b| b.is_ascii_whitespace()) {
        return Some("el archivo está vacío (0 bytes de JSON)".into());
    }
    let raiz: Value = match serde_json::from_slice(bytes) {
        Ok(v) => v,
        Err(e) => return Some(format!("no es JSON válido, probablemente truncado o corrupto ({e})")),
    };
    let Value::Object(raiz) = raiz else {
        return Some(format!(
            "la raíz es {} y debe ser un objeto con calendars, events, syncTokens, hiddenCalendarIds y savedAt",
            tipo(&raiz)
        ));
    };
    for clave in ["calendars", "events", "syncTokens", "hiddenCalendarIds", "savedAt"] {
        if !raiz.contains_key(clave) {
            return Some(format!("falta la clave obligatoria `{clave}` en la raíz"));
        }
    }
    match &raiz["calendars"] {
        Value::Array(cals) => {
            for (i, c) in cals.iter().enumerate() {
                if let Some(m) = revisar_campos(c, CAMPOS_CALENDARIO) {
                    return Some(format!("calendars[{i}]{}: {m}", id_de(c)));
                }
                if let Err(e) = serde_json::from_value::<CalendarioCache>(c.clone()) {
                    return Some(format!("calendars[{i}]{}: {e}", id_de(c)));
                }
            }
        }
        v => return Some(format!("`calendars` es {} y debe ser un array", tipo(v))),
    }
    match &raiz["events"] {
        Value::Object(por_cal) => {
            for (cal, lista) in por_cal {
                let Value::Array(lista) = lista else {
                    return Some(format!("events[\"{cal}\"] es {} y debe ser un array de eventos", tipo(lista)));
                };
                for (i, ev) in lista.iter().enumerate() {
                    if let Some(m) = revisar_campos(ev, CAMPOS_EVENTO) {
                        return Some(format!("events[\"{cal}\"][{i}]{}: {m}", id_de(ev)));
                    }
                    if let Err(e) = serde_json::from_value::<EventoCache>(ev.clone()) {
                        return Some(format!("events[\"{cal}\"][{i}]{}: {e}", id_de(ev)));
                    }
                }
            }
        }
        v => return Some(format!("`events` es {} y debe ser un objeto id de calendario → eventos", tipo(v))),
    }
    if let Err(e) = serde_json::from_value::<IndexMap<String, String>>(raiz["syncTokens"].clone()) {
        return Some(format!("`syncTokens` debe ser un objeto id de calendario → texto: {e}"));
    }
    if let Err(e) = serde_json::from_value::<Vec<String>>(raiz["hiddenCalendarIds"].clone()) {
        return Some(format!("`hiddenCalendarIds` debe ser un array de textos: {e}"));
    }
    match &raiz["savedAt"] {
        Value::Number(_) => {}
        Value::String(s) => {
            return Some(format!(
                "la fecha `savedAt` es texto (\"{s}\") y en state.json las fechas son números (segundos desde \
                 2001-01-01 UTC, C-3.8)"
            ))
        }
        v => return Some(format!("`savedAt` es {} y debe ser un número", tipo(v))),
    }
    None
}

#[derive(Clone, Copy)]
enum Tipo {
    Texto,
    Booleano,
    Fecha,
}

const CAMPOS_CALENDARIO: &[(&str, Tipo, bool)] = &[
    ("id", Tipo::Texto, true),
    ("accountId", Tipo::Texto, true),
    ("summary", Tipo::Texto, true),
    ("bgColorHex", Tipo::Texto, true),
    ("fgColorHex", Tipo::Texto, true),
    ("accessRole", Tipo::Texto, true),
    ("isPrimary", Tipo::Booleano, true),
];

const CAMPOS_EVENTO: &[(&str, Tipo, bool)] = &[
    ("id", Tipo::Texto, true),
    ("calendarId", Tipo::Texto, true),
    ("accountId", Tipo::Texto, true),
    ("summary", Tipo::Texto, true),
    ("start", Tipo::Fecha, true),
    ("end", Tipo::Fecha, true),
    ("isAllDay", Tipo::Booleano, true),
    ("status", Tipo::Texto, true),
    ("pending", Tipo::Booleano, true),
    ("recurringEventId", Tipo::Texto, false),
    ("etag", Tipo::Texto, false),
    ("notes", Tipo::Texto, false),
    ("location", Tipo::Texto, false),
    ("updated", Tipo::Fecha, false),
];

fn revisar_campos(v: &Value, campos: &[(&str, Tipo, bool)]) -> Option<String> {
    let Value::Object(o) = v else {
        return Some(format!("es {} y debe ser un objeto", tipo(v)));
    };
    for &(campo, t, obligatorio) in campos {
        let valor = match o.get(campo) {
            None if obligatorio => return Some(format!("falta el campo obligatorio `{campo}`")),
            None => continue,
            Some(Value::Null) if !obligatorio => continue,
            Some(x) => x,
        };
        let ok = match t {
            Tipo::Texto => valor.is_string(),
            Tipo::Booleano => valor.is_boolean(),
            Tipo::Fecha => valor.is_number(),
        };
        if ok {
            continue;
        }
        return Some(match (t, valor) {
            (Tipo::Fecha, Value::String(s)) => format!(
                "la fecha `{campo}` es texto (\"{s}\") y en state.json las fechas son números (segundos desde \
                 2001-01-01 UTC, C-3.8)"
            ),
            (Tipo::Fecha, _) => format!("la fecha `{campo}` es {} y debe ser un número", tipo(valor)),
            (Tipo::Texto, _) => format!("el campo `{campo}` es {} y debe ser texto", tipo(valor)),
            (Tipo::Booleano, _) => format!("el campo `{campo}` es {} y debe ser booleano (true/false)", tipo(valor)),
        });
    }
    None
}

fn id_de(v: &Value) -> String {
    match v.get("id").and_then(Value::as_str) {
        Some(id) => format!(" (id \"{id}\")"),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::almacen::prueba::{generar_fixture, CarpetaTemporal};

    fn fixture() -> (CarpetaTemporal, Vec<u8>) {
        let t = CarpetaTemporal::nueva("cache");
        generar_fixture(t.ruta());
        let b = fs::read(ruta_cache(t.ruta())).unwrap();
        (t, b)
    }

    #[test]
    fn ida_y_vuelta_del_fixture_es_identica_byte_a_byte() {
        let (t, original) = fixture();
        let estado = leer(t.ruta()).unwrap().expect("hay caché");
        let n_eventos: usize = estado.events.values().map(Vec::len).sum();
        escribir(t.ruta(), &estado).unwrap();
        let reescrito = fs::read(ruta_cache(t.ruta())).unwrap();
        let a: Value = serde_json::from_slice(&original).unwrap();
        let b: Value = serde_json::from_slice(&reescrito).unwrap();
        assert_eq!(a, b, "igualdad profunda (mismos campos, tipos y números)");
        assert_eq!(original, reescrito, "mismos bytes");
        println!(
            "IDA_Y_VUELTA fixture bytes={} identicos=true calendarios={} eventos={n_eventos}",
            original.len(),
            estado.calendars.len()
        );
        assert_eq!(fs::read_dir(t.ruta().join("cache")).unwrap().count(), 1);
    }

    #[test]
    fn ida_y_vuelta_conserva_campos_desconocidos_y_fracciones() {
        let (t, original) = fixture();
        let mut v: Value = serde_json::from_slice(&original).unwrap();
        v["campoFuturo"] = serde_json::json!({ "lista": [1, 2.5, "x", null], "anidado": { "b": true } });
        v["calendars"][0]["colorId"] = serde_json::json!("7");
        let primer_cal = v["calendars"][0]["id"].as_str().unwrap().to_string();
        let ev = &mut v["events"][&primer_cal][0];
        ev["attendees"] = serde_json::json!([{ "email": "a@ejemplo.test", "optional": false }]);
        ev["updated"] = serde_json::json!(786_997_800.123_456_f64);
        ev["start"] = serde_json::json!(786_997_800.5_f64);
        v["savedAt"] = serde_json::json!(-63_114_076_800_i64);
        fs::write(ruta_cache(t.ruta()), serde_json::to_vec(&v).unwrap()).unwrap();

        let estado = leer(t.ruta()).unwrap().unwrap();
        assert!(estado.extra.contains_key("campoFuturo"));
        escribir(t.ruta(), &estado).unwrap();
        let b: Value = serde_json::from_slice(&fs::read(ruta_cache(t.ruta())).unwrap()).unwrap();
        assert_eq!(v, b);
        println!("IDA_Y_VUELTA desconocidos raiz+calendario+evento, fracciones y distantPast: iguales");
    }

    fn rota(nombre: &str, bytes: &[u8], debe_decir: &[&str]) {
        let t = CarpetaTemporal::nueva(&format!("rota-{nombre}"));
        fs::create_dir_all(t.ruta().join("cache")).unwrap();
        fs::write(ruta_cache(t.ruta()), bytes).unwrap();
        let err = leer(t.ruta()).expect_err("debe fallar");
        for d in debe_decir {
            assert!(err.contains(d), "[{nombre}] el mensaje no dice «{d}»: {err}");
        }
        assert!(err.contains("Qué hacer"), "[{nombre}] sin instrucción: {err}");
        println!("ROTA {nombre}: {err}");
    }

    #[test]
    fn cinco_caches_rotas_dan_error_claro() {
        let (_t, original) = fixture();
        let txt = String::from_utf8(original.clone()).unwrap();

        rota("truncado", &original[..original.len() / 2], &["no es JSON válido", "truncado"]);

        let tipo_cambiado = txt.replacen("\"isPrimary\":true", "\"isPrimary\":1", 1);
        assert_ne!(tipo_cambiado, txt);
        rota("tipo-cambiado", tipo_cambiado.as_bytes(), &["calendars[0]", "el campo `isPrimary` es número y debe ser booleano"]);

        let mut v: Value = serde_json::from_slice(&original).unwrap();
        let cal = v["calendars"][3]["id"].as_str().unwrap().to_string();
        v["events"][&cal][0]["start"] = serde_json::json!("2026-12-07T08:00:00-05:00");
        rota("fecha-en-texto", &serde_json::to_vec(&v).unwrap(), &["la fecha `start` es texto", "C-3.8", &cal]);

        rota("vacio", b"", &["está vacío"]);
        rota("raiz-no-objeto", b"[1,2,3]", &["la raíz es array", "debe ser un objeto"]);

        let sin_pending = txt.replacen(",\"pending\":false", "", 1);
        rota("sin-pending", sin_pending.as_bytes(), &["falta el campo obligatorio `pending`"]);
    }

    #[test]
    fn sin_archivo_es_none() {
        let t = CarpetaTemporal::nueva("cache-ausente");
        assert_eq!(leer(t.ruta()).unwrap(), None);
    }
}
