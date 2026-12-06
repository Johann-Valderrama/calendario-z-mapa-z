use std::time::{Duration, SystemTime};

pub const MARGEN: Duration = Duration::from_secs(2);

pub fn hay_version_nueva(modificado: SystemTime, arranque: SystemTime) -> bool {
    modificado > arranque + MARGEN
}

#[cfg(windows)]
pub fn arranque_del_proceso() -> SystemTime {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, GetProcessTimes};
    const SEGUNDOS_1601_A_1970: u64 = 11_644_473_600;
    let cero = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
    let (mut creacion, mut a, mut b, mut c) = (cero, cero, cero, cero);
    let ok = unsafe { GetProcessTimes(GetCurrentProcess(), &mut creacion, &mut a, &mut b, &mut c) };
    if ok == 0 {
        return SystemTime::UNIX_EPOCH;
    }
    let cien_ns = (u64::from(creacion.dwHighDateTime) << 32) | u64::from(creacion.dwLowDateTime);
    let desde_1970 = Duration::from_nanos(cien_ns.saturating_mul(100)).saturating_sub(Duration::from_secs(SEGUNDOS_1601_A_1970));
    SystemTime::UNIX_EPOCH + desde_1970
}

#[cfg_attr(windows, allow(dead_code))]
fn segundos_de_etime(s: &str) -> Option<u64> {
    let (dias, resto) = match s.trim().split_once('-') {
        Some((d, r)) => (d.parse::<u64>().ok()?, r),
        None => (0, s.trim()),
    };
    let partes: Vec<u64> = resto.split(':').map(|p| p.parse().ok()).collect::<Option<_>>()?;
    let [h, m, seg] = match partes.as_slice() {
        [m, s] => [0, *m, *s],
        [h, m, s] => [*h, *m, *s],
        _ => return None,
    };
    Some(dias * 86_400 + h * 3_600 + m * 60 + seg)
}

#[cfg(not(windows))]
pub fn arranque_del_proceso() -> SystemTime {
    let vivo = std::process::Command::new("ps")
        .args(["-o", "etime=", "-p", &std::process::id().to_string()])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .and_then(|s| segundos_de_etime(&s));
    match vivo {
        Some(s) => SystemTime::now() - Duration::from_secs(s),
        None => SystemTime::UNIX_EPOCH,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn en(s: u64) -> SystemTime {
        SystemTime::UNIX_EPOCH + Duration::from_secs(s)
    }

    #[test]
    fn un_binario_posterior_al_margen_es_version_nueva() {
        assert!(hay_version_nueva(en(1003), en(1000)));
        assert!(hay_version_nueva(en(5000), en(1000)));
    }

    #[test]
    fn dentro_del_margen_o_anterior_no_lo_es() {
        assert!(!hay_version_nueva(en(1002), en(1000)));
        assert!(!hay_version_nueva(en(1001), en(1000)));
        assert!(!hay_version_nueva(en(900), en(1000)));
    }

    #[test]
    fn el_margen_es_de_dos_segundos_estrictos_como_el_original() {
        assert_eq!(MARGEN, Duration::from_secs(2));
        let arranque = en(1000) + Duration::from_millis(500);
        assert!(!hay_version_nueva(arranque + MARGEN, arranque));
        assert!(hay_version_nueva(arranque + MARGEN + Duration::from_millis(1), arranque));
        assert!(!hay_version_nueva(arranque + Duration::from_millis(1999), arranque));
    }

    #[test]
    fn etime_de_ps_en_sus_tres_formas() {
        assert_eq!(segundos_de_etime("   05:07\n"), Some(307));
        assert_eq!(segundos_de_etime("02:05:07"), Some(7507));
        assert_eq!(segundos_de_etime("3-02:05:07"), Some(3 * 86_400 + 7507));
        assert_eq!(segundos_de_etime("x"), None);
    }

    #[test]
    fn el_arranque_es_el_del_proceso_y_no_se_mueve_al_preguntar() {
        let a = arranque_del_proceso();
        assert!(a > SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000), "sin dato del sistema se asume 1970");
        assert!(a <= SystemTime::now());
        assert!(SystemTime::now().duration_since(a).unwrap() < Duration::from_secs(3600));
        #[cfg(windows)]
        assert_eq!(a, arranque_del_proceso());
        #[cfg(not(windows))]
        {
            let b = arranque_del_proceso();
            assert!(b.duration_since(a).unwrap_or_else(|e| e.duration()) < MARGEN, "el arranque se movio mas que el margen");
        }
    }
}
