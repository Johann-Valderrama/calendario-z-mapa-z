use super::cliente::{Cliente, Metodo};
use super::error::{Codigo, ErrorNube, Resultado};
use super::tiempo;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use serde_json::{json, Value};
use std::collections::BTreeMap;

type Crudo = BTreeMap<String, Box<RawValue>>;

const DOC_NUEVO: &str = r#"{"schemaVersion":4,"elements":[],"camera":{"x":0,"y":0,"zoom":1}}"#;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResumenPagina {
    pub id: String,
    pub nombre: String,
    pub carpeta: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Carpeta {
    pub id: String,
    pub nombre: String,
    pub madre: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Listado {
    pub paginas: Vec<ResumenPagina>,
    pub carpetas: Vec<Carpeta>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pagina {
    pub id: String,
    pub nombre: String,
    pub version: f64,
    pub documento: String,
}

#[derive(Deserialize)]
struct FilaPagina {
    name: Option<Value>,
    page_elements: Option<Box<RawValue>>,
    agent_version: Option<f64>,
}

#[derive(Serialize)]
struct CuerpoGuardar<'a> {
    page_elements: &'a Crudo,
    agent_version: i64,
    updated_at: String,
}

#[derive(Serialize)]
struct CuerpoCrear<'a> {
    user_id: &'a str,
    name: &'a str,
    folder_id: Option<&'a str>,
    page_elements: &'a RawValue,
    agent_version: u8,
    is_deleted: bool,
}

pub struct Sesion {
    pub cliente: Cliente,
    pub dueno: String,
    pub solo_lectura: bool,
}

fn id(valor: &str) -> Resultado<&str> {
    let bien = !valor.is_empty() && valor.len() <= 64 && valor.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    if bien { Ok(valor) } else { Err(ErrorNube::nuevo(Codigo::IdInvalido, "El id no es válido: solo letras, números, guiones y guion bajo")) }
}

fn leer<T: DeserializeOwned>(texto: &str) -> Resultado<T> {
    serde_json::from_str(texto).map_err(|_| ErrorNube::nuevo(Codigo::Json, "La respuesta de la nube no tiene el formato esperado"))
}

fn texto<'a>(f: &'a Value, clave: &str) -> Option<&'a str> {
    f.get(clave).and_then(Value::as_str)
}

fn una_fila(respuesta: &str, falta: &str) -> Resultado<Value> {
    serde_json::from_str::<Vec<Value>>(respuesta)
        .ok()
        .and_then(|v| v.into_iter().next())
        .ok_or_else(|| ErrorNube::nuevo(Codigo::SinEscritura, falta))
}

fn objeto(documento: &str) -> Resultado<Crudo> {
    serde_json::from_str(documento).map_err(|_| ErrorNube::nuevo(Codigo::Json, "El documento no es un objeto JSON"))
}

fn crudo(literal: &str) -> Box<RawValue> {
    RawValue::from_string(literal.to_string()).expect("literal JSON valido")
}

impl Sesion {
    async fn get(&self, ruta: &str) -> Resultado<String> {
        self.cliente.pedir(Metodo::Get, ruta, None).await
    }

    async fn patch(&self, ruta: &str, cuerpo: Value) -> Resultado<String> {
        self.cliente.pedir(Metodo::Patch, ruta, Some(cuerpo.to_string())).await
    }

    pub async fn listar(&self) -> Resultado<Listado> {
        let d = self
            .get(&format!("/rest/v1/draw?user_id=eq.{}&is_deleted=eq.false&select=page_id,name,folder_id,settings&order=updated_at.desc", self.dueno))
            .await?;
        let filas: Vec<Value> = leer(&d)?;
        let paginas = filas
            .iter()
            .filter(|f| f.get("settings").and_then(|s| s.get("htmlUrl")).is_none())
            .filter_map(|f| {
                Some(ResumenPagina {
                    id: texto(f, "page_id")?.to_string(),
                    nombre: texto(f, "name").unwrap_or("Sin título").to_string(),
                    carpeta: texto(f, "folder_id").map(String::from),
                })
            })
            .collect();
        let carpetas = match self.get(&format!("/rest/v1/draw_folders?user_id=eq.{}&select=id,name,parent_id&order=name", self.dueno)).await {
            Ok(d) => serde_json::from_str::<Vec<Value>>(&d).unwrap_or_default().iter().filter_map(carpeta_de).collect(),
            Err(_) => vec![],
        };
        Ok(Listado { paginas, carpetas })
    }

    pub async fn abrir(&self, pagina: &str) -> Resultado<Pagina> {
        let pagina = id(pagina)?;
        let d = self.get(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=page_id,name,page_elements,agent_version")).await?;
        let filas: Vec<FilaPagina> = leer(&d)?;
        let f = filas.first().ok_or_else(|| ErrorNube::nuevo(Codigo::NoExiste, format!("No existe la página {pagina}")))?;
        let documento = match &f.page_elements {
            Some(r) if r.get().trim_start().starts_with('{') => r.get().to_string(),
            _ => r#"{"schemaVersion":4,"elements":[]}"#.to_string(),
        };
        Ok(Pagina {
            id: pagina.to_string(),
            nombre: f.name.as_ref().and_then(Value::as_str).unwrap_or("Sin título").to_string(),
            version: f.agent_version.unwrap_or(0.0),
            documento,
        })
    }

    pub async fn version(&self, pagina: &str) -> Resultado<f64> {
        let pagina = id(pagina)?;
        let d = self.get(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=agent_version")).await?;
        let filas: Vec<FilaPagina> = leer(&d)?;
        filas.first().and_then(|f| f.agent_version).ok_or_else(|| ErrorNube::nuevo(Codigo::NoExiste, format!("No existe la página {pagina}")))
    }

    pub async fn guardar(&self, pagina: &str, version_esperada: f64, documento: &str) -> Resultado<f64> {
        if self.solo_lectura {
            return Err(ErrorNube::nuevo(Codigo::SoloLectura, "modo solo lectura: no se escribe nada"));
        }
        let pagina = id(pagina)?;
        let nuevo = objeto(documento)?;
        let elementos = nuevo.get("elements").ok_or_else(|| ErrorNube::nuevo(Codigo::Json, "El documento no trae elements"))?;
        let d = self.get(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=page_elements,agent_version")).await?;
        let filas: Vec<FilaPagina> = leer(&d)?;
        let version_servidor = filas.first().and_then(|f| f.agent_version).unwrap_or(0.0);
        if version_servidor > version_esperada {
            return Err(ErrorNube::nuevo(
                Codigo::Conflicto,
                format!("la página cambió en otro sitio (v{} vs v{}); recárgala", version_servidor as i64, version_esperada as i64),
            ));
        }
        let mut doc: Crudo = filas.first().and_then(|f| f.page_elements.as_ref()).and_then(|r| serde_json::from_str(r.get()).ok()).unwrap_or_default();
        doc.insert("schemaVersion".into(), crudo("4"));
        doc.insert("elements".into(), elementos.clone());
        if let Some(c) = nuevo.get("camera") {
            doc.insert("camera".into(), c.clone());
        }
        let cuerpo = CuerpoGuardar { page_elements: &doc, agent_version: version_servidor as i64 + 1, updated_at: tiempo::ahora() };
        let cuerpo = serde_json::to_string(&cuerpo).map_err(|e| ErrorNube::nuevo(Codigo::Json, e.to_string()))?;
        let ruta = format!("/rest/v1/draw?page_id=eq.{pagina}&agent_version=eq.{}", version_servidor as i64);
        let resp = self.cliente.pedir(Metodo::Patch, &ruta, Some(cuerpo)).await?;
        let escritas = serde_json::from_str::<Vec<Value>>(&resp).map(|v| v.len()).unwrap_or(0);
        if escritas == 0 {
            return Err(ErrorNube::nuevo(Codigo::SinEscritura, "no se escribió ninguna fila"));
        }
        Ok(version_servidor + 1.0)
    }

    pub async fn crear(&self, nombre: &str, carpeta: Option<&str>, documento: Option<&str>) -> Resultado<ResumenPagina> {
        let doc = match documento {
            Some(d) => {
                objeto(d)?;
                crudo(d)
            }
            None => crudo(DOC_NUEVO),
        };
        let cuerpo = CuerpoCrear { user_id: &self.dueno, name: nombre, folder_id: carpeta, page_elements: &doc, agent_version: 1, is_deleted: false };
        let cuerpo = serde_json::to_string(&cuerpo).map_err(|e| ErrorNube::nuevo(Codigo::Json, e.to_string()))?;
        let d = self.cliente.pedir(Metodo::Post, "/rest/v1/draw?select=page_id,name,folder_id", Some(cuerpo)).await?;
        let f = una_fila(&d, "el servidor no devolvió la página nueva")?;
        let id = texto(&f, "page_id").ok_or_else(|| ErrorNube::nuevo(Codigo::SinEscritura, "el servidor no devolvió la página nueva"))?;
        Ok(ResumenPagina { id: id.into(), nombre: texto(&f, "name").unwrap_or(nombre).into(), carpeta: texto(&f, "folder_id").map(String::from) })
    }

    pub async fn renombrar_pagina(&self, pagina: &str, nombre: &str) -> Resultado<f64> {
        let pagina = id(pagina)?;
        let d = self.patch(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=page_id,agent_version"), json!({"name": nombre, "updated_at": tiempo::ahora()})).await?;
        let f = una_fila(&d, "no se renombró ninguna página")?;
        Ok(f.get("agent_version").and_then(Value::as_f64).unwrap_or(0.0))
    }

    pub async fn mover_pagina(&self, pagina: &str, carpeta: Option<&str>) -> Resultado<()> {
        let pagina = id(pagina)?;
        let d = self.patch(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=page_id"), json!({"folder_id": carpeta, "updated_at": tiempo::ahora()})).await?;
        una_fila(&d, "no se movió ninguna página").map(|_| ())
    }

    pub async fn borrar_pagina(&self, pagina: &str) -> Resultado<()> {
        let pagina = id(pagina)?;
        let d = self.patch(&format!("/rest/v1/draw?page_id=eq.{pagina}&select=page_id"), json!({"is_deleted": true, "updated_at": tiempo::ahora()})).await?;
        una_fila(&d, "no se borró ninguna página").map(|_| ())
    }

    pub async fn crear_carpeta(&self, nombre: &str, madre: Option<&str>) -> Resultado<Carpeta> {
        let mut campos = json!({"user_id": self.dueno, "name": nombre});
        if let Some(m) = madre {
            campos["parent_id"] = json!(m);
        }
        let d = self.cliente.pedir(Metodo::Post, "/rest/v1/draw_folders?select=id,name,parent_id", Some(campos.to_string())).await?;
        let f = una_fila(&d, "el servidor no devolvió la carpeta nueva")?;
        carpeta_de(&f).ok_or_else(|| ErrorNube::nuevo(Codigo::SinEscritura, "el servidor no devolvió la carpeta nueva"))
    }

    pub async fn mover_carpeta(&self, carpeta: &str, madre: Option<&str>) -> Resultado<()> {
        let carpeta = id(carpeta)?;
        let d = self.patch(&format!("/rest/v1/draw_folders?id=eq.{carpeta}&select=id"), json!({"parent_id": madre})).await?;
        una_fila(&d, "no se movió ninguna carpeta").map(|_| ())
    }

    pub async fn renombrar_carpeta(&self, carpeta: &str, nombre: &str) -> Resultado<()> {
        let carpeta = id(carpeta)?;
        let d = self.patch(&format!("/rest/v1/draw_folders?id=eq.{carpeta}&select=id"), json!({"name": nombre})).await?;
        una_fila(&d, "no se renombró ninguna carpeta").map(|_| ())
    }

    pub async fn borrar_carpeta(&self, carpeta: &str) -> Resultado<()> {
        let carpeta = id(carpeta)?;
        let _ = self.patch(&format!("/rest/v1/draw_folders?parent_id=eq.{carpeta}&select=id"), json!({"parent_id": null})).await;
        let _ = self.patch(&format!("/rest/v1/draw?folder_id=eq.{carpeta}&select=page_id"), json!({"folder_id": null})).await;
        self.cliente.pedir(Metodo::Delete, &format!("/rest/v1/draw_folders?id=eq.{carpeta}&select=id"), None).await.map(|_| ())
    }
}

fn carpeta_de(f: &Value) -> Option<Carpeta> {
    Some(Carpeta { id: texto(f, "id")?.to_string(), nombre: texto(f, "name").unwrap_or("?").to_string(), madre: texto(f, "parent_id").map(String::from) })
}
