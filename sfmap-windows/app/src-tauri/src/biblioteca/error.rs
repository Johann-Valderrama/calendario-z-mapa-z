use serde::Serialize;
use std::fmt;
use std::io;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Codigo {
    Conflicto,
    SoloLectura,
    NoExiste,
    IdInvalido,
    Json,
    Io,
    SinEscritura,
    Ruta,
}

#[derive(Debug, Clone, Serialize)]
pub struct ErrorBiblioteca {
    pub codigo: Codigo,
    pub mensaje: String,
}

impl ErrorBiblioteca {
    pub fn nuevo(codigo: Codigo, mensaje: impl Into<String>) -> Self {
        Self { codigo, mensaje: mensaje.into() }
    }
}

impl fmt::Display for ErrorBiblioteca {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:?}: {}", self.codigo, self.mensaje)
    }
}

impl std::error::Error for ErrorBiblioteca {}

impl From<io::Error> for ErrorBiblioteca {
    fn from(e: io::Error) -> Self {
        let codigo = if e.kind() == io::ErrorKind::NotFound { Codigo::NoExiste } else { Codigo::Io };
        Self::nuevo(codigo, e.to_string())
    }
}

pub type Resultado<T> = Result<T, ErrorBiblioteca>;
