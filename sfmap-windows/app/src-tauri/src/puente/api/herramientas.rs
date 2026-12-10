use super::comun::{base36, parte_de_clave};
use serde_json::{json, Value};
use std::sync::OnceLock;

const FUENTE: &str = include_str!("../../../../src/features/puente-agentes/herramientas.json");

pub fn catalogo() -> &'static Value {
    static C: OnceLock<Value> = OnceLock::new();
    C.get_or_init(|| serde_json::from_str(FUENTE).expect("herramientas.json no es JSON"))
}

pub fn version_contrato() -> &'static str {
    catalogo()["version_contrato"].as_str().unwrap_or("1.0")
}

pub fn todas() -> impl Iterator<Item = &'static Value> {
    catalogo()["herramientas"].as_array().into_iter().flatten()
}

pub fn buscar(nombre: &str) -> Option<&'static Value> {
    todas().find(|h| h["nombre"] == nombre)
}

pub fn alcance(h: &Value) -> &str {
    h["alcance"].as_str().unwrap_or("escribir")
}

pub fn lleva_clave(h: &Value) -> bool {
    h["lleva_clave"].as_bool().unwrap_or(false)
}

pub fn con_clave(nombre: &str) -> bool {
    buscar(nombre).is_some_and(lleva_clave)
}

fn sin_clave(esquema: &Value) -> Value {
    let mut e = esquema.clone();
    if let Some(p) = e.get_mut("properties").and_then(Value::as_object_mut) {
        p.remove("clave");
    }
    e
}

pub const PATRON_CLAVE: &str = r"^[^\s\x00-\x1f\x7f](?:[^\x00-\x1f\x7f]*[^\s\x00-\x1f\x7f])?$";

fn a_componentes(mut esquema: Value, schemas: &mut serde_json::Map<String, Value>) -> Value {
    if let Some(Value::Object(defs)) = esquema.as_object_mut().and_then(|m| m.remove("$defs")) {
        schemas.extend(defs);
    }
    reescribir_refs(&mut esquema);
    esquema
}

fn reescribir_refs(v: &mut Value) {
    match v {
        Value::Object(m) => {
            if let Some(Value::String(r)) = m.get_mut("$ref") {
                if let Some(n) = r.strip_prefix("#/$defs/") {
                    *r = format!("#/components/schemas/{n}");
                }
            }
            m.values_mut().for_each(reescribir_refs);
        }
        Value::Array(a) => a.iter_mut().for_each(reescribir_refs),
        _ => {}
    }
}

pub fn openapi(puerto: u16) -> Value {
    let error = json!({
        "type": "object",
        "required": ["error", "id_correlacion"],
        "properties": {
            "error": { "type": "object", "required": ["codigo", "mensaje", "que_hacer"], "properties": {
                "codigo": { "type": "string" }, "mensaje": { "type": "string" }, "que_hacer": { "type": "string" }, "detalles": { "type": "object" } } },
            "id_correlacion": { "type": "string" }
        }
    });
    let mut paths = serde_json::Map::new();
    let mut schemas = serde_json::Map::new();
    for h in todas() {
        let nombre = h["nombre"].as_str().unwrap_or_default();
        let mut parametros = vec![];
        if lleva_clave(h) {
            parametros.push(json!({ "name": "Idempotency-Key", "in": "header", "required": false, "schema": { "type": "string", "minLength": 1, "maxLength": 200, "pattern": PATRON_CLAVE },
                "description": "Clave por cliente, dura 24 h. Misma clave y mismos argumentos devuelve el resultado guardado con repetida: true; otros argumentos, CLAVE_REUSADA. Sin ella la API genera una y la devuelve en `clave`: la misma llamada repetida dentro de 10 minutos cuenta como una. Con ensayar: true no se gasta." }));
        }
        paths.insert(format!("/v1/{nombre}"), json!({ "post": {
            "operationId": nombre,
            "summary": h["anotaciones"]["title"],
            "description": h["descripcion"],
            "security": [{ "token": [] }],
            "x-alcance": alcance(h),
            "parameters": parametros,
            "requestBody": { "required": true, "content": { "application/json": { "schema": a_componentes(sin_clave(&h["parametros"]), &mut schemas) } } },
            "responses": {
                "200": { "description": "Resultado. sfmap_crear y sfmap_cambiar traen resultado (confirmado, incierto o ensayo), repetida, clave e id_correlacion." },
                "default": { "description": "Error con qué hacer.", "content": { "application/json": { "schema": error } } }
            }
        }}));
    }
    json!({
        "openapi": "3.1.0",
        "info": { "title": "API local de Mapa Z", "version": version_contrato(),
            "description": "La sirve Mapa Z abierto solo en 127.0.0.1. El token y el puerto están en api.json, en la carpeta de datos de Mapa Z (o en la de --local-dir); los tokens vencen a las 12 h o al reiniciar la app, y el puerto cambia en cada arranque: ante un 401 o una conexión rechazada, relee api.json y repite. Toda respuesta trae id_correlacion. La ruta no lleva consulta (?…) y el cuerpo va con Content-Length, sin Transfer-Encoding." },
        "servers": [{ "url": format!("http://127.0.0.1:{puerto}") }],
        "components": { "securitySchemes": { "token": { "type": "http", "scheme": "bearer" } }, "schemas": schemas },
        "paths": paths
    })
}

pub fn herramientas_mcp() -> Vec<Value> {
    todas()
        .map(|h| json!({ "name": h["nombre"], "title": h["anotaciones"]["title"], "description": h["descripcion"], "inputSchema": h["parametros"], "annotations": h["anotaciones"] }))
        .collect()
}

fn prefijo(e: &Value) -> Option<String> {
    Some(match e.get("tipo")?.as_str()? {
        "nota" => "sticky".into(),
        "texto" => "text".into(),
        "figura" => e.get("forma")?.as_str()?.to_string(),
        "seccion" => "section".into(),
        "tabla" => "table".into(),
        "codigo" => "code".into(),
        "conector" => "conn".into(),
        "imagen" => "img".into(),
        "tinta" => "ink".into(),
        _ => return None,
    })
}

pub fn ids_previstos(semilla: &str, elementos: &Value) -> Vec<String> {
    let a = parte_de_clave(semilla);
    elementos
        .as_array()
        .into_iter()
        .flatten()
        .enumerate()
        .filter_map(|(i, e)| prefijo(e).map(|p| format!("{p}-{a}-{}", base36(i as u64))))
        .collect()
}

pub fn previstos(nombre: &str, semilla: &str, args: &Value) -> Vec<String> {
    if nombre == "sfmap_cambiar" {
        return args["cambios"].as_array().into_iter().flatten().filter_map(|c| c["id"].as_str().map(String::from)).collect();
    }
    if nombre == "sfmap_borrar" {
        return args["ids"].as_array().into_iter().flatten().filter_map(|c| c.as_str().map(String::from)).collect();
    }
    ids_previstos(semilla, &args["elementos"])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn refs(v: &Value, out: &mut Vec<String>) {
        match v {
            Value::Object(m) => {
                if let Some(r) = m.get("$ref").and_then(Value::as_str) {
                    out.push(r.to_string());
                }
                m.values().for_each(|x| refs(x, out));
            }
            Value::Array(a) => a.iter().for_each(|x| refs(x, out)),
            _ => {}
        }
    }

    #[test]
    fn cada_ref_del_openapi_resuelve_dentro_del_documento() {
        let doc = openapi(1);
        let mut todas = vec![];
        refs(&doc, &mut todas);
        assert!(!todas.is_empty());
        for r in todas {
            let puntero = r.strip_prefix('#').unwrap_or_else(|| panic!("ref externa {r}"));
            assert!(doc.pointer(puntero).is_some_and(Value::is_object), "{r} no resuelve");
        }
        assert!(doc.pointer("/components/schemas/punto").is_some());
        assert!(serde_json::to_string(&doc).unwrap().find("\"$defs\"").is_none());
    }

    #[test]
    fn el_patron_de_la_clave_es_el_mismo_en_el_openapi_y_en_tools_list() {
        let crear = buscar("sfmap_crear").unwrap();
        assert_eq!(crear["parametros"]["properties"]["clave"]["pattern"].as_str(), Some(PATRON_CLAVE));
        let cab = &openapi(1)["paths"]["/v1/sfmap_crear"]["post"]["parameters"][0]["schema"]["pattern"];
        assert_eq!(cab.as_str(), Some(PATRON_CLAVE));
    }

    #[test]
    fn nueve_herramientas_con_sus_marcas() {
        let mcp = herramientas_mcp();
        let nombres: Vec<&str> = mcp.iter().map(|h| h["name"].as_str().unwrap()).collect();
        assert_eq!(nombres, ["sfmap_estado", "sfmap_mapas", "sfmap_leer", "sfmap_seleccion", "sfmap_abrir", "sfmap_crear", "sfmap_cambiar", "sfmap_borrar", "sfmap_ver"]);
        assert_eq!((mcp[8]["annotations"]["readOnlyHint"].as_bool(), mcp[8]["annotations"]["destructiveHint"].as_bool()), (Some(true), Some(false)));
        for h in &mcp[..4] {
            assert_eq!(h["annotations"]["readOnlyHint"], true);
        }
        assert!(mcp[..7].iter().all(|h| h["annotations"]["destructiveHint"] == false));
        assert_eq!(mcp[7]["annotations"]["destructiveHint"], true);
        assert_eq!(mcp[7]["annotations"]["idempotentHint"], true);
        assert_eq!(mcp[5]["annotations"]["idempotentHint"], true);
        assert_eq!(mcp[6]["annotations"]["idempotentHint"], true);
        assert_eq!(mcp[6]["annotations"]["readOnlyHint"], false);
        assert!(mcp.iter().all(|h| h["inputSchema"]["additionalProperties"] == false));
        assert!(mcp.iter().all(|h| h["description"].as_str().unwrap().contains("No la uses")));
    }

    #[test]
    fn solo_la_imagen_lleva_ruta_y_ningun_parametro_es_archivo_o_url() {
        let texto = FUENTE.to_lowercase();
        for p in ["\"archivo\"", "\"url\"", "\"path\"", "\"file\""] {
            assert!(!texto.contains(p), "{p}");
        }
        assert_eq!(texto.matches("\"ruta\"").count(), 1);
        let variantes = buscar("sfmap_crear").unwrap()["parametros"]["properties"]["elementos"]["items"]["oneOf"].as_array().unwrap();
        let con_ruta: Vec<&Value> = variantes.iter().filter(|v| v["properties"].get("ruta").is_some()).collect();
        assert_eq!(con_ruta.len(), 1);
        assert_eq!(con_ruta[0]["properties"]["tipo"]["const"], "imagen");
    }

    #[test]
    fn alcances_y_clave() {
        assert_eq!(alcance(buscar("sfmap_leer").unwrap()), "leer");
        assert_eq!(alcance(buscar("sfmap_abrir").unwrap()), "escribir");
        assert!(!lleva_clave(buscar("sfmap_abrir").unwrap()));
        assert!(lleva_clave(buscar("sfmap_crear").unwrap()));
        assert!(con_clave("sfmap_cambiar") && !con_clave("sfmap_leer") && !con_clave("nada"));
        assert_eq!(alcance(buscar("sfmap_cambiar").unwrap()), "escribir");
        let o = openapi(1234);
        assert_eq!(o["paths"].as_object().unwrap().len(), 9);
        assert_eq!(alcance(buscar("sfmap_ver").unwrap()), "leer");
        assert!(!con_clave("sfmap_ver"));
        assert_eq!(alcance(buscar("sfmap_borrar").unwrap()), "escribir");
        assert!(con_clave("sfmap_borrar"));
        assert_eq!(o["paths"]["/v1/sfmap_borrar"]["post"]["parameters"][0]["name"], "Idempotency-Key");
        assert_eq!(o["paths"]["/v1/sfmap_cambiar"]["post"]["parameters"][0]["name"], "Idempotency-Key");
        assert_eq!(o["paths"]["/v1/sfmap_crear"]["post"]["parameters"][0]["name"], "Idempotency-Key");
        assert_eq!(o["paths"]["/v1/sfmap_abrir"]["post"]["parameters"], json!([]));
    }

    #[test]
    fn los_ids_previstos_siguen_el_formato_del_original() {
        let s = "0".repeat(64);
        let el = json!([{ "tipo": "figura", "forma": "rect" }, { "tipo": "conector" }, { "tipo": "nota" }, { "tipo": "imagen" }, { "tipo": "tinta" }]);
        assert_eq!(ids_previstos(&s, &el), ["rect-00000000-0", "conn-00000000-1", "sticky-00000000-2", "img-00000000-3", "ink-00000000-4"]);
    }

    #[test]
    fn los_previstos_de_cambiar_son_los_ids_que_pidio() {
        let s = "0".repeat(64);
        let args = json!({ "pagina": "p", "cambios": [{ "id": "a", "x": 1 }, { "id": "b", "texto": "t" }] });
        assert_eq!(previstos("sfmap_cambiar", &s, &args), ["a", "b"]);
        assert_eq!(previstos("sfmap_borrar", &s, &json!({ "pagina": "p", "ids": ["x", "y"] })), ["x", "y"]);
        let crear = json!({ "elementos": [{ "tipo": "nota" }] });
        assert_eq!(previstos("sfmap_crear", &s, &crear), ["sticky-00000000-0"]);
    }
}
