#![cfg(windows)]

use hyper_util::client::proxy::matcher::Matcher;
use std::process::Command;

fn valor(nombre: &str) -> Option<String> {
    let s = Command::new("reg")
        .args(["query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings", "/v", nombre])
        .output()
        .ok()?;
    let t = String::from_utf8_lossy(&s.stdout);
    let l = t.lines().find(|l| l.trim_start().starts_with(nombre))?;
    Some(l.split_whitespace().skip(2).collect::<Vec<_>>().join(" "))
}

#[test]
fn el_matcher_coincide_con_la_configuracion_de_proxy_de_windows() {
    for v in ["ALL_PROXY", "all_proxy", "HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy", "NO_PROXY", "no_proxy"] {
        std::env::remove_var(v);
    }
    let activo = valor("ProxyEnable").map(|v| v == "0x1").unwrap_or(false);
    let servidor = valor("ProxyServer");
    let destino: http::Uri = "https://www.googleapis.com/calendar/v3/x".parse().unwrap();
    let intercepcion = Matcher::from_system().intercept(&destino);

    match (activo, servidor) {
        (true, Some(s)) if !s.contains('=') => {
            let esperado = s.trim_start_matches("http://").trim_start_matches("https://").to_string();
            let i = intercepcion.expect("proxy activo en Windows y el matcher no lo ve");
            assert_eq!(i.uri().authority().unwrap().as_str(), esperado);
        }
        (true, Some(_)) => {}
        _ => assert!(intercepcion.is_none(), "sin proxy en Windows el matcher no debe interceptar"),
    }
}
