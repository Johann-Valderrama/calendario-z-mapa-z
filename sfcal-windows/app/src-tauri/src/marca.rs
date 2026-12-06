use std::sync::OnceLock;

static NOMBRE: OnceLock<String> = OnceLock::new();

pub fn fijar(nombre: &str) {
    let _ = NOMBRE.set(nombre.to_string());
}

pub fn nombre() -> &'static str {
    NOMBRE.get().map(String::as_str).unwrap_or("Calendario Z")
}

pub fn carpeta() -> String {
    carpeta_de(nombre())
}

fn carpeta_de(nombre: &str) -> String {
    nombre.to_lowercase().replace(' ', "-")
}

#[cfg(test)]
mod tests {
    #[test]
    fn la_carpeta_de_cada_marca_es_la_de_marcas_json() {
        let marcas: serde_json::Value = serde_json::from_str(include_str!("../../src/features/marca/marcas.json")).unwrap();
        for (_, m) in marcas.as_object().unwrap() {
            assert_eq!(super::carpeta_de(m["nombre"].as_str().unwrap()), m["carpeta"].as_str().unwrap());
        }
        assert_eq!(super::carpeta(), "calendario-z");
    }
}
