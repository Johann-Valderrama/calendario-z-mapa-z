use super::nucleo::error;
use serde_json::{json, Map, Value};
use std::path::Path;

pub const TOPE: u64 = 32 * 1024 * 1024;
const EXTENSIONES: [&str; 6] = ["png", "jpg", "jpeg", "gif", "webp", "svg"];

fn base64(b: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::with_capacity(b.len().div_ceil(3) * 4);
    for c in b.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        s.push(A[(n >> 18) as usize & 63] as char);
        s.push(A[(n >> 12) as usize & 63] as char);
        s.push(if c.len() > 1 { A[(n >> 6) as usize & 63] as char } else { '=' });
        s.push(if c.len() > 2 { A[n as usize & 63] as char } else { '=' });
    }
    s
}

fn mime(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(b"\x89PNG") {
        Some("image/png")
    } else if b.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if b.starts_with(b"GIF8") {
        Some("image/gif")
    } else if b.len() >= 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

fn mala(i: usize, ruta: &str, mensaje: &str, esperado: &str, que_hacer: &str) -> Value {
    let campo = format!("elementos[{i}].ruta");
    error("PARAMETRO_INVALIDO", &format!("{campo}: {mensaje}"), &format!("{que_hacer} No se escribió nada; repite con `clave` = `detalles.clave`."),
        Some(json!({ "campo": campo, "recibido": ruta, "esperado": esperado })))
}

fn leer(i: usize, ruta: &str) -> Result<Map<String, Value>, Value> {
    let p = Path::new(ruta);
    let esperado = "ruta absoluta de un archivo png, jpg, jpeg, gif, webp o svg de hasta 32 MiB";
    if !p.is_absolute() {
        return Err(mala(i, ruta, "la ruta no es absoluta.", esperado, "Pasa la ruta completa desde la unidad (C:\\…) o la raíz (/…)."));
    }
    let ext = p.extension().and_then(|e| e.to_str()).map(str::to_lowercase).unwrap_or_default();
    if !EXTENSIONES.contains(&ext.as_str()) {
        return Err(mala(i, ruta, "ese tipo de archivo no se admite.", esperado, "Convierte la imagen a png, jpg, gif, webp o svg, o pásala como `datos` con su `mime`."));
    }
    let meta = match std::fs::metadata(p) {
        Ok(m) if m.is_file() => m,
        _ => return Err(mala(i, ruta, "no existe ese archivo o no se puede leer.", esperado, "Revisa la ruta (que exista y sea un archivo, no una carpeta) o pasa la imagen como `svg` o `datos`.")),
    };
    if meta.len() > TOPE {
        return Err(mala(i, ruta, &format!("el archivo pesa {} bytes y el tope es {TOPE}.", meta.len()), esperado, "Reduce la imagen (menos resolución o más compresión) y vuelve a pasar su ruta."));
    }
    let bytes = std::fs::read(p).map_err(|_| mala(i, ruta, "no se pudo leer el archivo.", esperado, "Revisa que el archivo no esté bloqueado y que tengas permiso de lectura."))?;
    let mut m = Map::new();
    if ext == "svg" {
        let texto = String::from_utf8(bytes).map_err(|_| mala(i, ruta, "el SVG no está en UTF-8.", "un SVG en UTF-8", "Guarda el SVG en UTF-8 o pasa su marcado como `svg`."))?;
        m.insert("svg".into(), Value::String(texto));
        return Ok(m);
    }
    let Some(tipo) = mime(&bytes) else {
        return Err(mala(i, ruta, "el contenido no es una imagen png, jpg, gif ni webp.", esperado, "Revisa que el archivo sea de verdad una imagen (la extensión no basta) o conviértelo."));
    };
    m.insert("datos".into(), Value::String(base64(&bytes)));
    m.insert("mime".into(), Value::String(tipo.into()));
    Ok(m)
}

/// Cambia la `ruta` de cada imagen por su contenido (`svg`, o `datos` con `mime`), como la mano incrusta lo que pega. Con otra fuente además de `ruta` no la toca: el esquema dice que sobra una.
pub fn resolver(args: &Value) -> Result<Value, Value> {
    let mut out = args.clone();
    let Some(elementos) = out.get_mut("elementos").and_then(Value::as_array_mut) else { return Ok(out) };
    for (i, e) in elementos.iter_mut().enumerate() {
        let Some(m) = e.as_object_mut() else { continue };
        if m.get("tipo").and_then(Value::as_str) != Some("imagen") || m.contains_key("svg") || m.contains_key("datos") {
            continue;
        }
        let Some(ruta) = m.get("ruta").and_then(Value::as_str).map(String::from) else { continue };
        let contenido = leer(i, &ruta)?;
        m.remove("ruta");
        m.extend(contenido);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 13, 10, 26, 10, 0, 0, 0, 13, b'I', b'H', b'D', b'R', 0, 0, 0, 2, 0, 0, 0, 3];

    use crate::puente::api::comun::prueba::CarpetaTemporal;

    fn carpeta() -> (CarpetaTemporal, std::path::PathBuf) {
        let c = CarpetaTemporal::nueva("imagen");
        let d = c.ruta().to_path_buf();
        (c, d)
    }

    fn crear(ruta: &str) -> Value {
        json!({ "pagina": "p", "elementos": [{ "tipo": "nota", "centro": { "x": 0, "y": 0 } }, { "tipo": "imagen", "centro": { "x": 0, "y": 0 }, "ruta": ruta }] })
    }

    fn campo_y_que_hacer(v: &Value) -> (String, String) {
        (v["error"]["detalles"]["campo"].as_str().unwrap().into(), v["error"]["que_hacer"].as_str().unwrap().into())
    }

    #[test]
    fn el_base64_es_el_estandar() {
        assert_eq!(base64(b""), "");
        assert_eq!(base64(b"f"), "Zg==");
        assert_eq!(base64(b"fo"), "Zm8=");
        assert_eq!(base64(b"foobar"), "Zm9vYmFy");
    }

    #[test]
    fn un_png_y_un_svg_por_ruta_quedan_incrustados_y_sin_ruta() {
        let (_c, d) = carpeta();
        let png = d.join("a.PNG");
        std::fs::write(&png, PNG).unwrap();
        let r = resolver(&crear(png.to_str().unwrap())).unwrap();
        let e = &r["elementos"][1];
        assert_eq!(e["mime"], "image/png");
        assert_eq!(e["datos"], base64(PNG));
        assert!(e.get("ruta").is_none());
        let svg = d.join("i.svg");
        std::fs::write(&svg, "<svg viewBox=\"0 0 4 4\"></svg>").unwrap();
        let r = resolver(&crear(svg.to_str().unwrap())).unwrap();
        assert_eq!(r["elementos"][1]["svg"], "<svg viewBox=\"0 0 4 4\"></svg>");
        assert_eq!(r["elementos"][0], json!({ "tipo": "nota", "centro": { "x": 0, "y": 0 } }));
    }

    #[test]
    fn relativa_inexistente_tipo_y_contenido_malos_dicen_que_hacer_con_su_campo() {
        let (_c, d) = carpeta();
        let (c, q) = campo_y_que_hacer(&resolver(&crear("logo.png")).unwrap_err());
        assert_eq!(c, "elementos[1].ruta");
        assert!(q.contains("ruta completa") && q.contains("`clave` = `detalles.clave`"));
        let (_, q) = campo_y_que_hacer(&resolver(&crear(d.join("no.png").to_str().unwrap())).unwrap_err());
        assert!(q.contains("Revisa la ruta"));
        let bmp = d.join("a.bmp");
        std::fs::write(&bmp, b"BM").unwrap();
        let (_, q) = campo_y_que_hacer(&resolver(&crear(bmp.to_str().unwrap())).unwrap_err());
        assert!(q.contains("Convierte"));
        let falso = d.join("falso.png");
        std::fs::write(&falso, b"no soy png").unwrap();
        let (_, q) = campo_y_que_hacer(&resolver(&crear(falso.to_str().unwrap())).unwrap_err());
        assert!(q.contains("la extensión no basta"));
        let (_, q) = campo_y_que_hacer(&resolver(&crear(d.to_str().unwrap())).unwrap_err());
        assert!(q.contains("Convierte") || q.contains("Revisa la ruta"));
    }

    #[test]
    fn con_otra_fuente_ademas_de_ruta_no_la_toca() {
        let mut a = crear("C:\\x.png");
        a["elementos"][1]["svg"] = json!("<svg/>");
        assert_eq!(resolver(&a).unwrap(), a);
    }
}
