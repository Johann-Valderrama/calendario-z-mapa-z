
pub fn metodo(m: &str) -> Option<reqwest::Method> {
    match m {
        "GET" => Some(reqwest::Method::GET),
        "POST" => Some(reqwest::Method::POST),
        "PATCH" => Some(reqwest::Method::PATCH),
        "DELETE" => Some(reqwest::Method::DELETE),
        _ => None,
    }
}

pub fn ruta_valida(ruta: &str) -> bool {
    ruta.chars().next().is_some_and(|c| c.is_ascii_alphanumeric())
        && ruta.chars().all(|c| c.is_ascii_alphanumeric() || "/._-%".contains(c))
        && !ruta.contains("..")
        && !ruta.contains("//")
}

pub fn nombre_valido(n: &str) -> bool {
    !n.is_empty() && n.chars().all(|c| c.is_ascii_alphanumeric())
}

pub fn escapar(valor: &str) -> String {
    let mut s = String::with_capacity(valor.len());
    for b in valor.bytes() {
        if b.is_ascii_alphanumeric() {
            s.push(b as char);
        } else {
            s.push_str(&format!("%{b:02X}"));
        }
    }
    s
}

pub fn query(pares: &[(String, String)]) -> String {
    pares.iter().map(|(n, v)| format!("{n}={}", escapar(v))).collect::<Vec<_>>().join("&")
}

pub fn ocultar(texto: &str, secretos: &[&str]) -> String {
    let mut t = texto.to_string();
    for s in secretos.iter().filter(|s| s.len() >= 4) {
        t = t.replace(s, "<oculto>");
    }
    t
}

pub fn prefijo(texto: &str, n: usize) -> String {
    texto.chars().take(n).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_escapa_todo_lo_que_no_es_letra_o_digito() {
        assert_eq!(escapar("2026-09-10T05:00:00Z"), "2026%2D09%2D10T05%3A00%3A00Z");
        assert_eq!(escapar("a+b c/é"), "a%2Bb%20c%2F%C3%A9");
        let q = query(&[("timeMin".into(), "2026-09-10T05:00:00Z".into()), ("maxResults".into(), "2500".into())]);
        assert_eq!(q, "timeMin=2026%2D09%2D10T05%3A00%3A00Z&maxResults=2500");
    }

    #[test]
    fn rutas_y_metodos() {
        for buena in ["users/me/calendarList", "calendars/es.co%23holiday%40group.v.calendar.google.com/events", "calendars/a_b-c/events/x1/move"] {
            assert!(ruta_valida(buena), "{buena}");
        }
        for mala in ["", "/users", "../x", "calendars/../x", "http://evil.test/x", "calendars//x", "a b", "a\\b", "a?b=1", "@evil"] {
            assert!(!ruta_valida(mala), "{mala}");
        }
        assert!(metodo("PATCH").is_some() && metodo("PUT").is_none() && metodo("get").is_none());
        assert!(nombre_valido("syncToken") && !nombre_valido("a&b") && !nombre_valido(""));
    }

    #[test]
    fn oculta_y_recorta_por_caracteres() {
        assert_eq!(ocultar("x secreto-1 y secreto-1 ab", &["secreto-1", "ab", ""]), "x <oculto> y <oculto> ab");
        assert_eq!(prefijo("ñandú", 3), "ñan");
    }
}
