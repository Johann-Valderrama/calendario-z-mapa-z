
use objc2_foundation::{ns_string, NSArray, NSBundle, NSLocale, NSString, NSUserDefaults};

pub fn etiqueta(region: Option<&str>) -> String {
    match region {
        Some(r) if !r.is_empty() && r.chars().all(|c| c.is_ascii_alphanumeric()) => format!("es-{r}"),
        _ => "es".to_string(),
    }
}

pub fn fijar() {
    let Some(dominio) = NSBundle::mainBundle().bundleIdentifier() else { return };
    let clave = ns_string!("AppleLanguages");
    let ajustes = NSUserDefaults::standardUserDefaults();
    if ajustes.persistentDomainForName(&dominio).is_some_and(|d| d.objectForKey(clave).is_some()) {
        return;
    }
    let region = NSLocale::currentLocale().countryCode().map(|r| r.to_string());
    let idiomas = NSArray::from_retained_slice(&[NSString::from_str(&etiqueta(region.as_deref()))]);
    unsafe { ajustes.setObject_forKey(Some(&idiomas), clave) };
}

#[cfg(test)]
mod tests {
    use super::etiqueta;

    #[test]
    fn etiqueta_con_y_sin_region() {
        assert_eq!(etiqueta(Some("CO")), "es-CO");
        assert_eq!(etiqueta(Some("ES")), "es-ES");
        assert_eq!(etiqueta(None), "es");
        assert_eq!(etiqueta(Some("")), "es");
        assert_eq!(etiqueta(Some("C O")), "es");
    }
}
