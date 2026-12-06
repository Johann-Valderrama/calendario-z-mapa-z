
use super::atomico::{self, Fallo};
use super::error::{Codigo, ErrorBiblioteca, Resultado};
use serde::Serialize;
use serde_json::value::RawValue;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

type Crudo = BTreeMap<String, Box<RawValue>>;

const DOC_VACIO: &str = r#"{"schemaVersion":4,"elements":[]}"#;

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

pub struct Almacen {
    raiz: PathBuf,
    solo_lectura: bool,
    pub(crate) fallo: Option<Fallo>,
}

impl Almacen {
    pub fn new(raiz: PathBuf, solo_lectura: bool) -> Self {
        Self { raiz, solo_lectura, fallo: None }
    }

    #[cfg(test)]
    pub fn raiz(&self) -> &Path {
        &self.raiz
    }

    fn indice_ruta(&self) -> PathBuf {
        self.raiz.join("indice.json")
    }

    fn pagina_ruta(&self, id: &str) -> Resultado<PathBuf> {
        let ok = id.len() == 36 && uuid::Uuid::try_parse(id).is_ok();
        if !ok {
            return Err(ErrorBiblioteca::nuevo(Codigo::IdInvalido, "Identificador local inválido"));
        }
        Ok(self.raiz.join(format!("{id}.json")))
    }

    fn escribir(&self, ruta: &Path, bytes: &[u8]) -> Resultado<()> {
        if self.solo_lectura {
            return Err(ErrorBiblioteca::nuevo(Codigo::SoloLectura, "Modo solo lectura"));
        }
        atomico::escribir(ruta, bytes, self.fallo)
    }


    fn leer_indice(&self) -> Resultado<Map<String, Value>> {
        let ruta = self.indice_ruta();
        if !ruta.exists() {
            let mut m = Map::new();
            m.insert("paginas".into(), json!([]));
            m.insert("carpetas".into(), json!([]));
            return Ok(m);
        }
        let v: Value = serde_json::from_slice(&fs::read(&ruta)?)
            .map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, format!("indice.json ilegible: {e}")))?;
        match v {
            Value::Object(m) => Ok(m),
            _ => Err(ErrorBiblioteca::nuevo(Codigo::Json, "indice.json no es un objeto")),
        }
    }

    fn escribir_indice(&self, i: &Map<String, Value>) -> Resultado<()> {
        let bytes = serde_json::to_vec(i).map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, e.to_string()))?;
        self.escribir(&self.indice_ruta(), &bytes)
    }

    fn lista_mut<'a>(i: &'a mut Map<String, Value>, clave: &str) -> &'a mut Vec<Value> {
        let v = i.entry(clave.to_string()).or_insert_with(|| json!([]));
        if !v.is_array() {
            *v = json!([]);
        }
        v.as_array_mut().expect("recien asegurado como lista")
    }

    fn texto(v: &Value, clave: &str) -> Option<String> {
        v.get(clave).and_then(Value::as_str).map(str::to_string)
    }

    pub fn listar(&self) -> Resultado<Listado> {
        let i = self.leer_indice()?;
        let vacia = Vec::new();
        let paginas = i.get("paginas").and_then(Value::as_array).unwrap_or(&vacia);
        let carpetas = i.get("carpetas").and_then(Value::as_array).unwrap_or(&vacia);
        Ok(Listado {
            paginas: paginas
                .iter()
                .filter(|p| p.get("is_deleted").and_then(Value::as_bool) != Some(true))
                .filter_map(|p| {
                    Some(ResumenPagina {
                        id: Self::texto(p, "id")?,
                        nombre: Self::texto(p, "nombre").unwrap_or_else(|| "Sin título".into()),
                        carpeta: Self::texto(p, "carpeta"),
                    })
                })
                .collect(),
            carpetas: carpetas
                .iter()
                .filter_map(|c| {
                    Some(Carpeta {
                        id: Self::texto(c, "id")?,
                        nombre: Self::texto(c, "nombre").unwrap_or_else(|| "Carpeta".into()),
                        madre: Self::texto(c, "madre"),
                    })
                })
                .collect(),
        })
    }


    fn leer_crudo(&self, id: &str) -> Resultado<(PathBuf, Crudo)> {
        let ruta = self.pagina_ruta(id)?;
        let bytes = fs::read(&ruta).map_err(|e| {
            let mut err = ErrorBiblioteca::from(e);
            if err.codigo == Codigo::NoExiste {
                err.mensaje = format!("No existe el lienzo {id}");
            }
            err
        })?;
        let c: Crudo = serde_json::from_slice(&bytes)
            .map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, format!("Lienzo {id} ilegible: {e}")))?;
        Ok((ruta, c))
    }

    fn escribir_crudo(&self, ruta: &Path, c: &Crudo) -> Resultado<()> {
        let bytes = serde_json::to_vec(c).map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, e.to_string()))?;
        self.escribir(ruta, &bytes)
    }

    fn nombre_de(c: &Crudo) -> String {
        c.get("nombre")
            .and_then(|r| serde_json::from_str::<String>(r.get()).ok())
            .unwrap_or_else(|| "Sin título".into())
    }

    fn version_de(c: &Crudo) -> Option<f64> {
        match serde_json::from_str::<Value>(c.get("version")?.get()).ok()? {
            Value::Number(n) => n.as_f64(),
            Value::String(s) => s.parse().ok(),
            _ => None,
        }
    }

    pub fn abrir(&self, id: &str) -> Resultado<Pagina> {
        let (_, c) = self.leer_crudo(id)?;
        Ok(Pagina {
            id: id.to_string(),
            nombre: Self::nombre_de(&c),
            version: Self::version_de(&c).unwrap_or(1.0),
            documento: c.get("documento").map(|r| r.get().to_string()).unwrap_or_else(|| "{}".into()),
        })
    }

    pub fn version(&self, id: &str) -> Resultado<f64> {
        let (_, c) = self.leer_crudo(id)?;
        Ok(Self::version_de(&c).unwrap_or(1.0))
    }

    pub fn crear(&self, nombre: &str, carpeta: Option<&str>, documento: Option<&str>) -> Resultado<ResumenPagina> {
        let doc = crudo_objeto(documento.unwrap_or(DOC_VACIO))?;
        let id = uuid::Uuid::new_v4().to_string();
        let mut i = self.leer_indice()?;
        let mut c = Crudo::new();
        c.insert("nombre".into(), crudo_de(&json!(nombre))?);
        c.insert("version".into(), crudo_de(&json!(1))?);
        c.insert("documento".into(), doc);
        self.escribir_crudo(&self.pagina_ruta(&id)?, &c)?;
        Self::lista_mut(&mut i, "paginas").insert(0, json!({ "id": id, "nombre": nombre, "carpeta": carpeta }));
        self.escribir_indice(&i)?;
        Ok(ResumenPagina { id, nombre: nombre.into(), carpeta: carpeta.map(Into::into) })
    }

    pub fn guardar(&self, id: &str, version_esperada: f64, documento: &str) -> Resultado<f64> {
        let doc = crudo_objeto(documento)?;
        let (ruta, mut c) = self.leer_crudo(id)?;
        let en_disco = Self::version_de(&c).unwrap_or(1.0);
        if en_disco != version_esperada {
            return Err(ErrorBiblioteca::nuevo(
                Codigo::Conflicto,
                format!("El lienzo cambió; recárgalo antes de guardar (disco v{en_disco}, editor v{version_esperada})"),
            ));
        }
        let nueva = en_disco + 1.0;
        c.insert("nombre".into(), crudo_de(&json!(Self::nombre_de(&c)))?);
        c.insert("version".into(), crudo_de(&numero(nueva))?);
        c.insert("documento".into(), doc);
        self.escribir_crudo(&ruta, &c)?;
        Ok(nueva)
    }

    fn posicion(i: &mut Map<String, Value>, lista: &str, id: &str, falta: &str) -> Resultado<usize> {
        Self::lista_mut(i, lista)
            .iter()
            .position(|p| p.get("id").and_then(Value::as_str) == Some(id))
            .ok_or_else(|| ErrorBiblioteca::nuevo(Codigo::NoExiste, falta))
    }

    fn editar_pagina(&self, id: &str, campo: &str, valor: Value) -> Resultado<()> {
        let mut i = self.leer_indice()?;
        let n = Self::posicion(&mut i, "paginas", id, "No existe el lienzo")?;
        if let Some(o) = Self::lista_mut(&mut i, "paginas")[n].as_object_mut() {
            o.insert(campo.into(), valor);
        }
        self.escribir_indice(&i)
    }

    pub fn renombrar_pagina(&self, id: &str, nombre: &str) -> Resultado<f64> {
        let mut i = self.leer_indice()?;
        let n = Self::posicion(&mut i, "paginas", id, "No existe el lienzo")?;
        let (ruta, mut c) = self.leer_crudo(id)?;
        let nueva = Self::version_de(&c).unwrap_or(0.0) + 1.0;
        c.insert("nombre".into(), crudo_de(&json!(nombre))?);
        c.insert("version".into(), crudo_de(&numero(nueva))?);
        self.escribir_crudo(&ruta, &c)?;
        if let Some(o) = Self::lista_mut(&mut i, "paginas")[n].as_object_mut() {
            o.insert("nombre".into(), json!(nombre));
        }
        self.escribir_indice(&i)?;
        Ok(nueva)
    }

    pub fn mover_pagina(&self, id: &str, carpeta: Option<&str>) -> Resultado<()> {
        self.editar_pagina(id, "carpeta", json!(carpeta))
    }

    pub fn borrar_pagina(&self, id: &str) -> Resultado<()> {
        self.editar_pagina(id, "is_deleted", json!(true))
    }


    pub fn crear_carpeta(&self, nombre: &str, madre: Option<&str>) -> Resultado<Carpeta> {
        let id = uuid::Uuid::new_v4().to_string();
        let mut i = self.leer_indice()?;
        Self::lista_mut(&mut i, "carpetas").push(json!({ "id": id, "nombre": nombre, "madre": madre }));
        self.escribir_indice(&i)?;
        Ok(Carpeta { id, nombre: nombre.into(), madre: madre.map(Into::into) })
    }

    fn editar_carpeta(&self, id: &str, campo: &str, valor: Value) -> Resultado<()> {
        let mut i = self.leer_indice()?;
        let n = Self::posicion(&mut i, "carpetas", id, "No existe la carpeta")?;
        if let Some(o) = Self::lista_mut(&mut i, "carpetas")[n].as_object_mut() {
            o.insert(campo.into(), valor);
        }
        self.escribir_indice(&i)
    }

    pub fn renombrar_carpeta(&self, id: &str, nombre: &str) -> Resultado<()> {
        self.editar_carpeta(id, "nombre", json!(nombre))
    }

    pub fn mover_carpeta(&self, id: &str, madre: Option<&str>) -> Resultado<()> {
        self.editar_carpeta(id, "madre", json!(madre))
    }

    pub fn borrar_carpeta(&self, id: &str) -> Resultado<()> {
        let mut i = self.leer_indice()?;
        let n = Self::posicion(&mut i, "carpetas", id, "No existe la carpeta")?;
        let cs = Self::lista_mut(&mut i, "carpetas");
        cs.remove(n);
        for c in cs.iter_mut().filter(|c| c.get("madre").and_then(Value::as_str) == Some(id)) {
            c["madre"] = Value::Null;
        }
        for p in Self::lista_mut(&mut i, "paginas")
            .iter_mut()
            .filter(|p| p.get("carpeta").and_then(Value::as_str) == Some(id))
        {
            p["carpeta"] = Value::Null;
        }
        self.escribir_indice(&i)
    }
}

fn crudo_objeto(texto: &str) -> Resultado<Box<RawValue>> {
    let r = RawValue::from_string(texto.trim().to_string())
        .map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, format!("Documento no es JSON válido: {e}")))?;
    if !r.get().starts_with('{') {
        return Err(ErrorBiblioteca::nuevo(Codigo::Json, "El documento debe ser un objeto JSON"));
    }
    Ok(r)
}

fn crudo_de(v: &Value) -> Resultado<Box<RawValue>> {
    serde_json::value::to_raw_value(v).map_err(|e| ErrorBiblioteca::nuevo(Codigo::Json, e.to_string()))
}

fn numero(v: f64) -> Value {
    if v.fract() == 0.0 && v.abs() < 9_007_199_254_740_992.0 {
        json!(v as i64)
    } else {
        json!(v)
    }
}
