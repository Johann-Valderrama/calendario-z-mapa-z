use serde::Serialize;
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Codigo {
    Conflicto,
    SoloLectura,
    NoExiste,
    IdInvalido,
    Json,
    Io,
    Rechazo,
    Limite,
    SinEscritura,
    NubeIncompleta,
    ModoLocal,
}

#[derive(Debug, Clone, Serialize)]
pub struct ErrorNube {
    pub codigo: Codigo,
    pub mensaje: String,
}

impl ErrorNube {
    pub fn nuevo(codigo: Codigo, mensaje: impl Into<String>) -> Self {
        Self { codigo, mensaje: mensaje.into() }
    }
}

impl fmt::Display for ErrorNube {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:?}: {}", self.codigo, self.mensaje)
    }
}

impl std::error::Error for ErrorNube {}

pub type Resultado<T> = Result<T, ErrorNube>;
