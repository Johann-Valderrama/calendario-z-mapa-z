use super::{bytes_de_archivo, ruta_de_url};
use objc2_app_kit::{NSPasteboard, NSPasteboardTypeFileURL, NSPasteboardTypePNG, NSPasteboardTypeString, NSPasteboardTypeTIFF};

pub fn texto() -> Option<String> {
    let pb = NSPasteboard::generalPasteboard();
    let s = unsafe { pb.stringForType(NSPasteboardTypeString) }?;
    Some(s.to_string())
}

pub fn imagen() -> Option<Vec<u8>> {
    let pb = NSPasteboard::generalPasteboard();
    let archivo = unsafe { pb.stringForType(NSPasteboardTypeFileURL) }
        .and_then(|u| ruta_de_url(&u.to_string()))
        .and_then(|r| bytes_de_archivo(&r));
    if archivo.is_some() {
        return archivo;
    }
    let d = unsafe { pb.dataForType(NSPasteboardTypePNG).or_else(|| pb.dataForType(NSPasteboardTypeTIFF)) }?;
    Some(d.to_vec())
}
