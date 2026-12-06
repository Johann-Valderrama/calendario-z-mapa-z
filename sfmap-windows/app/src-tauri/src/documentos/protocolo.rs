use super::rutas;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const ESQUEMA: &str = "sfmapdoc";

pub fn origen() -> &'static str {
    if cfg!(windows) { "http://sfmapdoc.localhost" } else { "sfmapdoc://localhost" }
}

pub const PUENTE: &str = r#"<script>(()=>{const p=parent,m=d=>{try{p.postMessage(Object.assign({sfmapHtml:1},d),"*")}catch(_){}},t=()=>m({tipo:"titulo",titulo:document.title}),esc=()=>{const d=[...document.querySelectorAll("dialog[open]")].at(-1);if(d){d.close();return}m({tipo:"escapar"})};addEventListener("DOMContentLoaded",()=>{t();const e=document.querySelector("title");if(e)new MutationObserver(t).observe(e,{childList:true,characterData:true,subtree:true})});addEventListener("load",()=>{t();m({tipo:"listo",url:location.href})});addEventListener("hashchange",()=>m({tipo:"url",url:location.href}));const P=HTMLMediaElement.prototype,j=P.play,g=()=>navigator.userActivation.isActive;P.play=function(){return g()?j.apply(this,arguments):Promise.reject(new DOMException("play() pide un gesto del usuario","NotAllowedError"))};addEventListener("play",e=>{if(e.target instanceof HTMLMediaElement&&!g())e.target.pause()},true);const leer=()=>{const dialogos=[...document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')].filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden');const lectura=dialogos.at(-1)||document.querySelector('main .panel:not([hidden])')||document.querySelector('main')||document.body;return{titulo:document.title,url:location.href,fragmento:location.hash,listo:document.readyState,viewport:{ancho:innerWidth,alto:innerHeight},scroll:{x:Math.round(scrollX),y:Math.round(scrollY)},seleccion:String(getSelection()).slice(0,4000),paneles:[...document.querySelectorAll('main .panel:not([hidden])')].map(x=>x.id),dialogos:dialogos.map(x=>({id:x.id,titulo:x.getAttribute('aria-label')||x.querySelector('h1,h2,h3')?.innerText||''})),controles:[...document.querySelectorAll('[aria-current="page"], [aria-pressed="true"], button.active')].filter(x=>x.getClientRects().length).map(x=>x.innerText).slice(0,30),texto:lectura.innerText.slice(0,20000),imagenes:[...lectura.querySelectorAll('img')].map(x=>({alt:x.alt,cargada:x.complete&&x.naturalWidth>0})).slice(0,40)}};addEventListener("click",e=>{const a=e.target&&e.target.closest?e.target.closest("a[href]"):null;if(!a)return;const u=new URL(a.href,location.href);if(u.origin===location.origin&&u.pathname===location.pathname)return;e.preventDefault();m({tipo:"liga",href:u.href})},true);addEventListener("keydown",e=>{if(e.key!=="Escape"||e.ctrlKey||e.metaKey)return;e.preventDefault();esc()},true);addEventListener("message",e=>{if(e.source!==p||!e.data)return;if(e.data.sfmapHtml==="escapar")esc();else if(e.data.sfmapHtml==="leer"){let v,error;try{v=leer()}catch(x){error=String(x&&x.message||x)}m({tipo:"lectura",id:e.data.id,vista:v,error})}})})();</script>"#;

pub fn navegacion_permitida(uri: &str, actual: Option<&str>) -> bool {
    let base = |u: &str| u.split(['#', '?']).next().unwrap_or("").to_string();
    actual.is_some_and(|a| base(uri) == base(a))
}

#[derive(Default)]
pub struct Tokens(Mutex<HashMap<String, PathBuf>>);

impl Tokens {
    pub fn registrar(&self, carpeta: &Path, nuevo: impl FnOnce() -> String) -> String {
        let mut m = self.0.lock().unwrap();
        if let Some((t, _)) = m.iter().find(|(_, c)| c.as_path() == carpeta) {
            return t.clone();
        }
        let t = nuevo();
        m.insert(t.clone(), carpeta.to_path_buf());
        t
    }

    fn carpeta(&self, token: &str) -> Option<PathBuf> {
        self.0.lock().unwrap().get(token).cloned()
    }
}

pub fn politica() -> String {
    let o = origen();
    format!(
        "default-src {o} 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src {o} data: blob:; form-action 'none'; base-uri {o}; frame-src {o} data: blob:"
    )
}

pub struct Respuesta {
    pub estado: u16,
    pub tipo: &'static str,
    pub cuerpo: Vec<u8>,
}

fn no_encontrado() -> Respuesta {
    Respuesta { estado: 404, tipo: "text/plain; charset=utf-8", cuerpo: b"Fuera de la carpeta del documento".to_vec() }
}

pub fn tipo_de(p: &Path) -> &'static str {
    match p.extension().and_then(|e| e.to_str()).map(str::to_lowercase).as_deref() {
        Some("html" | "htm") => "text/html; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("js" | "mjs") => "text/javascript; charset=utf-8",
        Some("json") => "application/json",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("woff2") => "font/woff2",
        Some("woff") => "font/woff",
        Some("ttf") => "font/ttf",
        Some("md" | "txt") => "text/plain; charset=utf-8",
        Some("mp4") => "video/mp4",
        Some("webm") => "video/webm",
        _ => "application/octet-stream",
    }
}

pub fn con_puente(html: &[u8]) -> Vec<u8> {
    let bajo = String::from_utf8_lossy(html).to_lowercase();
    let pos = ["<head", "<html"]
        .iter()
        .find_map(|t| bajo.find(t).and_then(|i| bajo[i..].find('>').map(|j| i + j + 1)))
        .unwrap_or(0);
    let mut salida = Vec::with_capacity(html.len() + PUENTE.len());
    salida.extend_from_slice(&html[..pos]);
    salida.extend_from_slice(PUENTE.as_bytes());
    salida.extend_from_slice(&html[pos..]);
    salida
}

pub fn servir(tokens: &Tokens, ruta_url: &str) -> Respuesta {
    let ruta = ruta_url.split(['?', '#']).next().unwrap_or("").trim_start_matches('/');
    let Some((token, resto)) = ruta.split_once('/') else { return no_encontrado() };
    let Some(carpeta) = tokens.carpeta(token) else { return no_encontrado() };
    let Some(archivo) = rutas::archivo_en_carpeta(&carpeta, resto) else { return no_encontrado() };
    let Ok(bytes) = std::fs::read(&archivo) else { return no_encontrado() };
    let tipo = tipo_de(&archivo);
    let cuerpo = if tipo.starts_with("text/html") { con_puente(&bytes) } else { bytes };
    Respuesta { estado: 200, tipo, cuerpo }
}

pub fn codificar_segmento(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}
