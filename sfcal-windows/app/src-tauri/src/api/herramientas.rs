use serde_json::{json, Value};
use std::sync::OnceLock;

const FUENTE: &str = include_str!("../../../src/features/api-local/herramientas.json");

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

pub fn escribe(h: &Value) -> bool {
    h["escribe"].as_bool().unwrap_or(true)
}

fn sin_clave(esquema: &Value) -> Value {
    let mut e = esquema.clone();
    if let Some(p) = e.get_mut("properties").and_then(Value::as_object_mut) {
        p.remove("clave");
    }
    e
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
    for h in todas().filter(|h| h.get("interna").and_then(Value::as_bool) != Some(true)) {
        let nombre = h["nombre"].as_str().unwrap_or_default();
        let mut parametros = vec![];
        if escribe(h) {
            parametros.push(json!({ "name": "Idempotency-Key", "in": "header", "required": true, "schema": { "type": "string", "maxLength": 200 },
                "description": "Clave por cliente, dura 24 h. Misma clave y mismos argumentos devuelve el resultado guardado; otros argumentos, CLAVE_REUSADA. No hace falta con ensayar: true ni en el paso 1 de sfcal_borrar." }));
        }
        paths.insert(format!("/v1/{nombre}"), json!({ "post": {
            "operationId": nombre,
            "summary": h["anotaciones"]["title"],
            "description": h["descripcion"],
            "security": [{ "token": [] }],
            "x-alcance": alcance(h),
            "parameters": parametros,
            "requestBody": { "required": true, "content": { "application/json": { "schema": sin_clave(&h["parametros"]) } } },
            "responses": {
                "200": { "description": "Resultado. Las escrituras traen resultado (confirmado o incierto), clave e id_correlacion." },
                "default": { "description": "Error con qué hacer.", "content": { "application/json": { "schema": error } } }
            }
        }}));
    }
    json!({
        "openapi": "3.1.0",
        "info": { "title": "API local de Calendario Z", "version": version_contrato(),
            "description": "La sirve la app abierta solo en 127.0.0.1. El token y el puerto están en api.json, en la carpeta de datos de Calendario Z; los tokens vencen a las 12 h o al reiniciar la app. Toda respuesta trae id_correlacion." },
        "servers": [{ "url": format!("http://127.0.0.1:{puerto}") }],
        "components": { "securitySchemes": { "token": { "type": "http", "scheme": "bearer" } } },
        "paths": paths
    })
}

pub fn herramientas_mcp() -> Vec<Value> {
    todas()
        .filter(|h| h.get("interna").and_then(Value::as_bool) != Some(true))
        .map(|h| json!({ "name": h["nombre"], "title": h["anotaciones"]["title"], "description": h["descripcion"], "inputSchema": h["parametros"], "annotations": h["anotaciones"] }))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seis_herramientas_publicas_y_borrar_es_destructiva() {
        let mcp = herramientas_mcp();
        let nombres: Vec<&str> = mcp.iter().map(|h| h["name"].as_str().unwrap()).collect();
        assert_eq!(nombres, ["sfcal_estado", "sfcal_listar", "sfcal_crear_evento", "sfcal_crear_tarea", "sfcal_cambiar", "sfcal_borrar"]);
        let borrar = mcp.iter().find(|h| h["name"] == "sfcal_borrar").unwrap();
        assert_eq!(borrar["annotations"]["destructiveHint"], true);
        assert!(mcp.iter().filter(|h| h["name"] != "sfcal_borrar").all(|h| h["annotations"]["destructiveHint"] == false));
        assert!(mcp.iter().all(|h| h["inputSchema"]["additionalProperties"] == false));
        assert!(mcp.iter().all(|h| h["description"].as_str().unwrap().contains("No la uses")));
    }

    #[test]
    fn alcances_por_herramienta() {
        assert_eq!(alcance(buscar("sfcal_borrar").unwrap()), "borrar");
        assert_eq!(alcance(buscar("sfcal_listar").unwrap()), "leer");
        assert_eq!(alcance(buscar("sfcal_cambiar").unwrap()), "escribir");
        assert!(!escribe(buscar("_version").unwrap()));
    }

    #[test]
    fn openapi_sin_datos_y_con_cabecera_de_idempotencia_en_las_escrituras() {
        let o = openapi(1234);
        assert_eq!(o["servers"][0]["url"], "http://127.0.0.1:1234");
        let crear = &o["paths"]["/v1/sfcal_crear_evento"]["post"];
        assert_eq!(crear["parameters"][0]["name"], "Idempotency-Key");
        assert!(crear["requestBody"]["content"]["application/json"]["schema"]["properties"].get("clave").is_none());
        assert_eq!(o["paths"]["/v1/sfcal_estado"]["post"]["parameters"], json!([]));
        assert!(o["paths"].get("/v1/_version").is_none());
        assert_eq!(o["paths"].as_object().unwrap().len(), 6);
    }
}
