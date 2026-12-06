use serde::Serialize;

pub const OCULTO: &str = "<oculto>";

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct ErrorConectar {
    pub codigo: &'static str,
    pub detalle: String,
}

impl ErrorConectar {
    pub fn new(codigo: &'static str, detalle: impl Into<String>) -> Self {
        ErrorConectar { codigo, detalle: detalle.into() }
    }
}

pub fn limpiar(texto: &str, secretos: &[&str]) -> String {
    let mut t = texto.to_string();
    for s in secretos.iter().filter(|s| s.len() >= 4) {
        t = t.replace(s, OCULTO);
    }
    t.chars().take(160).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn oculta_y_recorta() {
        let t = limpiar("eco secreto-123 y otra vez secreto-123", &["secreto-123", "", "ab"]);
        assert_eq!(t, "eco <oculto> y otra vez <oculto>");
        assert_eq!(limpiar(&"x".repeat(500), &[]).chars().count(), 160);
    }
}
