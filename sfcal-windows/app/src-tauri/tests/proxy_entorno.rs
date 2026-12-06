use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::mpsc;
use std::time::Duration;

fn cliente() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("sfcal")
        .build()
        .unwrap()
}

#[test]
fn https_proxy_del_entorno_recibe_el_connect() {
    let oyente = TcpListener::bind("127.0.0.1:0").unwrap();
    let puerto = oyente.local_addr().unwrap().port();
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || {
        let (mut s, _) = oyente.accept().unwrap();
        let mut buf = [0u8; 1024];
        let n = s.read(&mut buf).unwrap();
        let linea = String::from_utf8_lossy(&buf[..n]).lines().next().unwrap_or("").to_string();
        tx.send(linea).unwrap();
        let _ = s.write_all(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n");
    });

    for v in ["ALL_PROXY", "all_proxy", "HTTP_PROXY", "http_proxy", "NO_PROXY", "no_proxy", "https_proxy"] {
        std::env::remove_var(v);
    }
    std::env::set_var("HTTPS_PROXY", format!("http://127.0.0.1:{puerto}"));

    let r = tauri::async_runtime::block_on(async {
        cliente().get("https://prueba-proxy.invalid/calendar/v3/x").send().await
    });
    assert!(r.is_err(), "el proxy falso responde 502 al CONNECT, no debe haber respuesta");

    let linea = rx.recv_timeout(Duration::from_secs(5)).expect("el proxy no recibió nada");
    assert_eq!(linea, "CONNECT prueba-proxy.invalid:443 HTTP/1.1");
}
